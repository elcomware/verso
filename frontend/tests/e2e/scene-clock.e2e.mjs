// Private loopback fixture. No external media, publishing, or account required.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/scene-clock'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  acceptDownloads: true,
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
})
page.setDefaultTimeout(8500)
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const label = (name) => page.getByLabel(name, { exact: true })
const ruler = label('Timeline playhead')
try {
  await page.goto(url + '/#motion')
  // New projects start blank. Give the timed layer visible content before duplicating it.
  await tap('Text settings')
  await openVideoGroups(page, 'Text content')
  await label('Text layer').selectOption('title')
  await label('Scene text').fill('A timed headline')
  await tap('Video settings')
  await openVideoGroups(page, 'Clip timing', 'Frame rate & preview')
  await label('Clip length').fill('1')
  assert.equal(
    await page.getByRole('combobox', { name: 'Scene frame rate', exact: true }).inputValue(),
    '30',
  )
  await page.getByRole('combobox', { name: 'Scene frame rate', exact: true }).selectOption('24')
  await tap('Video layers')
  await page.getByRole('combobox', { name: 'Artwork visibility', exact: true }).selectOption('title')
  await openVideoGroups(page, 'Visibility window')
  await label('Show at').fill('0.5')
  await tap('Cut video')
  await tap('Duplicate clip')
  await openVideoGroups(page, 'Clip timing', 'Frame rate & preview')
  await page.getByRole('combobox', { name: 'Scene frame rate', exact: true }).selectOption('25')
  await label('Dissolve').fill('0.2')
  assert.equal(await ruler.getAttribute('aria-valuemax'), '49')
  await ruler.press('Home')
  await ruler.press('PageUp')
  assert.equal(await ruler.getAttribute('aria-valuenow'), '24')
  await ruler.press('ArrowLeft')
  assert.equal(await ruler.getAttribute('aria-valuenow'), '23')
  assert.equal(
    await page.getByRole('combobox', { name: 'Scene frame rate', exact: true }).inputValue(),
    '24',
  )
  await saveLocal(page, false)
  const [summary] = await (await page.request.get(url + '/api/projects')).json()
  const doc = await (await page.request.get(url + '/api/projects/' + summary.id)).json()
  assert.deepEqual(
    doc.pages.map((g) => g.timing.fps),
    [24, 25],
  )
  assert.equal(doc.pages[1].timing.dissolve, 0.2)
  for (const g of doc.pages) {
    assert.deepEqual(g.layers.find((l) => l.id === 'title').window, { start: 0.5, end: 1 })
    assert.ok(g.layers.filter((l) => l.id !== 'title').every((l) => !l.window))
  }
  await page.reload()
  await tap('Video settings')
  await ruler.press('Home')
  await tap('Video layers')
  await page.getByRole('combobox', { name: 'Artwork visibility', exact: true }).selectOption('title')
  await openVideoGroups(page, 'Visibility window')
  assert.equal(await label('Show at').inputValue(), '0.5')
  for (const [width, height] of [
    [320, 640],
    [806, 360],
    [768, 1024],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    const control = page.getByRole('combobox', { name: 'Artwork visibility', exact: true })
    if (!(await control.isVisible())) await tap('Video settings')
    await control.scrollIntoViewIfNeeded()
    const box = await control.boundingBox()
    assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1, 'Layer selector fits at ' + width)
  }
  await tap('Export')
  await page.locator('.types').getByRole('button', { name: 'MP4 motion' }).click()
  const event = page.waitForEvent('download', { timeout: 90000 })
  await page.getByRole('button', { name: 'Save MP4' }).click()
  const target = out + '/mixed.mp4'
  await (await event).saveAs(target)
  const { streams, frames } = JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=nb_frames,duration:frame=pts_time',
      '-of',
      'json',
      target,
    ]),
  )
  assert.equal(frames.length, 49)
  assert.equal(Number(streams[0].duration), 2)
  for (const [i, frame] of frames.entries()) {
    const expected = i < 24 ? i / 24 : 1 + (i - 24) / 25
    assert.ok(Math.abs(Number(frame.pts_time) - expected) < 0.0001)
  }
  // The headline starts halfway into each scene. The largest contrast
  // change in each decoded cut must coincide with its first visible frame.
  const pixels = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', target, '-vf', 'scale=180:225', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'],
    { maxBuffer: 4 * 1024 * 1024 },
  )
  const size = 180 * 225
  assert.equal(pixels.length, frames.length * size)
  for (const [first, last, onset] of [
    [0, 24, 12],
    [24, 49, 37],
  ]) {
    let peak = 0,
      index = -1
    for (let frame = first + 1; frame < last; frame++) {
      let sum = 0
      for (let j = frame * size; j < (frame + 1) * size; j++)
        sum += Math.abs(pixels[j] - pixels[j - size])
      if (sum > peak) {
        peak = sum
        index = frame
      }
    }
    assert.equal(index, onset)
  }
  console.log(
    'Per-layer timing and mixed 24/25 fps cuts survived reload. Verified 49 frame timestamps over two seconds.',
  )
} catch (err) {
  await page.screenshot({ path: out + '/scene-clock-failure.png' })
  console.error((await page.locator('body').innerText()).slice(-540))
  throw err
} finally {
  await browser.close()
}
