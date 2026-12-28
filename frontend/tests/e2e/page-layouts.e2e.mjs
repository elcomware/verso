import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'
const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/page-layouts'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 360, height: 806 }, hasTouch: true })
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const dialog = page.getByRole('dialog', { name: 'Page templates' })
page.setDefaultTimeout(6500)
const read = async () => {
  await saveLocal(page, false)
  const [record] = await (await page.request.get(app + '/api/projects')).json()
  return (await page.request.get(app + '/api/projects/' + record.id)).json()
}
try {
  await page.goto(app + '/#projects')
  await page.locator('.ws-project .ws-open').first().click()
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  const before = await read()
  assert.ok(before.pages.length > 1)
  await tap('More')
  await tap('Templates')
  await dialog.getByLabel('Find a page template').fill('bloom')
  await tap('View In Bloom pages')
  await dialog.locator('canvas[data-rendered]').last().waitFor()
  await page.screenshot({ path: out + '/collection.png' })
  await tap('Use In Bloom page 2')
  const after = await read()
  assert.equal(after.pages[0].id, before.pages[0].id)
  assert.notEqual(after.pages[0].en.title, before.pages[0].en.title)
  assert.equal(after.pages[0].duration, before.pages[0].duration)
  assert.equal(after.format, before.format)
  assert.deepEqual(after.pages.slice(1), before.pages.slice(1))
  await tap('Undo')
  assert.deepEqual((await read()).pages, before.pages)
  console.log('Changed one page from a collection on a phone. Other pages, duration, format and undo passed.')
} finally {
  await browser.close()
}
