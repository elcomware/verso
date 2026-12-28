import {designFolds} from '../helpers/design-folds.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { cleanDesign } from '../helpers/clean-design.mjs'
// EW-021. Run against a fresh local profile with no other projects.
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import assert from 'node:assert/strict'
import { createProject } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/copy-variants'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
  acceptDownloads: true,
})
const at = (s) => page.locator(s)
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const field = (name) => page.getByLabel(name, { exact: true })
const scope = at('.pe-inspect .copy-scope')
const board = at('.pe-board canvas[width="1080"]').first()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(5000)

async function format(name) {
  await at('.platform-trigger').tap()
  await at('.platform-settings [data-size="' + name + '"]').tap()
  await at('.platform-settings footer button').tap()
  await at('.platform-settings').waitFor({ state: 'detached' })
}
async function headline(current, replacement) {
  await tap('Edit on canvas')
  const editor = at('.direct-copy')
  await editor.waitFor()
  assert.equal(await editor.textContent(), current)
  if (replacement) await page.keyboard.insertText(replacement)
  await page.keyboard.press(replacement ? 'Control+Enter' : 'Escape')
  await editor.waitFor({ state: 'detached' })
}
async function exportZip(caption, alt) {
  const preview = await board.evaluate((c) => c.toDataURL())
  await page.getByTitle('Export', { exact: true }).first().tap()
  await at('.types button').nth(4).tap()
  const download = page.waitForEvent('download')
  await at('.dialog .gold').tap()
  const entries = unzipSync(await readFile(await (await download).path()))
  const meta = JSON.parse(strFromU8(entries['manifest.json'])).pages[0]
  assert.deepEqual([meta.caption, meta.alt], [caption, alt])
  assert.equal(strFromU8(entries[meta.copy]), caption + '\n\nAlt text\n' + alt)
  const delivered = 'data:image/png;base64,' + Buffer.from(entries[meta.png]).toString('base64')
  assert.ok(
    await page.evaluate(
      async ([a, b]) => {
        async function pixels(src) {
          const im = new Image()
          im.src = src
          await im.decode()
          const c = document.createElement('canvas')
          c.width = im.width
          c.height = im.height
          c.getContext('2d').drawImage(im, 0, 0)
          return c.toDataURL()
        }
        return (await pixels(a)) === (await pixels(b))
      },
      [preview, delivered],
    ),
    'ZIP rendering differs from the selected size preview',
  )
  return delivered
}
try {
  await cleanDesign(page, url)
  await page.goto(url + '/#projects')
  const doc = createProject()
  doc.locale = 'fr'
  const p = doc.pages[0]
  p.en.title = 'Open house'
  p.fr.title = 'Portes ouvertes'
  p.fr.caption = 'Légende partagée'
  p.fr.alt = 'Texte partagé'
  await at('.ss-projects input[accept*=".json"]').setInputFiles({
    name: 'campaign.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(doc)),
  })
  await board.waitFor()
  await headline('Portes ouvertes', 'Les ateliers')
  await format('story')
  await headline('Les ateliers')
  await designFolds(page,'Contenu')
  await scope.tap()
  assert.equal(await scope.getAttribute('data-local'), 'true')
  await headline('Les ateliers', 'Atelier court')
  await tap('Project options')
  await tap('Edit caption')
  await at('.tool-sheet .copy-scope').first().tap()
  await field('Post caption').fill('Légende courte')
  await at('.tool-sheet .copy-scope').last().tap()
  await field('Alternative text').fill('Texte court')
  await tap('Close tools')
  await field('Language').selectOption('en')
  await headline('Open house')
  await field('Language').selectOption('fr')
  await format('square')
  await headline('Les ateliers', 'Venez demain')
  await format('portrait')
  await headline('Venez demain')
  await exportZip('Légende partagée', 'Texte partagé')
  await format('square')
  await headline('Venez demain')
  await format('story')
  await headline('Atelier court')
  await at('.sv-modes [data-stage=video]').tap()
  await at('.pm-title').first().tap()
  await tap('Text settings')
  await openVideoGroups(page, 'Contenu du texte')
  assert.equal(await field('Scene text').inputValue(), 'Atelier court')
  await field('Scene text').fill('À demain')
  await at('.sv-modes [data-stage=design]').tap()
  await headline('À demain')
  await saveLocal(page)
  const [row] = await (await page.request.get(url + '/api/projects')).json()
  const [saved] = (await (await page.request.get(url + '/api/projects/' + row.id)).json()).pages
  assert.equal(saved.fr.title, 'Venez demain')
  assert.equal(saved.copyOverrides.story.fr.title.value, 'À demain')
  assert.equal(saved.fr.caption, 'Légende partagée')
  assert.equal(saved.fr.alt, 'Texte partagé')
  await page.reload()
  await board.waitFor()
  await headline('À demain')
  const local = await exportZip('Légende courte', 'Texte court')
  await designFolds(page,'Contenu')
  await scope.tap()
  await headline('Venez demain')
  const shared = await exportZip('Légende courte', 'Texte court')
  assert.ok(shared !== local, 'resetting only the headline must change rendered pixels')
  // Persist the reset first, then prove Undo itself reaches storage.
  // A viewport change is not a signal that the autosave timer has fired.
  await page.keyboard.press('Control+s')
  const read = async () => (await (await page.request.get(url + '/api/projects/' + row.id)).json())
  const storedTitle = async (expected) => {
    const deadline = Date.now() + 8000
    do {
      const project = await read()
      const french = project.pages[0]
      assert.equal(french.fr.title, 'Venez demain')
      if (french.copyOverrides?.story?.fr?.title?.value === expected) return project.revision
      await page.waitForTimeout(80)
    } while (Date.now() < deadline)
    assert.fail('Story headline was not saved')
  }
  const resetRevision = await storedTitle(undefined)
  await tap('Undo')
  await headline('À demain')
  assert.ok(await storedTitle('À demain') > resetRevision)
  await page.setViewportSize({ width: 320, height: 640 })
  if (!(await scope.isVisible())) await tap('Open inspector')
  await designFolds(page,'Contenu')
  await scope.tap({ trial: true })
  const box = await scope.boundingBox()
  assert.ok(box.x >= 0 && box.x + box.width <= 321 && box.height >= 44)
  await page.screenshot({ path: out + '/copy-320.png' })
  await page.setViewportSize({ width: 1366, height: 768 })
  const locked = {
    tier: 'free',
    configured: true,
    matrix: { free: { pages: 5, 'control.size': 0 }, mini: { 'control.size': 1 } },
  }
  await page.route('**/api/billing', (r) => r.fulfill({ json: locked }))
  await page.reload()
  await board.waitFor()
  await headline('À demain')
  await designFolds(page,'Contenu')
  await scope.tap()
  await headline('Venez demain')
  assert.equal(await scope.isDisabled(), true)
  assert.equal(await scope.getAttribute('title'), 'Mini')
  assert.deepEqual(errors, [])
  console.log(
    'Two linked sizes, French exceptions, English isolation, canvas/video, save/reload, ZIP text and pixels, reset, undo narrow touch controls and policy downgrade passed.',
  )
} catch (e) {
  await page.screenshot({ path: out + '/copy-error.png' })
  console.error((await page.locator('body').innerText()).slice(-600))
  throw e
} finally {
  await browser.close()
}
