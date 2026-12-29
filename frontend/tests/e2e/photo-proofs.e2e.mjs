// Review device-scale proofs from the actual downloadable files, not editor thumbnails.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/photo-proofs'
await mkdir(out, { recursive: true })
const bundle = await build({
  stdin: {
    contents: ['features/projects/model', 'features/rendering/render', 'features/rendering/scene', 'features/rendering/artGuard', 'features/catalog/editions', 'features/export/export']
      .map((s) => "export * from './src/" + s + "'")
      .join(';'),
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'proofs',
  define: { 'import.meta.url': 'location.href' },
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.webp': 'dataurl' },
  write: false,
})

const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    isMobile: true,
    acceptDownloads: true,
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route(url + '/proofs.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text }),
  )
  await page.goto(url + '/#canvas')
  await page.addScriptTag({ url: '/proofs.js' })
  const report = await page.evaluate(async () => {
    const {
      formats, editions, reflow, compose, paint, imageFile, measureCopy, fonts,
      importProject, createProject,
    } = proofs
    await fonts
    const issues = [], sheets = {}, portraits = {}
    const bg = document.createElement('canvas')
    const sheet = document.createElement('canvas')
    const ctx = sheet.getContext('2d')
    let total = 0, lowest = 21
    for (const [format, [width, height]] of Object.entries(formats)) {
      const tw = innerWidth, th = Math.round((height * tw) / width)
      sheet.width = 4 * (tw + 6)
      sheet.height = 4 * (th + 6)
      ctx.fillStyle = '#dfdfdf'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      for (const [column, locale] of ['en', 'fr'].entries()) {
        const pages = editions.map((e) => reflow(e.page, 'portrait', format))
        const doc = importProject(JSON.stringify({ ...createProject(), pages, locale, format }))
        if (format === 'portrait') portraits[locale] = []
        for (const [i, p] of doc.pages.entries()) {
          const id = [p.edition, format, locale].join('/')
          const scene = compose(p, format, locale)
          const copy = scene.items.filter((it) => it.l.kind === 'text' && !it.l.hidden && it.raw)
          const photo = scene.items.find((it) => it.l.kind === 'image' && !it.l.hidden && it.l.photo)
          if (!photo || !p[locale].alt || !p[locale].caption || copy.length !== 3 || scene.overflow)
            issues.push(id + ' missing content or overset')
          for (const item of copy) {
            const size = (item.size * tw) / scene.w
            if (width > height && size < (item.l.field === 'label' ? 7 : 8))
              issues.push(id + ' small type ' + item.l.id)
          }
          for (const item of [...copy, photo]) {
            if (item.x < 0 || item.y < 0 || item.x + item.w > scene.w + 1 || item.y + item.h > scene.h + 1)
              issues.push(id + ' outside ' + item.l.id)
          }
          for (const [k, a] of copy.entries())
            for (const b of copy.slice(k + 1))
              if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
                issues.push(id + ' overlap ' + a.l.id + ' ' + b.l.id)
          await paint(bg, p, format, locale, 1, 0, '', true)
          const metrics = measureCopy(bg, scene)
          if (metrics.length !== copy.length) issues.push(id + ' unmeasured text')
          for (const m of metrics) {
            lowest = Math.min(lowest, m.ratio)
            if (m.ratio < m.goal) issues.push(id + ' contrast ' + m.id + ' ' + m.ratio.toFixed(2))
          }
          const { blob } = await imageFile(doc, i, 'png')
          const png = await createImageBitmap(blob)
          if (png.width !== width || png.height !== height) issues.push(id + ' dimensions')
          ctx.drawImage(png, 3 + (2 * (i % 2) + column) * (tw + 6), 3 + Math.floor(i / 2) * (th + 6), tw, th)
          png.close()
          if (format === 'portrait') {
            const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
            portraits[locale].push({
              id: p.id, caption: p[locale].caption, alt: p[locale].alt,
              hash: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''),
            })
          }
          total++
        }
      }
      sheets[format] = sheet.toDataURL('image/jpeg', 0.94)
    }
    return { issues, total, lowest, sheets, portraits }
  })
  for (const [format, data] of Object.entries(report.sheets))
    await writeFile(out + '/' + format + '.jpg', Buffer.from(data.split(',')[1], 'base64'))
  console.log(report.total, 'PNG proofs, minimum sampled contrast', report.lowest, report.issues)
  assert.equal(report.total, 112)
  assert.deepEqual(report.issues, [])

  async function download(locale, kind) {
    const pending = page.waitForEvent('download', { timeout: 120000 })
    await page.evaluate(async ({ locale, kind }) => {
      const { editions, createProject, deliver, importProject } = proofs
      const pages = editions.slice(0, 6).map(({ page }) => ({ ...page, duration: 1 }))
      const doc = importProject(JSON.stringify({ ...createProject(), locale, pages }))
      await deliver(doc, 0, kind, () => {})
    }, { locale, kind })
    return (await pending).path()
  }
  for (const locale of ['en', 'fr']) {
    const files = unzipSync(await readFile(await download(locale, 'zip')))
    const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']))
    assert.equal(manifest.locale, locale)
    assert.equal(manifest.pages.length, 6)
    for (const [i, p] of manifest.pages.entries()) {
      const expected = report.portraits[locale][i]
      assert.equal(p.number, i + 1)
      assert.equal(p.id, expected.id)
      assert.equal(p.caption, expected.caption)
      assert.equal(p.alt, expected.alt)
      assert.equal(createHash('sha256').update(files[p.png]).digest('hex'), expected.hash)
    }
    const movie = await download(locale, 'mp4')
    // Untimed photo cuts zoom into their subject. Compare the first frame
    // of each second with the still, then save the midpoints for visual review.
    const pixels = execFileSync('ffmpeg', [
      '-v', 'error', '-i', movie, '-an', '-vf', "select='not(mod(n,30))',scale=360:450", '-fps_mode', 'passthrough',
      '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-',
    ], { maxBuffer: 4 * 1024 * 1024 })
    const size = 360 * 450 * 3
    assert.equal(pixels.length, 6 * size)
    for (const [i, p] of manifest.pages.entries()) {
      const reference = execFileSync('ffmpeg', [
        '-v', 'error', '-i', '-', '-vf', 'scale=360:450', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-',
      ], { input: files[p.png] })
      const delta = reference.reduce((sum, v, k) => sum + Math.abs(v - pixels[i * size + k]), 0) / size
      assert.ok(delta < 5, locale + ' frame ' + i + ' differs from still by ' + delta)
    }
    execFileSync('ffmpeg', [
      '-v', 'error', '-y', '-i', movie, '-vf', 'fps=1,scale=360:450,tile=3x2', '-frames:v', '1',
      out + '/video-' + locale + '.png',
    ])
  }
  assert.deepEqual(errors, [])
  console.log('Both six-page archives and their decoded MP4 frames match the portrait proofs.')
} finally {
  await browser.close()
}
