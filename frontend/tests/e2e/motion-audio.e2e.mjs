// Run from frontend with STUDIO_BROWSER pointing to Chromium.
// This test uses a local Vite server and inspects actual exported media on Linux.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const directory = await mkdtemp(join(tmpdir(), 'studio-audio-'))
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.STUDIO_BROWSER || undefined,
    args: ['--disable-gpu'],
  })
  const page = await browser.newPage({ acceptDownloads: true })
  await page.route('**/audio-test.html', (r) =>
    r.fulfill({ body: '<!doctype html><meta charset="utf-8">', contentType: 'text/html' }),
  )
  const url = server.resolvedUrls.local[0] + 'audio-test.html'
  // This standalone fixture bypasses the normal workspace bootstrap.
  await page.route('**/api/billing', (route) =>
    route.fulfill({ json: { accountEnabled: false, signedIn: false } }),
  )
  const ready = () => page.evaluate(async () => {
    const { studioFetch, localNamespace } = await import('/src/adapters/platform.ts')
    await studioFetch('/api/billing')
    if (localNamespace() !== 'social-studio.device') throw Error('Guest workspace missing')
  })
  await page.goto(url)
  await ready()
  await page.evaluate(async () => {
    const { importTrack, shoreline, saveMix } = await import('/src/features/video/motionAudio.ts')
    await importTrack('scene-test', shoreline())
    await saveMix('scene-test', { muted: false, gain: 0.5 })
  })
  await page.reload()
  await ready()
  const result = await page.evaluate(async () => {
    const { loadTrack, importTrack } = await import('/src/features/video/motionAudio.ts')
    let refused = false
    try {
      await importTrack('scene-test', new File(['invalid'], 'damaged.wav', { type: 'audio/wav' }))
    } catch {
      refused = true
    }
    const t = await loadTrack('scene-test')
    return {
      duration: t.buffer.duration,
      muted: t.muted,
      gain: t.gain,
      name: t.file.name,
      isolated: !(await loadTrack('different-project')),
      refused,
    }
  })
  assert.deepEqual(result, {
    duration: 32,
    muted: false,
    gain: 0.5,
    name: 'Shoreline.wav',
    isolated: true,
    refused: true,
  })
  const library=await page.evaluate(async()=>{
    const {loadTrack,importTrack,discardTrack,rememberAudio,savedAudio,forgetAudio,saveMix,attachMoonAudio}=await import('/src/features/video/motionAudio.ts')
    const {builtinId}=await import('/src/features/video/soundLibrary.ts')
    const source=await loadTrack('scene-test')
    await rememberAudio(source,'soundtrack')
    const [recording]=await savedAudio()
    // Copying a file and giving it a bundled name never grants approval.
    const renamed=new File([recording.blob],'Moon · English narration.mp3',{type:recording.blob.type})
    const copy=await importTrack('duplicate-test',renamed,'voice')
    await importTrack('duplicate-test',renamed,'voice')
    const rows=await savedAudio()
    await forgetAudio(recording.id)
    const after=await loadTrack('duplicate-test','voice')
    await discardTrack('duplicate-test','voice')
    const original=await loadTrack('scene-test')
    const undo=await attachMoonAudio('builtin-test')
    const included=await loadTrack('builtin-test')
    await saveMix('builtin-test',{gain:.2,muted:false})
    const removeSecond=await attachMoonAudio('second-film')
    const independent=await loadTrack('second-film')
    const first=await loadTrack('builtin-test')
    await undo()
    const remained=await loadTrack('second-film','voice')
    await removeSecond()
    return {count:rows.length,refs:rows[0].refs,approved:copy.approved,active:!!after,
      saved:(await savedAudio()).length,original:original.gain,score:builtinId(included.file),
      narration:builtinId(remained.file),gain:first.gain,independent:independent.gain,
      absent:!(await loadTrack('builtin-test','voice'))}
  })
  assert.deepEqual(library,{count:1,refs:2,approved:false,active:true,saved:0,original:.5,
    score:'moon.score.1',narration:'moon.voice.1',gain:.2,independent:1,absent:true})
  const unavailable = await page.evaluate(async () => {
    const { prepareTrack } = await import('/src/features/video/motionAudio.ts')
    const previous = window.AudioEncoder
    try {
      window.AudioEncoder = undefined
      await prepareTrack('scene-test')
      return ''
    } catch (error) {
      return error.message
    } finally {
      window.AudioEncoder = previous
    }
  })
  assert.match(unavailable, /cannot encode audio/)
  async function render(muted) {
    const path = join(directory, muted ? 'muted.mp4' : 'mix.mp4')
    const pending = page.waitForEvent('download', { timeout: 45000 })
    await page.evaluate(async (mute) => {
      const { createProject, blankPage } = await import('/src/features/projects/model.ts')
      const { deliver } = await import('/src/features/export/export.ts')
      const { saveMix } = await import('/src/features/video/motionAudio.ts')
      await saveMix('scene-test', { gain: 0.5, muted: mute })
      const p = createProject()
      p.id = 'scene-test'
      p.format = 'cover'
      p.pages = [
        { ...blankPage(), duration: 1 },
        { ...blankPage(), duration: 1 },
      ]
      await deliver(p, 0, 'mp4', () => {})
    }, muted)
    await (await pending).saveAs(path)
    const streams = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', path], {
        encoding: 'utf8',
      }),
    ).streams
    for (const stream of streams)
      assert.ok(
        Math.abs(Number(stream.duration) - 2) < 0.05,
        JSON.stringify({ codec: stream.codec_name, duration: stream.duration }),
      )
    assert.ok(streams.some((s) => s.codec_type === 'video'))
    assert.equal(
      streams.some((s) => s.codec_type === 'audio'),
      !muted,
    )
    if (!muted) {
      const pcm = execFileSync('ffmpeg', [
        '-v',
        'error',
        '-i',
        path,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '48000',
        '-f',
        's16le',
        '-',
      ])
      assert.ok(pcm.length >= 1.94 * 48000 * 2)
      for (const start of [0, 48000]) {
        let sum = 0
        for (let k = start; k < start + 40000; k++) sum += Math.abs(pcm.readInt16LE(k * 2))
        assert.ok(sum / 40000 > 30)
      }
    }
    console.log(
      'Verified',
      muted ? 'muted' : 'audio',
      streams.map((s) => s.codec_name + ' ' + s.duration + 's').join(', '),
    )
  }
  await render(false)
  await render(true)
  const removed = await page.evaluate(async () => {
    const { discardTrack, loadTrack } = await import('/src/features/video/motionAudio.ts')
    await discardTrack('scene-test')
    return !(await loadTrack('scene-test'))
  })
  assert.ok(removed)
} finally {
  await browser?.close()
  await server.close()
  await rm(directory, { recursive: true, force: true })
}
