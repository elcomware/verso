// This test writes only to a disposable local Studio database.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1430, height: 920 }, acceptDownloads: true })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(14000)
  const $ = (css) => page.locator(css)
  const tool = (title) => page.getByTitle(title, { exact: true })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const api = async (path) => (await page.request.get(url + '/api/' + path)).json()
  const saved = tool('Saved locally · Ctrl+S')
  async function save() {
    await page.keyboard.press('Control+s')
    await saved.waitFor()
  }
  assert.deepEqual(await api('projects'), [])
  await page.goto(url)
  await page.getByRole('button', { name: 'Announcement', exact: true }).click()
  await page.getByRole('button', { name: 'Use template', exact: true }).click()
  await saved.waitFor()
  const project = async (id) => api('projects/' + id)
  const original = (await api('projects'))[0].id
  const blank = await project(original)
  assert.ok(!/elcomware/i.test(JSON.stringify(blank)))
  assert.equal(blank.pages[0].logo, 'none')
  assert.equal(blank.pages[0].brand.logo, '')
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 370
    c.height = 100
    const g = c.getContext('2d')
    g.fillStyle = '#ff9766'
    g.fillRect(0, 20, 60, 60)
    g.fillStyle = '#fff'
    g.font = 'bold 52px Arial'
    g.fillText('ATELIER', 83, 68)
    return c.toDataURL().split(',')[1]
  })
  const image = { name: 'Atelier.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }
  const art = () => $('canvas[aria-label]').evaluate((c) => c.toDataURL())
  await $('canvas[aria-label][width="1080"]').waitFor()
  const beforeTheme = await art()
  await tool('Brand').click()
  await page.getByLabel('Workspace appearance').selectOption('plum')
  assert.equal(await $('.studio').getAttribute('data-appearance'), 'plum')
  assert.ok((await art()) === beforeTheme, 'workspace theme changed the design')
  await page.getByLabel('Brand name', { exact: true }).fill('Atelier')
  await page.getByLabel('ink hex').fill('#342140')
  await page.getByLabel('accent hex').fill('#ff9766')
  await page.getByLabel('Typeface').selectOption('Montserrat')
  await page.getByLabel('Upload brand logo').setInputFiles(image)
  await $('.brand-proof img').waitFor()
  await click('Save as default')
  await page.getByText(/Your default is saved/).waitFor()
  assert.equal((await api('kits')).brand.name, 'Atelier')
  assert.equal((await project(original)).pages[0].logo, 'none')
  await click('Apply theme')
  await save()
  const custom = (await project(original)).pages[0]
  assert.equal(custom.brand.ink, '#342140')
  assert.equal(custom.logo, 'full')
  assert.equal(custom.en.footer, 'Atelier')
  assert.equal(custom.fr.footer, 'Atelier')
  await page.screenshot({ path: out + '/brand.png' })
  await tool('Templates').click()
  await page.getByText('Founder’s note', { exact: true }).click()
  await save()
  assert.deepEqual((await project(original)).pages[0].brand, custom.brand)
  await page.reload()
  await $('.studio[data-appearance=plum]').waitFor()
  await tool('Projects').click()
  await click('Blank canvas')
  await save()
  const current = (await api('projects')).find((d) => d.id !== original)
  assert.ok(current)
  assert.deepEqual((await project(current.id)).pages[0].brand, custom.brand)
  await tool('Backgrounds').click()
  await tool('Packs').click()
  await page.getByLabel('Collection name').fill('Archive')
  await page.getByLabel('Add images to new pack').setInputFiles([image, { ...image, name: 'Sample.png' }])
  await tool('Use Sample').click()
  await save()
  const chosen = (await project(current.id)).pages[0].background
  assert.equal(chosen.name, 'Sample')
  const savePack = page.waitForEvent('download')
  await tool('Export Archive').click()
  const pack = await readFile(await (await savePack).path())
  assert.equal(JSON.parse(pack).backgrounds.length, 2)
  page.once('dialog', (dialog) => dialog.accept())
  await tool('Remove Archive').click()
  await tool('Use Sample').waitFor({ state: 'detached' })
  assert.equal((await api('kits')).packs.length, 0)
  await page.reload()
  await saved.waitFor()
  assert.deepEqual((await project(current.id)).pages[0].background, chosen)
  await tool('Backgrounds').click()
  await tool('Packs').click()
  await page
    .getByLabel('Import background pack')
    .setInputFiles({ name: 'pack.json', mimeType: 'application/json', buffer: pack })
  await tool('Use Sample').waitFor()
  await tool('Projects').click()
  await tool('Use Untitled post as template').first().click()
  await save()
  assert.equal((await api('projects')).length, 3)
  await tool('Templates').click()
  await click('Blank canvas')
  await save()
  const clean = (await project((await api('projects'))[0].id)).pages[0]
  assert.equal(clean.style, 12)
  assert.equal(clean.logo, 'none')
  assert.equal(clean.en.title, '')
  assert.deepEqual(errors, [])
  console.log(
    'Neutral start, independent default, brand persistence, template reuse and offline pack portability passed.',
  )
} finally {
  await browser.close()
}
