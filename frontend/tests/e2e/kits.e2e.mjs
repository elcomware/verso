import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
import {brandCatalog} from '../helpers/native.mjs'
import {backgroundCatalog} from '../helpers/native.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
// This test writes only to a disposable local Studio database.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1430, height: 920 }, acceptDownloads: true })
try {
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(14000)
  const $ = (css) => page.locator(css)
  const tool = (title) => page.getByTitle(title, { exact: true })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const api = async (path) => (await page.request.get(url + '/api/' + path)).json()
  const board = $('.pe-board canvas[width="1080"]')
  const status = page.getByRole('status')
  async function save() {
    await board.waitFor()
    await saveLocal(page, false)
  }
  async function openPacks() {
    await click('Backgrounds')
    await click('My background packs')
    const panel = page.getByRole('region', { name: 'Backgrounds', exact: true })
    await panel.getByRole('button', { name: 'Packs', exact: true, pressed: true }).waitFor()
    await panel.getByLabel('Collection name').waitFor()
  }
  assert.deepEqual(await api('projects'), [])
  await page.goto(url + '/?start=post#canvas')
  await save()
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
  const art = () => board.evaluate((c) => c.toDataURL())
  const beforeTheme = await art()
  await tool('Brand').click()
  await page.getByLabel('Brand name', { exact: true }).fill('Atelier')
  await page.getByLabel('ink hex').fill('#342140')
  await page.getByLabel('accent hex').fill('#ff9766')
  await chooseFont(page.getByLabel('Body font'),'Montserrat')
  await chooseFont(page.getByLabel('Heading font'),'LiberationSerif')
  await page.getByLabel('Upload brand logo').setInputFiles(image)
  await $('.brand-proof img').waitFor()
  await click('Light preview')
  await click('Dark preview')
  const kitDownload = page.waitForEvent('download')
  await click('Export kit')
  const kitData = await readFile(await (await kitDownload).path())
  assert.equal(brandCatalog(kitData).brand.heading, 'LiberationSerif')
  await click('Neutral')
  await page
    .getByLabel('Import brand kit')
    .setInputFiles({ name: 'brand.versopack', mimeType: 'application/vnd.verso.pack+zip', buffer: kitData })
  await status.filter({ hasText: /Preview loaded/ }).waitFor()
  assert.equal(await page.getByLabel('Brand name', { exact: true }).inputValue(), 'Atelier')
  assert.equal((await api('kits')).brand, null)
  await click('Save as default')
  await status.filter({ hasText: /Your default is saved/ }).waitFor()
  assert.equal((await api('kits')).brand.name, 'Atelier')
  assert.deepEqual(await project(original), blank)
  assert.ok((await art()) === beforeTheme, 'Saving a default changed the open design')
  await click('Apply theme')
  await save()
  const custom = (await project(original)).pages[0]
  assert.equal(custom.brand.ink, '#342140')
  assert.equal(custom.logo, 'full')
  assert.equal(custom.brand.heading, 'LiberationSerif')
  assert.equal(custom.brand.font, 'Montserrat')
  assert.equal(custom.en.footer, 'Atelier')
  assert.equal(custom.fr.footer, 'Atelier')
  await page.waitForFunction(
    (before) => document.querySelector('.pe-board canvas').toDataURL() !== before,
    beforeTheme,
  )
  await page.screenshot({ path: out + '/brand.png' })
  await tool('Templates').click()
  await page.getByLabel('Template category').selectOption('carousel')
  await page.getByRole('button',{name:/Violet Grid · Page 1 ·/}).click()
  await save()
  const applied = (await project(original)).pages[0]
  for (const key of ['name','ink','paper','accent']) assert.equal(applied.brand[key],custom.brand[key])
  assert.equal(applied.layers.find(l=>l.id==='button').ink,custom.brand.accent)
  // The template only takes colours. Its font and images remain its own.
  assert.equal(applied.logo,'none')
  assert.equal(applied.brand.logo,'')
  assert.equal(applied.layers.find(l=>l.id==='title').face,'Montserrat')
  await tool('Project options').click()
  await page.getByLabel('Project name').fill('Atelier master')
  await click('Rename')
  await save()
  const master = await project(original)
  await page.reload()
  await board.waitFor()
  await click('My projects')
  await $('.ss-side').getByRole('button', { name: 'New content', exact: true }).click()
  await click('Blank post')
  await page.locator('.sv-modes [data-stage=design]').click()
  await save()
  const current = (await api('projects')).find((d) => d.id !== original)
  assert.ok(current)
  assert.deepEqual((await project(current.id)).pages[0].brand, custom.brand)
  await openPacks()
  await page.getByLabel('Collection name').fill('Archive')
  await page
    .getByLabel('Add images to new pack')
    .setInputFiles([image, { ...image, name: 'Sample.png' }])
  await tool('Use Sample').click()
  await save()
  const chosen = (await project(current.id)).pages[0].background
  assert.equal(chosen.name, 'Sample')
  await openPacks()
  page.once('dialog', (dialog) => dialog.accept())
  const savePack = page.waitForEvent('download')
  await tool('Export Archive').click()
  const pack = await readFile(await (await savePack).path())
  assert.equal(backgroundCatalog(pack).backgrounds.length, 2)
  page.once('dialog', (dialog) => dialog.accept())
  await tool('Remove Archive').click()
  await tool('Use Sample').waitFor({ state: 'detached' })
  assert.equal((await api('kits')).packs.length, 0)
  await page.reload()
  await board.waitFor()
  assert.deepEqual((await project(current.id)).pages[0].background, chosen)
  await openPacks()
  await page
    .getByLabel('Import background pack')
    .setInputFiles({ name: 'pack.versopack', mimeType: 'application/vnd.verso.pack+zip', buffer: pack })
  await click('Install pack')
  await tool('Use Sample').waitFor()
  await click('Close tools')
  await click('My projects')
  await click('Options for Atelier master')
  await click('Save as template')
  await page.getByText('My templates',{exact:true}).first().click()
  await $('.ws-open[title="Preview template"]').filter({ hasText: 'Atelier master' }).click()
  await click('Open a copy')
  await save()
  const projects = await api('projects')
  assert.equal(projects.length, 3)
  const copy = projects.find((d) => ![original, current.id].includes(d.id))
  assert.deepEqual((await project(copy.id)).pages, master.pages)
  await tool('Templates').click()
  await click('Blank canvas')
  await save()
  const clean = (await project(copy.id)).pages[0]
  assert.equal(clean.style, 12)
  assert.equal(clean.logo, 'none')
  assert.equal(clean.en.title, '')
  assert.deepEqual(clean.brand, custom.brand)
  await tool('Brand').click()
  await click('Close tools')
  for (const [view, action] of [
    ['templates', 'Blank post'],
    ['create', 'Blank post'],
  ]) {
    const previous = new Set((await api('projects')).map((x) => x.id))
    await page.evaluate((v) => {
      location.hash = v
    }, view)
    await click(action)
    await page.locator('.sv-modes [data-stage=design]').click()
    await save()
    const created = (await api('projects')).find((x) => !previous.has(x.id))
    assert.ok(created, view + ' creates a new project')
    assert.deepEqual((await project(created.id)).pages[0].brand, custom.brand)
  }
  await tool('Brand').click()
  await tool('Clear default').click()
  await status.filter({ hasText: /New projects will use neutral styling/ }).waitFor()
  assert.equal((await api('kits')).brand, null)
  await click('Close tools')
  await click('My projects')
  await click('Options for Atelier master')
  await click('Open project')
  await board.waitFor()
  assert.deepEqual(await project(original), master)
  assert.deepEqual((await project(current.id)).pages[0].background, chosen)
  assert.deepEqual((await project(copy.id)).pages[0], clean)
  assert.deepEqual(errors, [])
  console.log(
    'Neutral start, independent default, brand persistence, template reuse and offline pack portability passed.',
  )
} catch (error) {
  await page.screenshot({ path: out + '/kits-failure.png' })
  console.error(page.url(), (await page.locator('body').innerText()).slice(-480))
  throw error
} finally {
  await browser.close()
}
