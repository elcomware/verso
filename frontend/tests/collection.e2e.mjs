import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from './save-local.mjs'
const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/collection'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 360, height: 806 }, hasTouch: true })
page.setDefaultTimeout(7500)
try {
  await page.goto(app + '/#create')
  await page.getByLabel('Template collection').selectOption({ label: 'Editorial' })
  const cards = page.locator('.editorial-card')
  await cards.nth(7).waitFor()
  await page.getByRole('button', { name: 'Dark', exact: true }).tap()
  await page.getByLabel('Layout language').selectOption('fr')
  await page.getByLabel('Template platform').selectOption('Pinterest')
  await page.getByLabel('Choose size').selectOption('pin')
  await cards.first().locator('canvas[data-rendered$=":fr"]').waitFor()
  for (const [width, height] of [
    [320, 640],
    [360, 806],
    [768, 1024],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(180)
    assert.ok(
      await page.locator('.ss-body').evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      String(width),
    )
    await page.screenshot({ path: out + '/' + width + '.png' })
  }
  await cards.nth(4).tap()
  await page.locator('.pe-board canvas[width="1000"]').waitFor()
  await saveLocal(page, false)
  const [record] = await (await page.request.get(app + '/api/projects')).json()
  const saved = await (await page.request.get(app + '/api/projects/' + record.id)).json()
  assert.equal(saved.format, 'pin')
  assert.equal(saved.locale, 'fr')
  assert.equal(saved.platform, 'Pinterest')
  assert.equal(saved.pages[0].light, false)
  assert.ok(saved.pages[0].fr.alt && saved.pages[0].en.caption)
  assert.equal(saved.pages.length, 1)
  await page.getByRole('button', { name: 'Templates', exact: true }).first().click()
  await page.locator('.page-layouts .editorial-card').first().waitFor()
  assert.equal(await page.locator('.page-layouts .editorial-card').count(), 8)
  console.log(
    'The same 8 layouts open in New design and Canvas. French copy, dark theme, target and format persisted.',
  )
} catch (e) {
  await page.screenshot({ path: out + '/error.png' })
  throw e
} finally {
  await browser.close()
}
