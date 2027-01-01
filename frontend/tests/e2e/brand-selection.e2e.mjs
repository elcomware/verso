import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
// Use an empty application profile. No external assets, accounts or publishing.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, hasTouch: true })
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.setDefaultTimeout(13000)
const button = (name) => page.getByRole('button', { name, exact: true })
const tap = (name) => button(name).tap()
const api = async (suffix = '') => (await page.request.get(base + '/api/projects' + suffix)).json()
const board = page.locator('.pe-board')
const picker = page.getByRole('dialog', { name: 'Choose pages' })
const tile = (name) => picker.getByRole('button', { name, exact: true })
const goto = async (view) => page.evaluate((view) => { location.hash = view }, view)
const checkWidth = async (locator, msg) => {
  const { width, scroll } = await locator.evaluate((el) => ({ width: el.clientWidth, scroll: el.scrollWidth }))
  assert.ok(scroll <= width + 1, msg + ' ' + scroll + ' / ' + width)
}
try {
  assert.deepEqual(await api(), [])
  await page.goto(base + '/?start=post#canvas')
  await board.waitFor()
  for (let i = 1; i < 4; i++) await tap('Duplicate page')
  await saveLocal(page, false)
  const originalId = (await api())[0].id
  const original = await api('/' + originalId)
  assert.equal(original.pages.length, 4)
  assert.equal(original.pages[0].brand.name, 'Personal')
  await goto('brand')
  await button('Edit kit name').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out + '/06-brand-kit.png' })
  await tap('Edit kit name')
  await page.getByLabel('Kit name', { exact: true }).fill('Atelier')
  await tap('Update identity')
  await tap('Edit Vermilion')
  await page.getByLabel('Hex colour').fill('#125364')
  await tap('Update colour')
  await tap('Edit Display title')
  await chooseFont(page.getByLabel('Typeface'),'Montserrat')
  await tap('Update style')
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 80
    const g = canvas.getContext('2d')
    g.fillStyle = '#125364'
    g.fillRect(0, 0, 160, 80)
    return canvas.toDataURL().split(',')[1]
  })
  await tap('Edit Primary logo')
  await page.getByLabel('Upload logo').setInputFiles({
    name: 'Atelier.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  })
  await page.locator('.bv-logos img').first().waitFor()
  for (const [width, height] of [[1920, 1080], [1366, 768], [1024, 768], [768, 1024], [806, 360], [360, 806], [320, 650]]) {
    await page.setViewportSize({ width, height })
    await checkWidth(page.locator('.ss-brand'), 'Brand page ' + width)
    await checkWidth(page.locator('.bv-heading'), 'Actions ' + width)
    await tap('Apply to design')
    await tap('Choose pages in Current · ' + original.name)
    await picker.waitFor()
    await checkWidth(picker, 'Page picker ' + width)
    assert.ok(await tile('Select pages').isDisabled())
    await tile('Select all').tap()
    assert.equal(await picker.locator('button[aria-pressed="true"]').count(), 4)
    await tile('Clear selection').tap()
    assert.equal(await picker.locator('button[aria-pressed="true"]').count(), 0)
    if (width !== 320) {
      await tile('Back').tap()
      await tap('Close')
    }
  }
  await tile('Page 2').tap()
  await tile('Page 4').tap()
  await page.screenshot({ path: out + '/phone-selection.png' })
  await tile('Apply to 2 pages').tap()
  await board.waitFor()
  await saveLocal(page, false)
  const copied = (await api()).find((summary) => summary.id !== originalId)
  assert.ok(copied)
  const copy = await api('/' + copied.id)
  assert.equal(copy.pages.length, original.pages.length)
  for (const i of [0, 2]) assert.deepEqual(copy.pages[i], original.pages[i])
  for (const i of [1, 3]) {
    const item = copy.pages[i]
    assert.equal(item.ownTheme, true)
    assert.equal(item.brand.name, 'Atelier')
    assert.equal(item.brand.accent, '#125364')
    assert.equal(item.brand.heading, 'Montserrat')
    assert.equal(item.logo, 'full')
    assert.ok(item.brand.logo.startsWith('data:image/png'))
    assert.ok(item.layers.some((l) => l.kind === 'brand'))
    assert.equal(item.layers.find((l) => l.field === 'title').face, 'Montserrat')
  }
  assert.deepEqual(await api('/' + originalId), original)
  await page.reload()
  await board.waitFor()
  await goto('brand')
  await tap('Apply to design')
  await tap('Choose pages in Current · ' + copied.name)
  assert.ok(await tile('Page 2 · protected').isDisabled())
  await tile('Select all').tap()
  assert.equal(await picker.locator('button[aria-pressed="true"]').count(), 2)
  await picker.getByLabel('Keep pages with custom themes').uncheck()
  await tile('Page 2').tap()
  assert.equal(await picker.locator('button[aria-pressed="true"]').count(), 3)
  await picker.getByLabel('Keep pages with custom themes').check()
  await tile('Apply to 2 pages').tap()
  await board.waitFor()
  await saveLocal(page, false)
  const third = (await api()).find((p) => ![copied.id, originalId].includes(p.id))
  const preserved = await api('/' + third.id)
  for (const i of [1, 3]) assert.deepEqual(preserved.pages[i], copy.pages[i])
  assert.deepEqual(await api('/' + copied.id), copy)
  assert.equal((await (await page.request.get(base + '/api/kits')).json()).brand, null)
  // The longer French actions must stay reachable at intermediate phone widths too.
  await page.evaluate(() => localStorage.setItem('social-studio.account-language', 'fr'))
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(base + '/#brand')
  await page.reload()
  await button('Ajouter un style').waitFor()
  await page.evaluate(() => document.fonts.ready)
  for (const width of [1366, 768, 560, 448, 320]) {
    await page.setViewportSize({ width, height: 680 })
    await checkWidth(page.locator('.ss-brand'), 'Kits de marque ' + width)
    await checkWidth(page.locator('.bv-heading'), 'Actions FR ' + width)
  }
  await tap('Ajouter un style')
  const style = page.getByRole('dialog', { name: 'Style typographique' })
  await style.getByLabel('Nom du style', {exact: true}).fill('Affiche')
  await chooseFont(style.getByLabel('Police', {exact: true}),'Montserrat')
  await checkWidth(style, 'Style typographique 320')
  await style.getByRole('button', { name: 'Fermer', exact: true }).tap()
  await style.waitFor({ state: 'hidden' })
  assert.deepEqual(await api('/' + third.id), preserved)
  assert.deepEqual(errors, [])
  console.log('Selective kit, custom page protection, original and neutral defaults plus EN/FR touch layouts passed.')
} catch (e) {
  await page.screenshot({ path: out + '/failure.png' })
  throw e
} finally {
  await browser.close()
}
