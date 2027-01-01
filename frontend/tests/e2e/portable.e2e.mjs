import { openProjectFileAction } from '../helpers/project-file-menu.mjs'
// Two separate browser profiles. Only the local test host is reachable.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { addAudio } from '../helpers/audio-tracks.mjs'
import { noiseTrack } from '../helpers/local-motion.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync, zipSync } from 'fflate'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/portable'
await mkdir(out, { recursive: true })
const source = out + '/source.webm'
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=320x240:r=30:d=3',
  '-c:v',
  'libvpx',
  '-threads',
  '2',
  '-deadline',
  'realtime',
  source,
])
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const errors = []
async function profile() {
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1366, height: 800 } })
  page.setDefaultTimeout(10000)
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(url + '/')
      ? r.continue()
      : r.abort(),
  )
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const click = (page, name) => page.getByRole('button', { name, exact: true }).first().click()
const api = async (page, id = '') =>
  (await page.request.get(url + '/api/projects' + (id ? '/' + id : ''))).json()
async function backup(page) {
  await page.getByTitle('Export', { exact: true }).first().click()
  const format = page.getByRole('button', { name: 'MP4 motion · Format', exact: true })
  await format.or(page.getByRole('button', { name: /^Portable backup/ })).first().waitFor()
  if (await format.isVisible()) await format.click()
  await page.getByRole('button', { name: /^Portable backup/ }).click()
  const event = page.waitForEvent('download', { timeout: 15000 })
  await click(page, 'Save backup')
  const download = await event
  assert.match(download.suggestedFilename(), /\.verso$/)
  return new Uint8Array(await readFile(await download.path()))
}
async function upload(page, bytes) {
  const choose = page.waitForEvent('filechooser')
  await openProjectFileAction(page,'Import project')
  await (await choose).setFiles({
    name: 'campaign.verso',
    mimeType: 'application/zip',
    buffer: Buffer.from(bytes),
  })
}
async function rejectDamaged(page) {
  const error = page.getByRole('dialog', { name: 'Couldn’t open this file' })
  await error.getByRole('alert').filter({ hasText: /damaged Verso/ }).waitFor()
  await error.getByRole('button', { name: 'Cancel', exact: true }).click()
  await error.waitFor({ state: 'hidden' })
}
let page = await profile()
try {
  await page.goto(url + '/#motion')
  await click(page, 'Video settings')
  await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(source)
  await openVideoGroups(page, 'Clip timing')
  await page.getByLabel('Trim start', { exact: true }).waitFor()
  await click(page, 'Duplicate clip')
  await click(page, 'Audio settings')
  await addAudio(page, 'Music')
  const audio = { name: 'Underlay.wav', mimeType: 'audio/wav', buffer: noiseTrack(6) }
  await page.getByLabel('Import audio file', { exact: true }).setInputFiles(audio)
  await page.getByLabel(/I own this recording/).check()
  await addAudio(page, 'Sound effects')
  await click(page, 'Shoreline ambience')
  await page.locator('.pm-sound[data-slot="effects"]').filter({ hasText: 'Shoreline.wav' }).waitFor()
  await openVideoGroups(page, 'Volume & playback')
  await page.getByLabel('Volume', { exact: true }).fill('35')
  await saveLocal(page, false)
  const [row] = await api(page)
  const original = await api(page, row.id)
  const archive = await backup(page)
  const files = unzipSync(archive)
  const paths = Object.keys(files)
  assert.equal(paths.filter((p) => p.startsWith('media/video-')).length, 1)
  assert.equal(paths.length, 6)
  const clip = paths.find((p) => p.startsWith('media/video-'))
  assert.deepEqual(Buffer.from(files[clip]), await readFile(source))
  assert.deepEqual(Buffer.from(files['media/audio']), audio.buffer)
  assert.ok(files['media/effects'].length > 1000)
  const manifest = JSON.parse(Buffer.from(files['manifest.json']))
  assert.ok(manifest.fonts.includes('Inter') && manifest.mix)
  assert.equal(manifest.tracks.effects.gain, 0.35)
  assert.notEqual(manifest.mix.gain, manifest.tracks.effects.gain)
  const names = info => info.files.filter(file => file.type.startsWith('audio/')).map(file => file.name).sort()
  assert.deepEqual(names(manifest), ['Shoreline.wav', audio.name])
  await page.close()
  page = await profile()
  await page.goto(url + '/#projects')
  const bad = unzipSync(archive)
  bad[clip][10] ^= 1
  await upload(page, zipSync(bad, { level: 0 }))
  await rejectDamaged(page)
  assert.deepEqual(
    (await api(page)).map((d) => d.id),
    [row.id],
  )
  const attempt = zipSync({ ...files, '../outside': new Uint8Array(1) }, { level: 0 })
  await upload(page, attempt)
  await rejectDamaged(page)
  assert.deepEqual(
    (await api(page)).map((d) => d.id),
    [row.id],
  )
  await upload(page, archive)
  await page.locator('.pm-screen canvas,.pe-board canvas').first().waitFor({timeout:20000})
  const next = (await api(page)).find((r) => r.id !== row.id)
  const saved = await api(page, next.id)
  assert.notEqual(saved.pages[0].id,original.pages[0].id)
  const content=pages=>pages.map(({id,layers,...page})=>({...page,layers:layers?.map(({id,...layer})=>layer)}))
  assert.deepEqual(content(saved.pages),content(original.pages))
  assert.deepEqual((await api(page, row.id)).pages, original.pages)
  const restored = unzipSync(await backup(page))
  assert.deepEqual(restored[clip], files[clip])
  assert.deepEqual(restored['media/audio'], files['media/audio'])
  assert.deepEqual(restored['media/effects'], files['media/effects'])
  const second = JSON.parse(Buffer.from(restored['manifest.json']))
  assert.deepEqual(second.mix, manifest.mix)
  assert.deepEqual(second.tracks, manifest.tracks)
  assert.deepEqual(names(second), names(manifest))
  assert.deepEqual(errors, [])
  console.log(
    'Fresh profile restored two cuts from one video, music, sound effects, names, mix and pages. Invalid path and damaged source rejected.',
  )
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(-520))
  await page.screenshot({ path: out + '/failed.png' })
  throw e
} finally {
  await browser.close()
}
