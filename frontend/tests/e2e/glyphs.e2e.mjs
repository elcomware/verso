import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
import {designFolds} from '../helpers/design-folds.mjs'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/glyphs'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const desktop = { width: 1366, height: 768 }
const page = await browser.newPage({ viewport: desktop, hasTouch: true })
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const field = (name) => page.getByLabel(name, { exact: true })
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const preview = page.getByRole('dialog', { name: /^(Preview|Aperçu)$/ })
const notice = page.locator('.pe-centre .type-warning')
const board = page.locator('.pe-board canvas[width="1080"]')
async function type(value) {
  await tap('Edit on canvas')
  const editor = page.locator('.direct-copy')
  await editor.waitFor()
  await page.keyboard.insertText(value)
  assert.equal(await editor.textContent(), value)
  await page.keyboard.press('Control+Enter')
  await editor.waitFor({ state: 'detached' })
}
async function number(name, value) {
  await field(name).fill(String(value))
  await field(name).press('Enter')
}
try {
  await page.goto(url + '/#canvas')
  await board.waitFor()
  await type('Summer in Lomé')
  await chooseFont(field('Font family'),'Display')
  await number('Font size', 56)
  await page.locator('.ss-tabs').getByRole('button',{name:'Type',exact:true}).click()
  await designFolds(page,'Typography')
  await number('Line height', 125)
  await number('Tracking', 2)
  await field('Text alignment').selectOption('center')
  const bold = page.getByRole('button', { name:'Bold text', exact: true })
  const before = await bold.getAttribute('aria-pressed')
  await bold.tap()
  assert.notEqual(await bold.getAttribute('aria-pressed'), before)
  assert.equal(await notice.count(), 0)
  await field('Language').selectOption('fr')
  await type('Lomé · Ɛʋegbe')
  await notice.filter({ hasText: 'U+0190' }).waitFor()
  await shot('desktop')
  await tap('Aperçu')
  await preview.locator('.type-warning').filter({ hasText: 'Bodoni Moda' }).waitFor()
  await preview.locator('.type-warning').tap()
  await preview.waitFor({ state: 'hidden' })
  await field('Language').selectOption('en')
  await notice.waitFor({ state: 'hidden' })
  await field('Language').selectOption('fr')
  await notice.filter({ hasText: 'U+0190' }).waitFor()
  await page.locator('.ss-tabs').getByRole('button',{name:'Aspect',exact:true}).tap()
  await designFolds(page,'Fusion et visibilité')
  await tap('Hide layer')
  await notice.waitFor({ state: 'hidden' })
  await tap('Show layer')
  await notice.waitFor()
  await saveLocal(page, false)
  const [project] = await (await page.request.get(url + '/api/projects')).json()
  const saved = await (await page.request.get(url + '/api/projects/' + project.id)).json()
  const doc = saved.pages[0]
  assert.equal(doc.en.title, 'Summer in Lomé')
  assert.equal(doc.fr.title, 'Lomé · Ɛʋegbe')
  const title = doc.layers.find((l) => l.field === 'title')
  assert.equal(title.face, 'Display')
  assert.equal(title.tracking, 2)
  assert.equal(title.leading, 1.25)
  assert.equal(title.align, 'center')
  assert.equal(title.bold, before !== 'true')
  assert.equal(title.size, 56)
  await page.reload()
  await board.waitFor()
  await notice.filter({ hasText: 'U+0190' }).waitFor()
  for (const [width, height] of [
    [768, 1024],
    [806, 360],
    [320, 640],
    [360, 806],
  ]) {
    await page.setViewportSize({ width, height })
    await notice.waitFor()
    await notice.tap({ trial: true })
    const rect = await notice.boundingBox()
    assert.ok(rect.x >= -1 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1)
    const artwork = await board.boundingBox()
    assert.ok(artwork.y + artwork.height <= rect.y + 1, 'Warning covers the canvas at ' + width)
    await shot('warning-' + width)
  }
  await notice.tap()
  await tap('Utiliser Inter')
  await page.getByTitle('Close inspector',{exact:true}).tap()
  await notice.waitFor({ state: 'detached' })
  await page.setViewportSize(desktop)
  await field('Font family').waitFor()
  assert.equal(await fontValue(field('Font family')), 'Inter')
  await type('Lomé 🌻')
  await notice.filter({ hasText: 'U+1F33B' }).waitFor()
  assert.equal(await page.locator('.glyph-help button').count(), 0)
  await type('Lomé')
  await notice.waitFor({ state: 'detached' })
  await type('A long title '.repeat(80).trim())
  await notice.filter({ hasText: 'Le texte dépasse cette page' }).waitFor()
  await tap('Aperçu')
  await preview.locator('.type-warning').filter({ hasText: 'Le texte dépasse' }).tap()
  await tap('Annuler')
  await notice.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  console.log(
    'EW-012 passed EN/FR text, typography, font coverage and fallback, hidden text, overset, preview, save and touch layouts.',
  )
} catch (error) {
  await shot('failure')
  console.error(errors, (await page.locator('body').innerText()).slice(-700))
  throw error
} finally {
  await browser.close()
}
