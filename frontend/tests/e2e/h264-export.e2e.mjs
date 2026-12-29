// Exercise the browser renderer and inspect actual encoded media on Linux.
// Run from frontend with STUDIO_BROWSER pointing to a WebCodecs Chromium.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const output = await mkdtemp(join(tmpdir(), 'verso-h264-'))
const server = await createServer({ cacheDir: join(output, 'vite'), server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined, args: ['--disable-gpu'] })
  const page = await browser.newPage({ acceptDownloads: true })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/encoder.html', route => route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html>' }))
  await page.route('**/api/billing', route => route.fulfill({ json: { accountEnabled: false, signedIn: false } }))
  await page.goto(server.resolvedUrls.local[0] + 'encoder.html')
  await page.evaluate(async () => {
    const { studioFetch } = await import('/src/adapters/platform.ts')
    await studioFetch('/api/billing')
  })
  for (const [width, height] of [[1920, 1080], [3840, 2160], [4096, 2304]]) {
    const [plan, download] = await Promise.all([
      page.evaluate(async ([width, height]) => {
        const { blankPage, createProject } = await import('/src/features/projects/model.ts')
        const { defaults } = await import('/src/features/animation/timing.ts')
        const { videoPreflight, video } = await import('/src/features/video/encode.ts')
        const { importTrack, shoreline, saveMix } = await import('/src/features/video/motionAudio.ts')
        const { saveBlob } = await import('/src/adapters/platform.ts')
        const scene = blankPage()
        scene.duration = 1
        scene.timing = { ...defaults, fps: 60 }
        scene.en.title = 'Video'
        const p = { ...createProject(), pages: [scene], format: 'custom-' + width + 'x' + height }
        await importTrack(p.id, shoreline(), 'voice')
        await saveMix(p.id, { muted: false, gain: 0.7, trimEnd: 31 }, 'voice')
        const preflight = await videoPreflight(p)
        let index = 0
        const blob = await video(p, () => {}, 'export.mp4', canvas => {
          const ctx = canvas.getContext('2d')
          ctx.fillStyle = ++index === 60 ? '#00ff00' : '#ff0000'
          ctx.fillRect(0, 0, 48, 48)
        })
        await saveBlob(blob, 'export.mp4')
        return preflight
      }, [width, height]),
      page.waitForEvent('download', { timeout: 180000 }),
    ])
    assert.equal(plan.encoder, 'browser')
    assert.equal(plan.rate, 60)
    assert.equal(plan.duration, 1)
    assert.equal(plan.tracks.voice.duration, 32)
    assert.equal(plan.tracks.voice.trimEnd, 31)
    assert.ok(['AAC', 'Opus'].includes(plan.audio))
    const file = join(output, width + '.mp4')
    await download.saveAs(file)
    const { streams } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_streams', '-of', 'json', file]))
    const v = streams.find(s => s.codec_type === 'video')
    const a = streams.find(s => s.codec_type === 'audio')
    assert.equal(v.codec_name, 'h264')
    assert.equal(v.width, width)
    assert.equal(v.height, height)
    assert.ok(v.level >= ({ 1920: 42, 3840: 52, 4096: 60 })[width])
    assert.equal(v.avg_frame_rate, '60/1')
    assert.equal(Number(v.nb_read_packets), 60)
    assert.equal(Number(v.duration), 1)
    assert.equal(a.codec_name, plan.audio.toLowerCase())
    assert.ok(Math.abs(Number(a.duration) - 1) < 0.03)
    const frames = execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-threads', '2', '-i', file, '-an',
      '-vf', 'crop=16:16:10:10,scale=1:1:flags=area', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'])
    assert.equal(frames.length, 60 * 3)
    assert.ok(frames[0] > 200 && frames[1] < 30)
    assert.ok(frames.at(-3) < 30 && frames.at(-2) > 200)
    const sound = execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-vn', '-ac', '1', '-f', 's16le', '-'])
    assert.ok(sound.length >= 0.97 * 48000 * 2 && sound.some(b => b))
    console.log(width, height, v.avg_frame_rate, 'H.264', v.profile, 'level', v.level, plan.bitrate, a.codec_name, a.duration)
  }
  // A capability check alone can miss a failed hardware encode. Simulate it
  // without replacing the smaller software encoder used to test the suggestion.
  const fallback = await page.evaluate(async () => {
    const { blankPage, createProject } = await import('/src/features/projects/model.ts')
    const { defaults } = await import('/src/features/animation/timing.ts')
    const { videoPreflight } = await import('/src/features/video/encode.ts')
    const scene = { ...blankPage(), duration: 1, timing: { ...defaults, fps: 60 } }
    const p = { ...createProject(), pages: [scene], format: 'custom-3840x2160' }
    const original = VideoEncoder.prototype.configure
    VideoEncoder.prototype.configure = function(config) {
      if (config.width > 1920) throw Error('Simulated encoder failure')
      return original.call(this, config)
    }
    try {
      await videoPreflight(p)
    } catch (error) {
      return { message: error.message, format: p.format, fps: scene.timing.fps }
    } finally {
      VideoEncoder.prototype.configure = original
    }
  })
  assert.match(fallback.message, /3840 × 2160.*1920 × 1080 · 60 fps/)
  assert.equal(fallback.format, 'custom-3840x2160')
  assert.equal(fallback.fps, 60)
  const incomplete = await page.evaluate(async () => {
    const { blankPage, createProject } = await import('/src/features/projects/model.ts')
    const { video } = await import('/src/features/video/encode.ts')
    const p = { ...createProject(), format: 'custom-320x180', pages: [{ ...blankPage(), duration: 1 }] }
    const original = VideoEncoder.prototype.encode
    VideoEncoder.prototype.encode = function(frame, options) {
      // Keep the probe and first 29 frames, then silently drop frame 30.
      if (frame.timestamp < 950000) original.call(this, frame, options)
    }
    try {
      await video(p, () => {}, 'incomplete.mp4', () => {})
    } catch (error) {
      return error.message
    } finally {
      VideoEncoder.prototype.encode = original
    }
  })
  assert.match(incomplete, /Video encoding was incomplete/)
  assert.deepEqual(errors, [])
  console.log(fallback.message)
} finally {
  await browser?.close()
  await server.close()
  await rm(output, { recursive: true, force: true })
}
