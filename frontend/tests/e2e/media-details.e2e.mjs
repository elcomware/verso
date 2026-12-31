import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const doc = await seedDesign(page, root, theme === 'light' ? 'field' : 'clay')
    const load = async () => (await page.request.get(root + '/api/projects/' + doc.id)).json()
    const original = await load()
    await page.goto(root + '/#media')
    await page.locator('.ml-card img').first().waitFor()
    await shot('media')
    await page
      .getByLabel('Upload images', { exact: true })
      .setInputFiles('../assets/builtin/images/photographs/facade.jpg')
    await dialog.getByRole('checkbox').check()
    await btn('Import 1 file', dialog).click()
    await btn('Preview facade').click()
    await btn('Inspect image').click()
    await btn('View licence', dialog).waitFor()
    await shot('media-inspect')
    await btn('View licence', dialog).click()
    await dialog.getByLabel('Credit', { exact: true }).fill('Atelier 03')
    await dialog.getByLabel('Source or creator').fill('Atelier')
    await dialog.getByLabel('Usage rights').fill('Internal only')
    await dialog.getByLabel('Tags').fill('studio-test')
    await dialog.getByLabel('Include credit in projects').check()
    await shot('mediausage')
    await btn('Save details', dialog).click()
    await page.getByText('Details saved.').waitFor()
    await page.reload()
    await btn('My uploads').click()
    await page.getByLabel('Search media').fill('studio-test')
    await btn('Preview facade').click()
    await btn('Inspect image').click()
    await dialog.getByText('Internal only', { exact: true }).waitFor()
    await btn('Use in project', dialog).click()
    await btn(doc.name, dialog).click()
    await btn('Insert on page', dialog).waitFor()
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), original)
    await btn('Use in project', dialog).click()
    await btn(doc.name, dialog).click()
    await btn('Insert on page', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    await saveLocal(page)
    const changed = await load()
    assert.equal(changed.pages[0].layers.length, original.pages[0].layers.length + 1)
    assert.equal(changed.pages[0].layers[0].kind, 'image')
    for (const lang of ['en', 'fr']) assert.ok(changed.pages[0][lang].caption.includes('Atelier 03'))
    assert.deepEqual(changed.pages.slice(1), original.pages.slice(1))
    await page.getByTitle('Undo', { exact: true }).first().click()
    await saveLocal(page)
    assert.deepEqual((await load()).pages, original.pages)
    await page.getByTitle('Redo', { exact: true }).first().click()
    await saveLocal(page)
    assert.deepEqual((await load()).pages, changed.pages)
    await page.goto(root + '/#media')
    await btn('My uploads').click()
    await btn('Asset details: facade').click()
    const replacement = page.getByLabel('Select replacement image', { exact: true })
    const file = '../assets/builtin/images/photographs/chair.jpg'
    await replacement.setInputFiles(file)
    const review = page.locator('.media-review')
    await btn('Cancel', review).click()
    await dialog.getByText('Internal only', { exact: true }).waitFor()
    await replacement.setInputFiles(file)
    await review.getByRole('checkbox').check()
    await btn('Replace file', review).click()
    await page.getByText('Library file replaced.').waitFor()
    await btn('Asset details: chair').click()
    await dialog.getByText('Unverified', { exact: true }).waitFor()
    assert.deepEqual((await load()).pages, changed.pages)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
