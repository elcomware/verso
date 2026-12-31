import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/custom-size'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 320, height: 640 },
  hasTouch: true,
  acceptDownloads: true,
})
const at = (s) => page.locator(s)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const size = at('.platform-trigger')
const apply = at('.platform-settings footer button')
const width = page.getByLabel('Width (px)', { exact: true })
const height = page.getByLabel('Height (px)', { exact: true })
const board = (w, h) =>
  at('.pe-board canvas[width="' + w + '"][height="' + h + '"]')
    .first()
    .waitFor()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(10000)
try {
  await page.clock.setFixedTime(new Date('2027-02-01T00:00:00Z'))
  await page.goto(url + '/#create')
  await btn('Blank post').tap()
  await page.locator('.sv-modes [data-stage=design]').click()
  await board(1080, 1350)
  await size.tap()
  await page.getByLabel('Design platform').selectOption('YouTube')
  await at('[data-size="story"]').tap()
  await at('.placement-guide [role=alert]').waitFor({ state: 'attached' })
  await btn('Custom size').tap()
  await width.fill('4097')
  assert.equal(await apply.isDisabled(), true)
  await width.fill('900')
  await height.fill('1600')
  await board(900, 1600)
  await btn('Swap dimensions').tap()
  await board(1600, 900)
  await page.keyboard.press('Escape')
  await board(1080, 1350)
  await size.tap()
  await page.getByLabel('Design platform').selectOption('YouTube')
  await btn('Custom size').tap()
  await width.fill('900')
  await height.fill('1600')
  await board(900, 1600)
  assert.equal(await at('.tool-sheet').evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await page.screenshot({ path: out + '/phone.png' })
  await apply.tap()
  await saveLocal(page)
  const [row] = await (await page.request.get(url + '/api/projects')).json()
  const design = await (await page.request.get(url + '/api/projects/' + row.id)).json()
  assert.deepEqual(
    [design.format, design.platform, design.presetVersion],
    ['custom-900x1600', 'YouTube', 1],
  )
  await page.reload()
  await board(900, 1600)
  await btn('Video editor').tap()
  await size.tap()
  assert.deepEqual([await width.inputValue(), await height.inputValue()], ['900', '1600'])
  await btn('Close tools').tap()
  await btn('Back to canvas').tap()
  await page.setViewportSize({ width: 1440, height: 920 })
  await btn('Canvas view').click()
  await at('.ss-view-menu').getByTitle('Safe area', { exact: true }).click()
  assert.equal(await at('.safe-guide').evaluate((el) => el.style.inset), '12% 15% 22% 7%')
  await page.keyboard.press('Escape')
  await size.click()
  await at('.placement-guide summary').click()
  await page.screenshot({ path: out + '/desktop.png' })
  await btn('Close tools').click()
  await page.getByTitle('Export', { exact: true }).click()
  await at("dialog.poster-output summary").click()
  await btn("All export options").click()
  await at('.types button').nth(4).click()
  const download = page.waitForEvent('download')
  await at('.dialog .gold').click()
  const entries = unzipSync(await readFile(await (await download).path()))
  const { guide, pages } = JSON.parse(Buffer.from(entries['manifest.json']))
  assert.deepEqual(
    [guide.version, guide.channel, guide.route, guide.width, guide.height, guide.custom],
    [1, 'YouTube', 'manual-handoff', 900, 1600, true],
  )
  const png = Buffer.from(entries[pages[0].png])
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [900, 1600])
  assert.deepEqual(errors, [])
  console.log('Custom size, review reminder, preview, cancel, save, motion, guide, ZIP and PNG passed.')
} catch (e) {
  await page.screenshot({ path: out + '/failed.png' })
  throw e
} finally {
  await browser.close()
}
