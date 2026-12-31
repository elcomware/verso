import {readVisual} from '../helpers/native.mjs'
import {designFolds} from '../helpers/design-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
// Run against an isolated local server with no account credentials.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const work = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(work, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--disable-gpu'],
})
try {
  const context = await browser.newContext({
    viewport: { width: 1410, height: 870 },
    acceptDownloads: true,
  })
  const api = async (path) => (await context.request.get(url + '/api/' + path)).json()
  assert.equal((await api('projects')).length, 0, 'Use a fresh data directory')
  assert.equal(
    (await api('channels')).some((c) => c.connected),
    false,
    'Run in manual mode only',
  )
  const page = await context.newPage()
  page.setDefaultTimeout(9500)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const $ = (selector) => page.locator(selector)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const save = async () => {
    await saveLocal(page, false)
  }
  const project = async () => api('projects/' + (await api('projects'))[0].id)
  await page.goto(url + '/?start=post#canvas')
  await $('.pe-board canvas[width="1080"]').waitFor()
  await page.screenshot({ path: work + '/desktop.png' })
  const headline = page.getByLabel('Selected text', { exact: true })
  const contentTab = page.getByRole('group', { name: 'Layer settings' })
    .getByRole('button', { name: 'Content', exact: true })
  await contentTab.click()
  assert.equal(await contentTab.getAttribute('aria-pressed'), 'true')
  await designFolds(page,'Content')
  await headline.fill('Designed for\nyour team.')
  await save()
  await page.reload()
  await contentTab.click()
  assert.equal(await contentTab.getAttribute('aria-pressed'), 'true')
  await designFolds(page,'Content')
  assert.equal(await headline.inputValue(), 'Designed for\nyour team.')
  await click('Duplicate page')
  await click('Templates')
  await page.getByLabel('Template category').selectOption('carousel')
  await page.getByRole('button', { name: /^Indigo Wave · Page 1 ·/ }).click()
  await $('.platform-trigger').click()
  await page.getByLabel('Design platform').selectOption('LinkedIn')
  await $('.platform-settings footer button').click()
  await save()
  const stored = await project()
  assert.deepEqual(
    stored.pages.map((p) => p.en.title),
    ['Designed for\nyour team.', 'LEARN ENGLISH'],
  )
  const output = async (option, ext) => {
    await click('Export')
    await $('.types').getByRole('button', { name: option }).click()
    const event = page.waitForEvent('download', { timeout: 90000 })
    await click(ext==='verso'?'Save backup':'Save ' + ext.toUpperCase())
    const download = await Promise.race([
      event,
      $('.dialog [role=alert]')
        .waitFor({ timeout: 90000 })
        .then(async () => {
          throw Error(await $('.dialog [role=alert]').textContent())
        }),
    ])
    if (ext === 'verso') assert.equal(download.suggestedFilename(), 'Untitled-post.verso')
    else assert.ok(download.suggestedFilename().endsWith('-linkedin-portrait.' + ext) ||
      download.suggestedFilename().endsWith('-linkedin-portrait-02.' + ext), download.suggestedFilename())
    const file = work + '/export.' + ext
    await download.saveAs(file)
    const data = await readFile(file)
    assert.ok(data.length > 350)
    console.log(ext, data.length, 'bytes')
    return data
  }
  const png = await output('PNG Current page', 'png')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350])
  const jpeg = await output('JPEG Current page', 'jpg')
  assert.equal(jpeg.readUInt16BE(0), 0xffd8)
  assert.equal((await output('WebP', 'webp')).toString('ascii', 8, 12), 'WEBP')
  assert.equal((await PDFDocument.load(await output('PDF document', 'pdf'))).getPageCount(), 2)
  const files = unzipSync(await output('PNG + JPEG carousel', 'zip'))
  const manifest = JSON.parse(Buffer.from(files['manifest.json']))
  assert.equal(manifest.platform, 'LinkedIn')
  assert.deepEqual(
    manifest.pages.map((p) => p.id),
    stored.pages.map((p) => p.id),
  )
  assert.ok(Buffer.from(files['02.png']).equals(png), 'Carousel PNG must match the single image')
  assert.ok(Buffer.from(files['02.jpg']).equals(jpeg), 'Carousel JPEG must match the single image')
  for (const [index, p] of stored.pages.entries()) {
    const item = manifest.pages[index]
    assert.equal(Buffer.from(files[item.copy]).toString(), p.en.caption + '\n\nAlt text\n' + p.en.alt)
  }
  assert.deepEqual(Object.keys(files).sort(), [
    '01.jpg',
    '01.png',
    '01.txt',
    '02.jpg',
    '02.png',
    '02.txt',
    'manifest.json',
  ])
  assert.deepEqual(readVisual(await output('Portable backup', 'verso')).pages, stored.pages)
  if (
    await page.evaluate(
      async () =>
        typeof VideoEncoder !== 'undefined' &&
        (
          await VideoEncoder.isConfigSupported({
            codec: 'avc1.42002a',
            width: 1080,
            height: 1350,
            bitrate: 5000000,
            framerate: 30,
          })
        ).supported,
    )
  ) {
    assert.equal((await output('MP4 motion', 'mp4')).toString('ascii', 4, 8), 'ftyp')
    const result = page.getByRole('dialog', { name: 'Video exported' })
    await result.getByRole('button', { name: 'Done', exact: true }).click()
    await result.waitFor({ state: 'hidden' })
  } else console.log('Device does not support H.264 encoding')
  await page.getByTitle('Project options').click()
  await click('Schedule post')
  const dialog = page.getByRole('dialog')
  const button = (name) => dialog.getByRole('button', { name, exact: true })
  await button('LinkedIn').click()
  await button('Facebook').click()
  await button('Schedule').click()
  await $('.ep-poster img').waitFor()
  await page.screenshot({ path: work + '/planner.png' })
  await button('Schedule post').click()
  await $('.ep-delivery').nth(1).waitFor()
  const queue = await api('deliveries')
  assert.equal(queue.length, 2)
  assert.ok(queue.every((j) => j.status === 'queued' && !j.auto))
  await button('Cancel delivery').first().click()
  await button('Confirm cancellation').click()
  await page.getByText('Cancelled', { exact: true }).first().waitFor()
  assert.equal((await api('deliveries')).filter((d) => d.status === 'cancelled').length, 1)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.pe-inspect').waitFor({ state: 'hidden' })
  await page.getByTitle('Page 1', { exact: true }).click()
  await page.screenshot({ path: work + '/phone.png' })
  await click('Close panel')
  await $('.sv-modes [data-stage=publish]').click()
  await click('Platform & size')
  await $('.platform-settings button[data-size=story]').click()
  await click('Apply to 2 pages')
  await $('.sv-modes [data-stage=design]').click()
  await $('.pe-board canvas[height="1920"]').waitFor()
  await click('Layers')
  await page.getByLabel('Language', { exact: true }).selectOption('fr')
  await $('.pe-layers').getByRole('button', { name: 'Terminé', exact: true }).click()
  await save()
  const mobile = await project()
  assert.equal(mobile.format, 'story')
  assert.equal(mobile.locale, 'fr')
  assert.equal(mobile.pages[0].en.title, 'Designed for\nyour team.')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('All editor, export, scheduling and mobile viewport checks passed.')
} finally {
  await browser.close()
}
