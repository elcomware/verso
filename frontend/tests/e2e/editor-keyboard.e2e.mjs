// EW-080 / EW-113 / EW-115. Exercise the production editor with real local
// downloads and no access to a Google, publisher or purchase account.
import assert from 'node:assert/strict'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const output = process.env.STUDIO_RESULTS || 'test-results/editor-keyboard'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, hasTouch: true })
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const button = (name, area = page) => area.getByRole('button', { name, exact: true })
const dialog = (name) => page.getByRole('dialog', { name, exact: true })
const press = (key) => page.keyboard.press(key)
const focused = async (target) => {
  await target.waitFor()
  assert.equal(await target.evaluate((el) => document.activeElement === el), true,
    'Keyboard focus should return to ' + await target.evaluate(el => el.outerHTML.slice(0, 88)))
}
const title = page.locator('[data-layer="title"]')
const editing = page.locator('.direct-copy')
const preview = page.getByRole('dialog', {name:/^(Preview|Aperçu)$/})
const counter = async (number, fr = false) => {
  const label = fr ? 'Page ' + number + ' sur 5' : 'Page ' + number + ' of 5'
  await preview.getByRole('status', { name: label, exact: true }).waitFor()
}
const save = async (language, touch = false) => {
  const trigger = button(language === 'fr' ? 'Exporter' : 'Export')
  if (touch) await trigger.tap()
  else await trigger.press('Enter')
  const sheet = dialog('Export design')
  const file = page.waitForEvent('download')
  const download = button('Save PNG', sheet)
  if (touch) await download.tap()
  else await download.press('Enter')
  const path = output + '/' + language + '.png'
  await (await file).saveAs(path)
  await sheet.waitFor({ state: 'detached' })
  await focused(trigger)
  const png = await readFile(path)
  assert.equal(png.readUInt32BE(16), 1080)
  assert.equal(png.readUInt32BE(20), 1350)
  return png
}
try {
  const seed = createProject()
  seed.pages = Array.from({ length: 5 }, (_, i) => {
    const p = blankPage()
    Object.assign(p.en, { label: 'Lomé', title: 'Edition ' + (i + 1), alt: 'Cover ' + (i + 1) })
    Object.assign(p.fr, { label: 'Lomé', title: 'Édition ' + (i + 1), alt: 'Couverture ' + (i + 1) })
    p.layers = [
      { id: 'title', kind: 'text', field: 'title', x: .1, y: .4, w: .8, size: 72 },
      ...['label', 'rule'].map((id, n) => ({
        id, ...(n ? { kind: 'box', h: .004 } : { kind: 'text', field: 'label', size: 28 }),
        x: .1, y: .1 + n * .06, w: .8, folderId: 'masthead', folderName: 'Masthead',
      })),
    ]
    return p
  })
  assert.ok((await page.request.put(origin + '/api/projects/' + seed.id, { data: seed })).ok())
  await page.goto(origin + '/#projects')
  await page.locator('.ws-project .ws-open').first().press('Enter')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await title.press('Enter')
  await editing.waitFor()
  await page.keyboard.insertText('First edition')
  await press('Control+Enter')
  await focused(title)
  await press('Enter')
  await editing.waitFor()
  await page.keyboard.insertText('Discard')
  await press('Escape')
  await focused(title)

  const masthead = page.locator('.pe-group').filter({ hasText: 'Masthead' })
  const disclosure = masthead.locator('summary')
  await disclosure.press('Enter')
  assert.equal(await masthead.evaluate((details) => details.open), false)
  await focused(disclosure)
  assert.equal(await editing.count(), 0)
  await press('Enter')
  assert.equal(await masthead.evaluate((details) => details.open), true)
  assert.equal(await page.locator('.pe-layer.chosen button[aria-pressed="true"][title^="Select "]').count(), 1)

  const trigger = button('Preview')
  await trigger.press('Enter')
  await counter(1)
  const image = preview.getByRole('img')
  assert.equal(await image.getAttribute('lang'), 'en')
  assert.ok(await image.getAttribute('aria-label'))
  await press('ArrowRight')
  await counter(2)
  await press('End')
  await counter(5)
  await press('ArrowRight')
  await counter(5)
  await press('ArrowLeft')
  await counter(4)
  await press('Home')
  await counter(1)
  await press('Escape')
  await preview.waitFor({ state: 'detached' })
  await focused(trigger)
  await press('Enter')
  await button('Close', preview).press('Enter')
  await focused(trigger)

  await button('Project options').press('Enter')
  await button('Edit caption', dialog('Project options')).press('Enter')
  const copy = dialog('Caption & alt text')
  const alt = copy.getByLabel('Alternative text', { exact: true })
  await alt.fill('')
  await button('Close tools', copy).press('Enter')
  await focused(button('Project options'))
  await trigger.press('Enter')
  await counter(1)
  assert.match(await image.getAttribute('aria-label'), /First edition/)
  await press('Escape')
  await preview.waitFor({ state: 'detached' })
  const en = await save('en')
  await page.getByLabel('Language', { exact: true }).selectOption('fr')
  const header = page.locator('.pe-head')
  for (const name of ['Mes projets', 'Options du projet', 'Enregistrer le projet', 'Annuler',
    'Rétablir', 'Notes du projet', 'Aperçu', 'Exporter']) {
    assert.equal(await button(name, header).getAttribute('title'), name)
  }
  await button('Exporter', header).hover()
  await page.getByRole('tooltip').filter({ hasText: /^Exporter$/ }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await title.tap()
  if (!(await editing.isVisible())) await title.tap()
  await editing.waitFor()
  await page.keyboard.insertText('Édition de Lomé')
  await button('Finish editing').tap()
  await button('Options du projet').tap()
  await button('Edit caption', dialog('Project options')).tap()
  const description = 'Édition de Lomé, ciel et mer'
  await alt.fill(description)
  await button('Close tools', copy).tap()
  await button('Aperçu').tap()
  await counter(1, true)
  assert.equal(await image.getAttribute('lang'), 'fr')
  assert.equal(await image.getAttribute('aria-label'), description)
  await button('Suivante', preview).tap()
  await counter(2, true)
  await button('Précédente', preview).tap()
  await counter(1, true)
  await button('Fermer', preview).tap()
  await preview.waitFor({ state: 'detached' })
  const fr = await save('fr', true)
  assert.ok(!fr.equals(en))
  await button('Mes projets').tap()
  await page.locator('.ss-projects').waitFor()
  assert.deepEqual(errors, [])
  console.log('Keyboard editing and cancellation, focus restoration, accessible EN/FR previews, touch navigation, PNG exports and return to Projects passed.')
} catch (error) {
  await page.screenshot({ path: output + '/keyboard-failure.png' })
  console.error(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 160)), errors)
  throw error
} finally {
  await browser.close()
}
