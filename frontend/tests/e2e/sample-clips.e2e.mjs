// Two distinct local MP4 sources survive trim, reorder, reload and full export.
// Verify decoded frames against the original files, not just the page model.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { measure, url, waitFrames } from '../helpers/bench-profile.mjs'
import { saveLocal } from '../helpers/save-local.mjs'

const out = process.env.STUDIO_RESULTS || 'test-results/sample-clips'
await mkdir(out, { recursive: true })
const result = out + '/two-clips.mp4'
const bytesPerFrame = 64 * 80 * 3
function frames(file) {
  const data = execFileSync('ffmpeg', ['-v', 'error', '-threads', '2', '-i',
    typeof file === 'string' ? file : 'pipe:0', '-vf', 'scale=64:80', '-pix_fmt', 'rgb24',
    '-f', 'rawvideo', '-'], {
    input: typeof file === 'string' ? undefined : file, maxBuffer: 4000000,
  })
  return Array.from({ length: data.length / bytesPerFrame }, (_, i) =>
    data.subarray(i * bytesPerFrame, (i + 1) * bytesPerFrame))
}
function difference(a, b) {
  let error = 0
  for (let i = 0; i < a.length; i++) error += Math.abs(a[i] - b[i])
  return error / a.length
}

await measure(async (page) => {
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  const tap = async (name) => button(name).click()
  const set = (name, value) => page.getByLabel(name, { exact: true }).fill(value)
  const clips = page.locator('.pm-clip')
  const samples = page.locator('.pm-samples')
  await page.goto(url + '/#motion')
  await clips.first().waitFor()
  assert.equal(await page.locator('.pm-samples video').count(), 0)
  for (const [width, height] of [[320, 640], [806, 360], [768, 1024], [1440, 950]]) {
    await page.setViewportSize({ width, height })
    if (!(await button('Samples').isVisible())) await tap('Browse project media')
    await tap('Samples')
    await page.waitForFunction(() => {
      const videos = Array.from(document.querySelectorAll('.pm-samples video'))
      return videos.length === 3 && videos.every((v) =>
        v.readyState >= 2 && v.duration === 3 && v.videoWidth === 512 && v.videoHeight === 640)
    })
    await waitFrames(page)
    assert.ok(await page.locator('.pm-bin').evaluate((p) => p.scrollWidth <= p.clientWidth + 1))
    await page.screenshot({ path: out + '/samples-' + width + '.png' })
    await tap('Preview Relay')
    await page.waitForFunction(() => document.querySelectorAll('.pm-samples video')[2]?.currentTime > .2)
    await tap('Pause Relay')
    if (await button('Close project media').isVisible()) await tap('Close project media')
  }
  await set('Search samples', 'cross')
  assert.equal(await samples.locator('video').count(), 1)
  await tap('Add Crossing clip')
  await tap('Video settings')
  await openVideoGroups(page, 'Clip timing')
  await page.getByLabel('Trim start', {exact:true}).waitFor()
  assert.equal(await clips.count(), 1, 'First import fills the empty scene')
  await set('Trim start', '0.4')
  await set('Clip length', '1.2')
  await tap('Samples')
  await tap('Add Orbit clip')
  await clips.nth(1).waitFor()
  await openVideoGroups(page, 'Clip timing')
  await set('Trim start', '1.2')
  await set('Clip length', '1.5')
  await openVideoGroups(page, 'Clip actions')
  await tap('Move clip earlier')
  await saveLocal(page)
  const [row] = await (await page.request.get(url + '/api/projects')).json()
  const doc = await (await page.request.get(url + '/api/projects/' + row.id)).json()
  assert.deepEqual(doc.pages.map((p) => [p.timing.start, p.duration]), [[1.2, 1.5], [.4, 1.2]])
  await page.reload()
  await clips.nth(1).waitFor()
  await tap('Video settings')
  await waitFrames(page)
  await page.screenshot({path:out+'/reopened.png',animations:'disabled'})
  await tap('Export')
  await page.locator('.types').getByRole('button', { name: 'MP4 motion' }).click()
  const download = page.waitForEvent('download', { timeout: 90000 })
  await tap('Save MP4')
  await (await download).saveAs(result)
})

const streams = JSON.parse(execFileSync('ffprobe', [
  '-v', 'error', '-show_streams', '-of', 'json', result,
])).streams
assert.deepEqual(streams.map((s) => [s.codec_name, s.width, s.height]), [['h264', 1080, 1350]])
const actual = frames(result)
assert.equal(actual.length, 81)
for (const [scene, first, last, start] of [['orbit', 0, 45, 1.2], ['crossing', 45, 81, .4]]) {
  const { default: encoded } = await import('../../src/features/video/samples/' + scene + '.ts')
  const original = frames(Buffer.from(encoded, 'base64'))
  assert.equal(original.length, 72)
  const errors = []
  for (let n = first; n < last; n++) {
    const index = Math.floor(24 * (start + (n - first) / 30) + 1e-6)
    const error = Math.min(...[-1, 0, 1].map((d) => difference(actual[n], original[index + d])))
    errors.push(error)
    assert.ok(error < 5, scene + ' frame ' + n + ' mean RGB error ' + error)
  }
  assert.ok(difference(actual[first], actual[last - 1]) > 3, 'Frozen ' + scene)
  console.log(scene, errors.length, 'matching frames, worst mean RGB error', Math.max(...errors).toFixed(2))
}
