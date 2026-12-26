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
  const save = async () => {
    await page.keyboard.press('Control+s')
    await page.getByTitle('Saved locally · Ctrl+S').waitFor({ state: 'attached' })
  }
  await page.goto(url + '/#advanced')
  await page.getByRole('button', { name: 'Announcement', exact: true }).click()
  await page.getByRole('button', { name: 'Use template', exact: true }).click()
  await $('canvas[aria-label][width="1080"]').waitFor()
  await page.getByTitle('Saved locally · Ctrl+S').waitFor()
  await page.screenshot({ path: work + '/desktop.png' })
  const headline = $('.right textarea').first()
  await headline.fill('Designed for\nyour team.')
  await save()
  await page.reload()
  assert.equal(await headline.inputValue(), 'Designed for\nyour team.')
  await page.getByTitle('Duplicate page').click()
  await page.getByText('Founder’s note', { exact: true }).click()
  await save()
  assert.equal((await api('projects/' + (await api('projects'))[0].id)).pages.length, 2)
  const output = async (index, ext) => {
    await $('.top .gold').click()
    await $('.types button').nth(index).click()
    const event = page.waitForEvent('download', { timeout: 90000 })
    await $('.dialog .gold').click()
    const download = await Promise.race([
      event,
      $('.dialog [role=alert]')
        .waitFor({ timeout: 90000 })
        .then(async () => {
          throw Error(await $('.dialog [role=alert]').textContent())
        }),
    ])
    assert.ok(download.suggestedFilename().endsWith('.' + ext))
    const file = work + '/export.' + ext
    await download.saveAs(file)
    const data = await readFile(file)
    assert.ok(data.length > 350)
    console.log(ext, data.length, 'bytes')
    return data
  }
  const png = await output(0, 'png')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350])
  assert.equal((await output(1, 'jpg')).readUInt16BE(0), 0xffd8)
  assert.equal((await output(2, 'webp')).toString('ascii', 8, 12), 'WEBP')
  assert.equal((await PDFDocument.load(await output(3, 'pdf'))).getPageCount(), 2)
  assert.deepEqual(Object.keys(unzipSync(await output(4, 'zip'))).sort(), [
    '01.jpg',
    '01.png',
    '01.txt',
    '02.jpg',
    '02.png',
    '02.txt',
    'manifest.json',
  ])
  assert.equal(JSON.parse((await output(6, 'json')).toString()).pages.length, 2)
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
    assert.equal((await output(5, 'mp4')).toString('ascii', 4, 8), 'ftyp')
  } else console.log('Device does not support H.264 encoding')
  await $('.schedule').click()
  const dialog = page.getByRole('dialog')
  const button = (name) => dialog.getByRole('button', { name, exact: true })
  await button('LinkedIn').click()
  await button('Facebook').click()
  await button('Schedule').click()
  await $('.ep-poster img').waitFor()
  await page.screenshot({ path: work + '/planner.png' })
  await button('Schedule post').click()
  await $('.ep-delivery').nth(1).waitFor()
  let queue = await api('deliveries')
  assert.equal(queue.length, 2)
  assert.ok(queue.every((j) => j.status === 'queued' && !j.auto))
  await button('Cancel delivery').first().click()
  await button('Confirm cancellation').click()
  await page.getByText('Cancelled', { exact: true }).first().waitFor()
  assert.equal((await api('deliveries')).filter((d) => d.status === 'cancelled').length, 1)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTitle('Page 1', { exact: true }).click()
  await page.screenshot({ path: work + '/phone.png' })
  await page.getByTitle('Resize', { exact: true }).click()
  await $('.format').nth(2).click()
  await $('canvas[aria-label][height="1920"]').waitFor()
  await page.getByTitle('Change copy language').click()
  await page.getByTitle('Change copy language').filter({ hasText: 'FR' }).waitFor()
  await save()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('All editor, export, scheduling and mobile viewport checks passed.')
} finally {
  await browser.close()
}
