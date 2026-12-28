// Isolated local test using synthetic video and non-musical noise.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/clip-edit'
await mkdir(out, { recursive: true })
const clip = out + '/clip.webm'
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=320x240:r=30:d=4',
  '-f',
  'lavfi',
  '-i',
  'anoisesrc=amplitude=0.15:duration=4:seed=348:sample_rate=48000',
  '-c:a',
  'libopus',
  '-c:v',
  'libvpx',
  '-threads',
  '2',
  '-deadline',
  'realtime',
  clip,
])
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  acceptDownloads: true,
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(12000)
const label = (name) => page.getByLabel(name, { exact: true })
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const clips = page.locator('.pm-clip')
const tap = (name) => button(name).tap()
const set = (name, value) => label(name).fill(String(value))
try {
  await page.goto(url + '/#motion')
  // Five still pages become a timed storyboard, with exact frame steps
  // from the ruler and static inspection after pausing.
  await tap('Video settings')
  const ruler = page.getByRole('slider', { name: 'Timeline playhead' })
  await openVideoGroups(page, 'Clip timing')
  await set('Clip length', 4)
  for (const seconds of [2, 3, 4, 5]) {
    await tap('Duplicate clip')
    await set('Clip length', seconds)
  }
  assert.equal(await ruler.getAttribute('aria-valuemax'), '540')
  await openVideoGroups(page, 'Clip actions')
  await tap('Move clip earlier')
  await ruler.press('Home')
  await ruler.press('ArrowRight')
  assert.equal(await ruler.getAttribute('aria-valuenow'), '1')
  await ruler.press('PageUp')
  assert.equal(await ruler.getAttribute('aria-valuenow'), '31')
  await tap('Play')
  await tap('Pause')
  const paused = await ruler.getAttribute('aria-valuenow')
  await page.waitForTimeout(120)
  assert.equal(await ruler.getAttribute('aria-valuenow'), paused)
  await ruler.press('Home')
  await ruler.press('PageUp')
  await ruler.press('PageUp')
  await tap('Split clip')
  assert.equal(await clips.count(), 6)
  assert.equal(await label('Clip length').inputValue(), '2')
  await ruler.press('End')
  assert.equal(await label('Clip length').inputValue(), '4')
  for (let i = 0; i < 5; i++) await tap('Delete clip')
  await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
  await openVideoGroups(page, 'Clip timing')
  await label('Trim start').waitFor()
  assert.equal(await clips.count(), 1, 'First import fills the empty scene')
  await tap('Video settings')
  await openVideoGroups(page, 'Clip timing')
  await set('Trim start', 0.5)
  await set('Clip length', 3)
  await set('Speed', 1.5)
  assert.equal(await label('Clip length').inputValue(), '2')
  await tap('Crop video')
  await openVideoGroups(page, 'Framing')
  await set('Zoom', 160)
  await set('Horizontal', 24)
  await set('Vertical', 61)
  await tap('Next frame')
  await tap('Set cover')
  await page.getByText('Cover saved for this clip.').waitFor()
  await tap('Video layers')
  await openVideoGroups(page, 'Visibility window')
  await set('Show at', 0.5)
  await set('Hide at', 1.5)
  await tap('Cut video')
  await openVideoGroups(page, 'Clip audio')
  await tap('Include clip sound')
  await set('Clip volume', 80)
  await clips.first().click()
  await tap('Split clip')
  assert.equal(await clips.count(), 2)
  await openVideoGroups(page, 'Clip actions')
  await tap('Move clip earlier')
  await tap('Mute clip sound')
  await clips.last().click()
  await openVideoGroups(page, 'Clip timing')
  await set('Dissolve', 0.3)
  await saveLocal(page, false)
  const [project] = await (await page.request.get(url + '/api/projects')).json()
  const doc = await (await page.request.get(url + '/api/projects/' + project.id)).json()
  const [a, b] = doc.pages.map((p) => p.timing)
  assert.equal(a.start, 2)
  assert.equal(b.start, 0.5)
  assert.equal(a.clipGain, 0)
  assert.equal(b.clipGain, 0.8)
  assert.equal(b.dissolve, 0.3)
  assert.deepEqual(a.crop, { x: 0.24, y: 0.61, zoom: 1.6 })
  assert.deepEqual(a.overlay, { start: 0, end: 0.5 })
  assert.deepEqual(b.overlay, { start: 0.5, end: 1 })
  assert.ok(doc.pages.every((p) => p.picture.startsWith('data:image/jpeg;base64,')))
  await page.reload()
  await page.locator('.pm-monitor canvas').waitFor()
  await clips.last().tap()
  await tap('Video settings')
  await openVideoGroups(page, 'Clip audio')
  await label('Clip volume').waitFor()
  // The last cut lasts one second. Loop until the user pauses so a slow
  // browser cannot finish the movie between the two real touch events.
  await tap('Repeat')
  assert.equal(await button('Repeat').getAttribute('aria-pressed'), 'true')
  await tap('Play')
  await button('Pause').waitFor()
  await tap('Pause')
  await button('Play').waitFor()
  await tap('Repeat')
  await clips.last().tap()
  for (const [width, height] of [
    [360, 806],
    [806, 360],
    [768, 1024],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await tap('Video settings')
    await tap('Crop video')
    await openVideoGroups(page, 'Framing')
    await set('Zoom', 160)
    await page.waitForTimeout(180)
    const canvas = await page.locator('.pm-screen canvas').boundingBox()
    const panel = await page.locator('.pm-options').boundingBox()
    assert.ok(canvas.width > 80 && canvas.height > 100, JSON.stringify({ width, height, canvas }))
    assert.ok(
      width > 1100 ? canvas.x + canvas.width <= panel.x + 2 :
        canvas.y + canvas.height <= panel.y + 2 || canvas.x + canvas.width <= panel.x + 2,
      JSON.stringify({ width, height, canvas, panel }),
    )
    assert.ok(await page.locator('.pm-options').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await page.screenshot({ path: out + '/crop-' + width + '.png' })
    if (await page.locator('.pm-options-close').isVisible()) await tap('Done')
    await page.screenshot({ path: out + '/monitor-' + width + '.png' })
  }
  await tap('Export')
  await page.locator('.types').getByRole('button', { name: 'MP4 motion' }).tap()
  const download = page.waitForEvent('download', { timeout: 90000 })
  await tap('Save MP4')
  const file = out + '/cut.mp4'
  await (await download).saveAs(file)
  const streams = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file]),
  ).streams
  assert.equal(streams.find((s) => s.codec_type === 'video').nb_frames, '60')
  const pcm = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    file,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '48000',
    '-f',
    's16le',
    '-',
  ])
  const energy = (at) => {
    let sum = 0
    for (let k = at; k < at + 24000; k++) sum += Math.abs(pcm.readInt16LE(k * 2))
    return sum / 24000
  }
  assert.ok(energy(9600) < 5, 'Muted cut was audible')
  assert.ok(energy(57600) > 100, 'Original sound absent from second cut')
  assert.deepEqual(errors, [])
  console.log(
    'Five stills, trim, frame step, cover, crop, overlays, split, move, dissolve and sound passed six viewport checks and MP4 inspection.',
  )
} catch (error) {
  await page.screenshot({ path: out + '/clip-failure.png' })
  console.error((await page.locator('body').innerText()).slice(-800))
  throw error
} finally {
  await browser.close()
}
