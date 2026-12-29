// EW-041. Offline spoken fixture, encoded by the production WebCodecs export path.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { build } from 'esbuild'
import { measure, rounded, url, write } from '../helpers/bench-profile.mjs'

const pcm = ['-ar', '48000', '-ac', '1', '-f', 's16le', '-']
function ffmpeg(args, input) {
  return execFileSync('ffmpeg', ['-v', 'error', ...args], { input, maxBuffer: 12e6 })
}
function onset(data, start = 0) {
  for (let i = start; i < data.length; i += 2) {
    if (Math.abs(data.readInt16LE(i)) >= 1000) return i
  }
  throw Error('Missing spoken cue')
}
// Trim leading silence. Align the first audible sample of each line with frame three.
const voice = ffmpeg(['-f', 'lavfi', '-i', 'flite=text=Next scene:voice=slt', ...pcm])
const line = voice.subarray(onset(voice))
const speech = Buffer.alloc(30 * 48000 * 2)
for (let i = 0; i < 10; i++) line.copy(speech, (i * 3 * 48000 + 4800) * 2)
const wav = ffmpeg([...pcm.slice(0, -1), '-i', '-', '-f', 'wav', '-'], speech)
const bundle = await build({
  stdin: {
    contents: ['features/projects/model', 'features/export/export', 'features/video/motionAudio']
      .map((s) => "export * from './src/" + s + "'").join(';'),
    resolveDir: process.cwd(),
  },
  // Use the default private watermark policy without reading a developer environment.
  define: { 'import.meta.env': '{}', 'import.meta.url': 'location.href' },
  bundle: true, format: 'iife', globalName: 'bench', loader: { '.jpg': 'dataurl' }, write: false,
})

await measure(async (page, browser) => {
  await page.goto(url + '/#canvas')
  await page.route(url + '/fixture.js', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text }))
  await page.addScriptTag({ url: '/fixture.js' })
  await page.evaluate(async (encoded) => {
    const project = bench.createProject()
    project.format = 'story'
    project.pages = Array.from({ length: 10 }, (_, i) => {
      const p = bench.blankPage()
      p.en.title = 'Scene ' + (i + 1)
      p.duration = 3
      p.light = false
      p.fill = i % 2 ? '#303850' : '#111118'
      p.layers = [{ id: 'title', kind: 'text', field: 'title', x: .1, y: .3, w: .8, size: 80 }]
      return p
    })
    project.captions = {
      burn: true,
      cues: project.pages.map((_, i) => ({
        start: i * 3000 + 100, end: i * 3000 + 1900, text: 'Next scene',
      })),
    }
    const file = new File([Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))],
      'voice.wav', { type: 'audio/wav' })
    await bench.restoreTrack(project.id, file, { gain: .9, muted: false, approved: true }, 'voice')
    window.sequence = project
  }, wav.toString('base64'))
  const start = performance.now()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 300000 }),
    page.evaluate(() => bench.deliver(window.sequence, 0, 'mp4', () => {})),
  ])
  const file = await download.path()
  const ms = rounded(performance.now() - start)
  const { streams } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file]))
  const v = streams.find((s) => s.codec_type === 'video')
  const a = streams.find((s) => s.codec_type === 'audio')
  assert.deepEqual([v.width, v.height, v.codec_name, +v.nb_frames, v.avg_frame_rate, +v.duration],
    [1080, 1920, 'h264', 900, '30/1', 30])
  assert.ok(['aac', 'opus'].includes(a.codec_name))
  const audio = ffmpeg(['-i', file, '-vn', ...pcm])
  // Decode every frame. The lower strip is dark except for the white burned-in caption.
  const frames = ffmpeg(['-i', file, '-an', '-vf', 'scale=108:192,crop=108:20:0:140',
    '-pix_fmt', 'gray', '-f', 'rawvideo', '-'])
  const stride = 108 * 20
  assert.equal(frames.length, stride * 900)
  const offsets = []
  for (let i = 0; i < 10; i++) {
    const first = i * 90 * stride
    if (i) assert.ok(Math.abs(frames[first] - frames[first - stride]) > 15, 'Missing scene cut')
    const pixel = frames.subarray(first, first + 90 * stride).findIndex((x) => x > 160)
    assert.equal(Math.floor(pixel / stride), 3, 'Caption must appear at frame three')
    const sample = onset(audio, i * 3 * 48000 * 2) / 2
    offsets.push((sample / 48 + 1000 * (+a.start_time - +v.start_time)) - (i * 3000 + 100))
  }
  const worst = Math.max(...offsets.map(Math.abs))
  await write('video', {
    browser: browser.version(), ms, bytes: (await stat(file)).size, audio: a.codec_name,
    fps: 30, frames: +v.nb_frames, offsetsMs: offsets.map(rounded), maxOffsetMs: rounded(worst),
  })
  assert.ok(worst <= 1000 / 30, 'Voice and caption onsets differ by more than one frame')
})
