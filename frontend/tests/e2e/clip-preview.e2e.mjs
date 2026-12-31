// Local, silent fixture. A phone-style display matrix turns left/right into bottom/top.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/clip-preview'
await mkdir(out, { recursive: true })
const source = out + '/source.mp4'
const phone = out + '/phone.mp4'
const ffmpeg = (...args) =>
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 4 * 1024 * 1024 })
ffmpeg(
  '-f',
  'lavfi',
  '-i',
  "color=red:size=960x540:rate=30:duration=2,drawbox=x=480:y=0:w=480:h=540:t=fill:c=blue,drawbox=x=0:y=0:w=480:h=540:t=fill:c=lime:enable='gte(t,1)'",
  '-c:v',
  'libx264',
  '-g',
  '15',
  '-threads',
  '2',
  '-pix_fmt',
  'yuv420p',
  source,
)
if (ffmpeg('-h', 'full').toString().includes('-display_rotation'))
  ffmpeg('-display_rotation', '90', '-i', source, '-c', 'copy', phone)
else ffmpeg('-i', source, '-c', 'copy', '-metadata:s:v:0', 'rotate=90', phone)
const unsupported = await readFile(phone)
const codecOffset = unsupported.indexOf('avc1', unsupported.indexOf('stsd'))
assert.ok(codecOffset > 0)
unsupported.write('ZZZZ', codecOffset)
const badFile = { name: 'unknown.mp4', mimeType: 'video/mp4', buffer: unsupported }

const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const label = (name) => page.getByLabel(name, { exact: true })
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const clips = page.locator('.pm-clip')
const quality = label('Preview quality')
const waitForQuality = (text) =>
  page.waitForFunction(
    (text) =>
      document
        .querySelector('select[title="Exports use the original video"] option[value="auto"]')
        ?.textContent.includes(text),
    text,
    { timeout: 30000 },
  )
const waitForDraw = (width) =>
  page.waitForFunction(
    (width) => window.draws.some((d) => d.width === width && d.outputHeight === 900),
    width,
  )
const assertPortrait = (pixels, bottom) => {
  assert.ok(pixels[0][2] > 180 && pixels[0][0] < 70, JSON.stringify(pixels))
  assert.ok(pixels[1][bottom] > 180 && pixels[1][2] < 70, JSON.stringify(pixels))
}
async function checkProxy(fps, seconds) {
  // Inspect the actual temporary MP4, including its last sample. The quality
  // label alone cannot tell whether the proxy runs past the cut.
  const bytes = await page.evaluate(async () => {
    const [file] = window.proxies.values()
    return Array.from(new Uint8Array(await file.arrayBuffer()))
  })
  const { streams, packets } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'stream=codec_name,width,height,duration:packet=pts_time,duration_time',
    '-of', 'json', 'pipe:0',
  ], { input: Buffer.from(bytes) }))
  assert.equal(streams.length, 1)
  const [stream] = streams
  assert.deepEqual([stream.codec_name, stream.width, stream.height], ['h264', 270, 480])
  assert.ok(Math.abs(Number(stream.duration) - seconds) < 0.0001)
  assert.equal(packets.length, Math.ceil(fps * seconds))
  for (const [i, packet] of packets.entries()) {
    const start = i / fps
    const end = Math.min((i + 1) / fps, seconds)
    assert.ok(Math.abs(Number(packet.pts_time) - start) < 0.0001, 'Wrong proxy PTS at ' + i)
    assert.ok(Math.abs(Number(packet.duration_time) - (end - start)) < 0.0001, 'Wrong proxy duration at ' + i)
  }
}
async function screen(bottom) {
  // drawImage first paints an offscreen surface. Sample the visible monitor
  // only after it presents the requested trim, including a second decode.
  await page.waitForFunction((bottom) => {
    const c = document.querySelector('.pm-screen canvas')
    if (!c?.width || !c.height) return false
    const pixel = (y) => c.getContext('2d').getImageData(c.width / 2, c.height * y, 1, 1).data
    return pixel(.2)[2] > 180 && pixel(.8)[bottom] > 180
  }, bottom)
  return page
    .locator('.pm-screen canvas')
    .evaluate((canvas) =>
      [0.2, 0.8].map((y) => [
        ...canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height * y, 1, 1).data,
      ]),
    )
}
try {
  await page.addInitScript(() => {
    window.draws = []
    window.proxies = new Map()
    const createURL = URL.createObjectURL.bind(URL)
    const revokeURL = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = (file) => {
      const url = createURL(file)
      if (file.name === 'preview.mp4') window.proxies.set(url, file)
      return url
    }
    URL.revokeObjectURL = (url) => {
      window.proxies.delete(url)
      revokeURL(url)
    }

    const original = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (src, ...args) {
      const result = original.call(this, src, ...args)
      if (src instanceof HTMLVideoElement) {
        let timestamp
        if (this.canvas.height === 1350) {
          const sample = new VideoFrame(src)
          timestamp = sample.timestamp
          sample.close()
        }
        window.draws.push({
          timestamp,
          width: src.videoWidth,
          height: src.videoHeight,
          outputHeight: this.canvas.height,
        })
      }
      return result
    }
  })
  await page.goto(url + '/#motion')
  await click('Video settings')
  await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(phone)
  await openVideoGroups(page, 'Clip timing')
  await label('Trim start').waitFor()
  assert.equal(await clips.count(), 1, 'First import fills the empty scene')
  await click('Video settings')
  await openVideoGroups(page, 'Frame rate & preview')
  await waitForQuality('270 × 480')
  await waitForDraw(270)
  assertPortrait(await screen(0), 0)
  await page.evaluate(() => (window.draws = []))
  assert.equal(await page.evaluate(() => window.proxies.size), 1)
  await checkProxy(30, 2)
  await quality.selectOption('original')
  await waitForDraw(540)
  assertPortrait(await screen(0), 0)
  assert.equal(await page.evaluate(() => window.proxies.size), 0)
  await quality.selectOption('auto')
  await waitForQuality('270 × 480')
  await waitForDraw(270)

  await saveLocal(page, false)
  const [row] = await (await page.request.get(url + '/api/projects')).json()
  const doc = await (await page.request.get(url + '/api/projects/' + row.id)).json()
  assert.equal(doc.pages.length, 1)
  const [cut] = doc.pages
  assert.deepEqual(Object.keys(cut.timing.source).sort(), ['asset', 'seconds'])
  const cover = await page.evaluate(async (picture) => {
    const image = new Image()
    image.src = picture
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 2
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, 1, 2)
    return {
      size: [image.width, image.height],
      pixels: [0, 1].map((y) => [...ctx.getImageData(0, y, 1, 1).data]),
    }
  }, cut.picture)
  assert.deepEqual(cover.size, [540, 960])
  assertPortrait(cover.pixels, 0)
  await page.evaluate(() => (window.draws = []))
  await click('Export')
  await page.locator('.types').getByRole('button', { name: 'MP4 motion' }).click()
  const dl = page.waitForEvent('download', { timeout: 90000 })
  await click('Save MP4')
  const file = out + '/portrait.mp4'
  await (await dl).saveAs(file)
  const frames = await page.evaluate(() => window.draws.filter((d) => d.outputHeight === 1350))
  assert.equal(frames.length, 60)
  assert.ok(frames.every((d) => d.width === 540 && d.height === 960))
  for (const [i, frame] of frames.entries())
    assert.ok(Math.abs(frame.timestamp - i * 1e6 / 30) < 100, 'Wrong decoded source sample at frame ' + i)
  const raw = ffmpeg('-i', file, '-vf', 'scale=16:20', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-')
  assert.equal(raw.length, 60 * 16 * 20 * 3)
  const sample = (frame) =>
    [4, 16].map((y) => {
      const i = 3 * ((frame * 20 + y) * 16 + 8)
      return raw.subarray(i, i + 3)
    })
  for (let i = 0; i < 60; i++) assertPortrait(sample(i), i < 30 ? 0 : 1)

  await page.reload()
  await click('Video settings')
  await openVideoGroups(page, 'Frame rate & preview', 'Clip timing')
  await waitForQuality('270 × 480')
  // A 1.1 s cut at 24 fps needs 26 full frames and a short 27th.
  await label('Clip length').fill('1.1')
  const rate = page.getByRole('combobox', { name: 'Scene frame rate', exact: true })
  await rate.selectOption('24')
  await waitForQuality('270 × 480')
  await checkProxy(24, 1.1)
  await rate.selectOption('30')
  await label('Clip length').fill('2')
  await waitForQuality('270 × 480')
  await page.evaluate(() => (window.draws = []))
  await label('Trim start').fill('1')
  await waitForQuality('270 × 480')
  await waitForDraw(270)
  assertPortrait(await screen(1), 1)
  assert.equal(await page.evaluate(() => window.proxies.size), 1)
  await saveLocal(page, false)
  await page.addInitScript(() => Object.defineProperty(window, 'VideoEncoder', { value: undefined }))
  await page.reload()
  await click('Video settings')
  await openVideoGroups(page, 'Frame rate & preview')
  await waitForQuality('Original')
  assert.equal(await page.evaluate(() => window.proxies.size), 0)
  await waitForDraw(540)
  assertPortrait(await screen(1), 1)
  await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(badFile)
  await page.getByText(/This device could not decode this clip/).waitFor()
  await click('Text settings')
  await openVideoGroups(page, 'Language & captions')
  await label('Video language').selectOption('fr')
  await click('Réglages vidéo')
  await page.locator('input[type=file][aria-label="Importer un clip"]').setInputFiles(badFile)
  await page.getByText(/Vidéo illisible sur cet appareil/).waitFor()
  assert.equal(await clips.count(), 1)
  assert.deepEqual(errors, [])
  console.log(
    'Rotated MP4 cover, preview, trim, fallback, EN/FR errors and 60 decoded original-source export frames passed.',
  )
} catch (error) {
  console.error((await page.locator('body').innerText()).slice(-800))
  console.error(await page.evaluate(() => window.draws?.slice(-3)))
  await page.screenshot({ path: out + '/failure.png' })
  throw error
} finally {
  await browser.close()
}
