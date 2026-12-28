import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'
const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/collection'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 360, height: 806 }, hasTouch: true })
page.setDefaultTimeout(7500)
try {
  await page.goto(app + '/#create')
  assert.equal(await page.locator('.editorial-card').count(),0)
  await page.getByRole('button',{name:'Editorial layouts',exact:true}).tap()
  const cards = page.locator('.editorial-card')
  await cards.nth(23).waitFor()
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
  const filter = page.getByLabel('Type de campagne')
  await filter.selectOption({ label: 'Données en images' })
  assert.equal(await cards.count(), 2)
  await cards.first().locator('canvas[data-rendered$=":fr"]').waitFor()
  await cards.first().tap()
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
  assert.match(saved.pages[0].edition, /^editorial-/)
  assert.ok(saved.pages[0].layers.some((l) => !l.field && l.kind === 'text' && l.en && l.fr))
  await page.getByRole('button', { name: 'Templates', exact: true }).first().click()
  await page.locator('.page-layouts .editorial-card').first().waitFor()
  assert.equal(await page.locator('.page-layouts .editorial-card').count(), 24)
  assert.equal(await page.locator('.page-layouts .editorial-series').count(), 0)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(app + '/#create')
  assert.equal(await page.locator('.editorial-card').count(),0)
  await page.getByRole('button',{name:'Modèles éditoriaux',exact:true}).tap()
  await page.getByLabel('Langue du modèle').selectOption('fr')
  await filter.selectOption({ label: 'Carrousels' })
  await page.getByRole('button', { name: /Utiliser le carrousel complet/ }).tap()
  await page.locator('.pe-board canvas').first().waitFor()
  await saveLocal(page)
  const other = (await (await page.request.get(app + '/api/projects')).json()).find((d) => d.id !== record.id)
  const series = await (await page.request.get(app + '/api/projects/' + other.id)).json()
  assert.equal(series.locale, 'fr')
  assert.deepEqual(
    series.pages.map((p) => p.edition),
    ['editorial-shadewalk', 'editorial-shaderoute'],
  )
  assert.notEqual(series.pages[0].id, series.pages[1].id)
  console.log(
    'The same 24 layouts open in New content and Canvas. French copy, dark theme, target and format persisted.',
  )
} catch (e) {
  await page.screenshot({ path: out + '/error.png' })
  throw e
} finally {
  await browser.close()
}
