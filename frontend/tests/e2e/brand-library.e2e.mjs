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
    page.setDefaultTimeout(18000)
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
    await page.goto(root + '/#brand')
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Studio Fern')
    await shot('brand-new')
    await btn('Cancel', dialog).click()
    assert.equal(await btn('Studio Fern').count(), 0)
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Studio Fern')
    await btn('Create kit', dialog).click()
    await btn('Studio Fern').waitFor()
    await btn('Edit palette').click()
    await dialog.getByLabel('Hex value').fill('#124738')
    await btn('Add colour', dialog).click()
    await dialog.getByLabel('Colour name').fill('Sunlight')
    await dialog.getByLabel('Hex value').fill('#F9C65A')
    assert.equal(await dialog.getByLabel('Green',{exact:true}).inputValue(),'198')
    await dialog.getByLabel('Red',{exact:true}).fill('196')
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C65A')
    await dialog.getByLabel('Blue',{exact:true}).fill('106')
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C66A')
    await dialog.locator('.ss-spectrum summary').click()
    await shot('brand-palette')
    await btn('Save palette', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.reload()
    await btn('Studio Fern').click()
    await btn('Edit palette').click()
    assert.ok(await dialog.getByRole('button', { name: 'Sunlight' }).isVisible())
    await btn('Sunlight', dialog).click()
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C66A')
    await btn('Remove colour', dialog).click()
    await btn('Cancel', dialog).click()
    await btn('Manage fonts').click()
    await btn('Browse fonts',dialog).first().click()
    await page.getByLabel('Search fonts').fill('Inter')
    await btn('Close fonts').click()
    await dialog.getByLabel('Display title',{exact:true}).selectOption('DM')
    await btn('Apply fonts',dialog).click()
    await btn('Manage media').click()
    for(const name of ['Light & shadow','First light','In the making','Quiet retreat'])
      await btn(name,dialog).click()
    await btn('Apply photos',dialog).click()
    await btn('Save kit').click()
    await btn('Save kit').waitFor({state:'hidden'})
    await page.reload()
    await btn('Studio Fern').click()
    await page.locator('.kit-photos img').nth(3).waitFor()
    await btn('Manage fonts').click()
    assert.equal(await dialog.getByLabel('Display title',{exact:true}).inputValue(),'DM')
    await btn('Cancel',dialog).click()
    await page.locator('.ss-body').evaluate(e=>e.scrollTop=0)
    await shot('brand')
    assert.deepEqual(await load(), original)
    await btn('Apply to project').click()
    await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption(doc.id)
    await page.locator('.kit-preview canvas').waitFor()
    await shot('brand-apply')
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), original)
    await btn('Apply to project').click()
    await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption(doc.id)
    await btn('Apply kit', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    await saveLocal(page).catch(async (e) => {
      console.error((await page.locator('body').innerText()).slice(0, 300), errors)
      throw e
    })
    const changed = await load()
    assert.equal(changed.pages[0].brand.name, 'Studio Fern')
    assert.equal(changed.pages[0].brand.ink, '#124738')
    assert.equal(changed.id, original.id)
    await page.getByTitle('Undo', { exact: true }).first().click()
    await saveLocal(page).catch(async (e) => {
      console.error((await page.locator('body').innerText()).slice(0, 300), errors)
      throw e
    })
    assert.deepEqual((await load()).pages, original.pages)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
