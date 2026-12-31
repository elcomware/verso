import {projectInput} from '../helpers/native.mjs'
// EW-015. Run against an isolated loopback profile with a synthetic transparent PNG.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createProject, blankPage } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/brand-checks'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const desktop = { width: 1366, height: 768 }
const page = await browser.newPage({ viewport: desktop, hasTouch: true })
page.setDefaultTimeout(9000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const dialog = page.getByRole('dialog', { name: /^(Preview|Aperçu)$/ })
const checks = dialog.locator('.pe-checks')
const close = () => dialog.getByTitle(/^(Close|Fermer)$/).tap()
const api = async (path = '') => (await page.request.get(url + '/api/projects' + path)).json()
const saved = async () => (await api('/' + (await api())[0].id)).pages[0]
try {
  assert.deepEqual(await api(), [])
  await page.goto(url + '/#projects')
  const doc = createProject()
  const design = blankPage()
  design.fill = '#ffffff'
  design.logo = 'full'
  design.brand = {
    ...design.brand,
    logo: await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 200
      canvas.height = 50
      canvas.getContext('2d').fillRect(40, 0, 120, 50)
      return canvas.toDataURL('image/png')
    }),
  }
  design.layers = [
    { id: 'mark', kind: 'brand', name: 'Verso logo', x: 0.1, y: 0.1, w: 200 / 1080 },
    { id: 'line', kind: 'box', name: 'Accent', x: 278 / 1080, y: 0.12, w: 0.03, h: 0.01 },
    {
      id: 'text1',
      kind: 'text',
      name: 'Note',
      x: 0.2,
      y: 0.35,
      w: 0.6,
      ink: '#000000',
      en: 'High contrast',
      fr: 'Contraste marqué',
      size: 38,
    },
    {
      id: 'text2',
      kind: 'text',
      name: 'Note',
      x: 0.2,
      y: 0.55,
      w: 0.6,
      ink: '#FFFFFF',
      en: 'Low contrast',
      fr: 'Contraste faible',
      size: 38,
      runs: { en: [{ from: 0, to: 3, italic: true }] },
    },
  ]
  doc.pages = [design]
  await page
    .locator('.ss-projects input[accept*=".verso,"]')
    .setInputFiles(projectInput(doc))
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await button('Preview').tap()
  await dialog.locator('details summary').click()
  await checks.getByText(/120 px · 140 px minimum/).waitFor()
  await checks.getByText(/13 px clear of Accent/).waitFor()
  await checks.getByText(/Low contrast · 1∶1/).waitFor()
  for (const [width, height] of [
    [1366, 768],
    [768, 1024],
    [806, 360],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await checks.scrollIntoViewIfNeeded()
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), 'overflow ' + width)
    await page.screenshot({ path: out + '/preview-' + width + '.png' })
  }
  await checks.getByRole('button', { name: /Use solid backing/ }).tap()
  await checks.getByText(/Low contrast/).waitFor({ state: 'detached' })
  await checks.getByText(/120 px · 140 px minimum/).waitFor()
  await checks.getByRole('button', { name: /Verso logo/ }).tap()
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('.pe-inspect .pe-heading').getByText('Logo', { exact: false }).waitFor()
  await page.setViewportSize(desktop)
  await saveLocal(page)
  const corrected = await saved()
  assert.equal(corrected.layers[3].textBackground, design.brand.ink)
  assert.deepEqual(corrected.layers[3].runs, design.layers[3].runs)
  assert.equal(corrected.layers[2].textBackground, undefined)
  assert.equal(corrected.brand.logo, design.brand.logo)
  await button('Undo').click()
  await page.getByLabel('Language', { exact: true }).selectOption('fr')
  await button('Preview').click()
  await dialog.locator('details summary').click()
  await checks.getByText(/Contraste faible · 1∶1/).waitFor()
  await checks.getByText(/Logo complet · 120 px/).waitFor()
  await close()
  assert.deepEqual(errors, [])
  console.log(
    'Export-scale logo width, alpha padding, clearance, sampled contrast, correction, undo, language and layer inspection passed.',
  )
} catch (e) {
  await page.screenshot({ path: out + '/failure.png' })
  console.error((await page.locator('body').innerText()).slice(-650))
  throw e
} finally {
  await browser.close()
}
