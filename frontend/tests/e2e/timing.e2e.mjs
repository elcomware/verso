import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir,readFile } from 'node:fs/promises'
import {createHash} from 'node:crypto'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/timing'
await mkdir(out, { recursive: true })
const video = out + '/original.webm'
const wrong=out+'/different.webm'
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=320x240:r=15:d=6',
  '-an',
  '-c:v',
  'libvpx',
  '-threads',
  '2',
  '-deadline',
  'realtime',
  video,
])
execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color=c=red:s=320x240:r=15:d=6','-an','-c:v','libvpx','-threads','2','-deadline','realtime',wrong])
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1480, height: 900 } })
page.setDefaultTimeout(10000)
const label = (name) => page.getByLabel(name, { exact: true })
const tool = (name) => page.getByTitle(name, { exact: true })
const clip = page.locator('.pm-clip')
const set = async (name, val) => label(name).fill(String(val))
try {
  await page.goto(url + '/#motion')
  await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(video)
  await openVideoGroups(page, 'Clip timing')
  await label('Trim start').waitFor()
  assert.equal(await clip.count(), 1)
  await tool('Video settings').click()
  await openVideoGroups(page, 'Clip timing')
  await set('Trim start', 1)
  await set('Clip length', 4)
  await set('Speed', 1.5)
  assert.equal(await label('Clip length').inputValue(), '2.6')
  await tool('Undo').click()
  assert.equal(await label('Clip length').inputValue(), '4')
  await tool('Redo').click()
  await clip.first().click()
  await tool('Split clip').click()
  assert.equal(await clip.count(), 2)
  await tool('Save project').click()
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const list = await (await page.request.get(url + '/api/projects')).json()
  const doc = await (await page.request.get(url + '/api/projects/' + list[0].id)).json()
  const [l, r] = doc.pages
  assert.equal(l.duration, 1.3)
  assert.equal(r.duration, 1.3)
  assert.equal(l.timing.start, 1)
  assert.ok(Math.abs(r.timing.start - 2.95) < 1e-6)
  assert.equal(l.timing.speed, 1.5)
  assert.equal(l.timing.source.asset, r.timing.source.asset)
  assert.equal(l.timing.source.name,'original.webm')
  assert.equal(l.timing.source.sha256,createHash('sha256').update(await readFile(video)).digest('hex'))
  assert.deepEqual(r.timing.source,l.timing.source)
  assert.ok(!JSON.stringify(doc).includes(video),'Only basename, never native path')
  await page.reload()
  await tool('Video settings').click()
  await clip.first().click()
  await tool('Play').click()
  await tool('Pause').click()
  const second = await browser.newPage({ viewport: { width: 1480, height: 900 } })
  await second.goto(url + '/#motion')
  await second.getByText('Original video missing', { exact: false }).waitFor({ timeout: 12000 })
  await second.getByLabel('Relink original video').setInputFiles(wrong)
  await second.getByText(/saved original video checksum/).waitFor()
  await second.getByText('Original video missing',{exact:false}).waitFor()
  await second.getByLabel('Relink original video').setInputFiles(video)
  await second.getByText('Video relinked for all cuts from this source.').waitFor()
  await second.close()
  console.log(
    'Silent video import, trim, speed, undo, split, reload and separate profile relink passed.',
  )
  await tool('Export').click()
  await page.locator('.types').getByRole('button', { name: 'MP4 motion' }).click()
  const event = page.waitForEvent('download', { timeout: 90000 })
  await page.getByRole('button', { name: 'Save MP4' }).click()
  const target = out + '/rendered.mp4'
  await (await event).saveAs(target)
  const streams = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', target]),
  ).streams
  assert.equal(streams.length, 1)
  assert.equal(Number(streams[0].nb_frames), 78)
  console.log('MP4 export verified with ffprobe, 78 frames / 2.6 seconds.')
} catch (err) {
  await page.screenshot({ path: out + '/timing-failure.png' })
  console.error((await page.locator('body').innerText()).slice(-590))
  throw err
} finally {
  await browser.close()
}
