import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const out = process.env.STUDIO_RESULTS || 'test-results/shared-engines'
mkdirSync(out, { recursive: true })
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
ff('-f', 'lavfi', '-i', 'sine=frequency=680:duration=0.25:sample_rate=48000', out + '/cue.wav')
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  // Record a fresh, synthetic workflow screen, not a still passed as footage.
  const capture = await browser.newContext({
    viewport: { width: 800, height: 450 },
    recordVideo: { dir: out, size: { width: 800, height: 450 } },
  })
  const screen = await capture.newPage()
  await screen.setContent(`<style>
 body{background:#103b41;color:white;font:20px sans-serif;padding:108px 70px}
 small{letter-spacing:4px;color:#91ddd0}input{display:block;margin:20px 0;font-size:30px;padding:16px;width:100%;border-radius:12px;border:0}
 progress{width:100%;accent-color:#e8ae52;height:18px}
 </style><small>DEMO WORKSPACE &nbsp; / &nbsp; PROJECT BRIEF</small>
 <input aria-label="Project" oninput="document.querySelector('progress').value=this.value.length">
 <progress max="30" value="0"></progress>`)
  await screen.getByLabel('Project').pressSequentially('Design an accessible workspace', { delay: 95 })
  await screen.waitForTimeout(400)
  const recording = screen.video()
  await capture.close()
  ff(
    '-i',
    await recording.path(),
    '-t',
    '3',
    '-r',
    '24',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    out + '/source.mp4',
  )
  await recording.delete()
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.route('**/proof.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'proof.html')
  await page.evaluate(async () => {
    const modules = [
      'projects/model',
      'projects/portable',
      'animation/timing',
      'animation/importStrokes',
      'video/motion',
      'video/encode',
      'video/motionAudio',
      'video/models/model',
      'video/models/render',
      'media/versopack',
      'rendering/render',
      'animation/strokePaths',
      'video/decoderMp4',
    ]
    await import('/tests/fixtures/engineModules.mjs')
    window.engine = Object.assign(
      {},
      ...(await Promise.all(modules.map((p) => import('/src/features/' + p + '.ts')))),
    )
    await window.engine.fonts
  })
  const data = [
    'tests/fixtures/growth.glb',
    'tests/fixtures/greeter.glb',
    out + '/source.mp4',
    out + '/cue.wav',
  ].map((f) => readFileSync(f).toString('base64'))
  for (const name of ['whiteboard', 'motion', 'stage', 'video']) {
    await page.context().setOffline(true)
    const result = await page.evaluate(
      async ({ name, data }) => {
        const E = window.engine
        const p = { ...E.createProject(), name, format: 'landscape', videoProject: true }
        const g = {
          ...E.blankPage(),
          duration: 2,
          fill: '#f5f0e6',
          timing: { ...E.defaults, fps: 24 },
          layers: [],
        }
        p.pages = [g]
        const title = {
          kind: 'text',
          id: 'title',
          x: 0.055,
          y: 0.06,
          w: 0.88,
          size: 32,
          ink: '#19334D',
          en: '01   /   FROM IDEA TO PROTOTYPE',
          fr: '01   /   DE L’IDÉE AU PROTOTYPE',
        }
        const shape = {
          kind: 'box',
          id: 'part',
          x: 0.14,
          y: 0.38,
          w: 0.22,
          h: 0.34,
          ink: '#079689',
          cornerRadius: 18,
        }
        const bytes = (i) => Uint8Array.from(atob(data[i]), (c) => c.charCodeAt(0))
        if (name === 'whiteboard') {
          const paths = E.importStrokes(
            '<svg viewBox="0 0 100 100"><path d="M10 50 L40 80 L90 20"/><path d="M5 95 L95 95"/></svg>',
          )
          g.layers.push({
            ...shape,
            x: 0.32,
            w: 0.36,
            h: 0.58,
            y: 0.25,
            motion: {
              paths,
              strokeOrder: [0, 1],
              strokeWidth: 14,
              strokeColor: '#00776a',
              fillMode: 'none',
              interactionType: 'draw_trace',
              drawDuration: 1500,
            },
          })
        } else if (name === 'motion') {
          const pose = { ms: 0, x: 0, y: 0, scale: 1, angle: 0, opacity: 1 }
          g.layers.push({
            ...shape,
            motion: {
              interactionType: 'show',
              easingCurve: 'easeInOutQuad',
              poses: [
                pose,
                { ...pose, ms: 850, x: 24, y: -12, angle: 45, scale: 1.3 },
                { ...pose, ms: 1750, x: 50, angle: 90 },
              ],
            },
          })
        } else if (name === 'stage') {
          for (const i of [0, 1]) {
            const asset = await E.hash(bytes(i))
            await E.saveClip(
              E.clipKey(p.id, asset),
              new File([bytes(i)], 'model.glb', { type: 'model/gltf-binary' }),
            )
            const model = { ...E.newModel(asset), orbit: i ? 0 : 65, clip: i ? 0 : -1, y: 57 }
            if (i)
              p.pages.push({
                ...g,
                id: 'rig',
                timing: { ...g.timing, model },
                layers: [{ ...title, id: 'second', en: '02   /   MEET THE TEAM' }],
              })
            else g.timing.model = model
          }
        } else {
          await E.saveClip(
            E.clipKey(p.id, 'footage'),
            new File([bytes(2)], 'rush.mp4', { type: 'video/mp4' }),
          )
          Object.assign(g.timing, { source: { asset: 'footage', seconds: 3 }, start: 0.5 })
          await E.importTrack(p.id, new File([bytes(3)], 'pulse.wav', { type: 'audio/wav' }), 'voice')
          await E.saveMix(p.id, { approved: true, start: 0.75, gain: 0.8, muted: false }, 'voice')
          p.captions = { burn: true, cues: [{ start: 750, end: 1750, text: 'Prototype ready.' }] }
          g.layers.push({ ...shape, x: 0, y: 0, w: 1, h: 0.2, cornerRadius: 0, ink: '#ffffff' })
          const asset = await E.hash(bytes(0))
          await E.saveClip(
            E.clipKey(p.id, asset),
            new File([bytes(0)], 'growth.glb', { type: 'model/gltf-binary' }),
          )
          g.timing.model = { ...E.newModel(asset), x: 90, y: 78, size: 26, orbit: 40 }
        }
        g.layers.push(title)
        title.en = title.en.replace('IDEA', 'BRIEF')
        const backup = await E.makeBackup(p)
        const { project, restore } = await E.openBackup(backup)
        await restore(async () => project.id)
        const reopened = await E.openBackup(backup, 'open')
        if (
          project.id === p.id ||
          project.pages[0].id === p.pages[0].id ||
          JSON.stringify(reopened.project.pages) !== JSON.stringify(p.pages)
        )
          throw Error('Round trip')
        if (name === 'stage') {
          const original = await E.saveClip(E.clipKey(project.id, project.pages[0].timing.model.asset))
          if ((await E.hash(new Uint8Array(await original.arrayBuffer()))) !== g.timing.model.asset)
            throw Error('Lost original')
        }
        window.reopened = project
        return backup.size
      },
      { name, data },
    )
    const frames = await page.evaluate(async () => {
      const E = window.engine,
        p = window.reopened,
        engine = E.renderer(),
        c = document.createElement('canvas')
      const list = []
      try {
        for (const g of p.pages) {
          const draw = async (t, cpu = false) => {
            await engine.draw(c, p, g, t, g.timing, 0.4, undefined, 0.4, cpu)
            return c.toDataURL().split(',')[1]
          }
          const a = await draw(0.25),
            b = await draw(0.875)
          if (a === b || a !== (await draw(0.25))) throw Error('Seek mismatch: ' + p.name + ' ' + g.id)
          list.push(b)
          if (g.timing.model) list.push(await draw(0.875, true))
        }
      } finally {
        engine.dispose()
      }
      return list
    })
    frames.forEach((image, i) => writeFileSync(out + '/' + name + i + '.png', Buffer.from(image, 'base64')))
    const movie = await page.evaluate(async () => {
      const movie = await window.engine.video(
        window.reopened,
        () => {},
        'proof',
        () => {},
      )
      const reader = new FileReader()
      return new Promise((resolve) => {
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(movie)
      })
    })
    writeFileSync(out + '/' + name + '.mp4', Buffer.from(movie, 'base64'))
    console.log(name, result, movie.length)
    await page.context().setOffline(false)
  }
  // Verify the orange model is visible in the encoded footage, not hidden
  // behind a graphic or merely present in the editable scene metadata.
  const crop = ff(
    '-ss',
    '1.1',
    '-i',
    out + '/video.mp4',
    '-frames:v',
    '1',
    '-vf',
    'crop=340:320:1560:680',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    '-',
  )
  let orange = 0
  for (let i = 0; i < crop.length; i += 3)
    if (crop[i] > 175 && crop[i + 1] < 160 && crop[i + 2] < 120) orange++
  assert.ok(orange > 500, 'Missing model overlay in MP4')
  const audio = ff('-i', out + '/video.mp4', '-vn', '-ac', '1', '-ar', '48000', '-f', 's16le', '-')
  const samples = new Int16Array(audio.buffer, audio.byteOffset, audio.length / 2)
  const onset = samples.findIndex((n) => Math.abs(n) > 500) / 48000
  console.log({ onset })
  assert.ok(Math.abs(onset - 0.75) < 1 / 24)
} finally {
  await browser.close()
  await server.close()
}
