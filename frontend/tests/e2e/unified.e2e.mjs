import { openMediaSource } from '../helpers/media-sources.mjs'
// Run through packaging/checks/acceptance.sh with an isolated profile.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/unified'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
// Opening a picker should list its available providers without sending any search terms.
await page.route('**/api/media/search**', (route) => {
  errors.push('An image search ran without explicit submission')
  return route.abort()
})
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const dialog = (name) => page.getByRole('dialog', { name, exact: true })
const rail = page.getByRole('navigation', { name: 'Editor tools' })
const editor = page.locator('.pe-root')
const canvas = page.locator('.pe-board canvas')
const projectTitle = page.locator('.pe-title')
async function route(expected) {
  await page.waitForURL(base + '/#' + expected)
  assert.equal(await page.locator('.return-pro').count(), 0)
}
async function stillEditing(view) {
  await route(view)
  await editor.waitFor()
  assert.equal(await editor.count(), 1)
  assert.equal(await projectTitle.innerText(), 'Coastal Forms')
  if (view === 'motion') await page.locator('.pm-root').waitFor()
  else await canvas.waitFor()
}
async function sheet(name, view = 'canvas') {
  if(view==='canvas'&&['Backgrounds','Photo backgrounds','Background packs'].includes(name)){
    const browser=page.locator('.pe-layers .canvas-browser')
    await browser.waitFor()
    await stillEditing(view)
    assert.ok(await page.locator('.pe-inspect').isVisible())
    return browser
  }
  const el = dialog(name)
  await el.waitFor()
  assert.equal(await page.locator('dialog.tool-sheet[open]').count(), 1)
  await stillEditing(view)
  return el
}
async function dismiss(el) {
  await page.keyboard.press('Escape')
  await el.waitFor({ state: 'detached' })
}
async function free(scope) {
  const entry = button('Find free images', scope)
  // Confirm that the action is visible without scrolling the toolbar to find it.
  const visible = await entry.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  })
  assert.ok(visible, 'Free images must be visible directly')
  await entry.click()
  const panel = dialog('Find free images')
  await panel.getByLabel('Search images', { exact: true }).fill('Lomé harbour')
  await button('Close', panel).click()
  await panel.waitFor({ state: 'detached' })
}
try {
  const design = await seedDesign(page, base, 'coast')
  await page.goto(base + '/#home')
  const home = page.locator('.sh-home')
  await home.waitFor()
  await button('My projects', page.locator('.ss-side')).click()
  assert.equal(await button('Find free images',page.locator('.ws-project')).count(),0)
  await button('Media library',page.locator('.ss-side')).click()
  await button('Find media').click()
  await page.getByLabel('Search images',{exact:true}).waitFor()
  await openMediaSource(page,'On device')
  await button('My projects', page.locator('.ss-side')).click()
  await page.locator('.ws-open').filter({ hasText: design.name }).click()
  await stillEditing('canvas')
  await button('Media',rail).click()
  await free(page.locator('.sv-gallery'))
  const group = page.locator('.pe-group').filter({ hasText: 'Masthead' })
  const logo = group.getByTitle('Select ORA logo')
  await logo.waitFor()
  await group.locator('summary').click()
  assert.equal(await logo.isVisible(), false)
  await group.locator('summary').click()
  await logo.waitFor()
  await button('Media',rail).click()
  await button('Media library',page.locator('.sv-gallery')).click()
  await dismiss(dialog('Choose an image'))
  await button('Templates', rail).click()
  await dismiss(await sheet('Page templates'))
  await button('Brand', rail).click()
  const brand = await sheet('Brand settings')
  await button('Close tools', brand).click()
  await brand.waitFor({ state: 'detached' })
  await button('Backgrounds',rail).click()
  const bg = await sheet('Backgrounds')
  await button('Photo backgrounds', bg).click()
  const photo = await sheet('Photo backgrounds')
  await free(photo)
  await button('Colour & patterns', photo).click()
  await button('My background packs', await sheet('Backgrounds')).click()
  await dismiss(await sheet('Background packs'))
  assert.equal(await button('More',rail).count(),0)
  await page.locator('.platform-trigger').click()
  await dismiss(await sheet('Platform and size'))

  await button('Project options').click()
  await button('Edit caption', dialog('Project options')).click()
  const caption = await sheet('Caption & alt text')
  const copy = 'Coast collection in Lomé'
  await caption.getByLabel('Post caption', { exact: true }).fill(copy)
  await button('Close tools', caption).click()
  await button('Save project').click()
  await page.waitForFunction(async (text) => {
    const list = await (await fetch('/api/projects')).json()
    const p = list.find((row) => row.name === 'Coastal Forms')
    if (!p) return false
    const doc = await (await fetch('/api/projects/' + p.id)).json()
    return doc.pages.length === 5 && doc.pages[0].en.caption === text
  }, copy)
  console.log('Canvas drawers, image access and stored caption passed.')

  await button('Video editor').click()
  await stillEditing('motion')
  await button('Stock', editor).click()
  await dismiss(dialog('Find free images'))
  await button('Saved', editor).click()
  const saved = dialog('Choose an image')
  assert.equal(await button('Saved', saved).getAttribute('aria-current'), 'page')
  await dismiss(saved)
  await free(rail)
  await button('Brand', rail).click()
  await dismiss(await sheet('Brand settings', 'motion'))
  await page.setViewportSize({ width: 390, height: 844 })
  await free(rail)
  await button('Back to canvas').click()
  await stillEditing('canvas')
  // Phones keep the image search inside Media.
  await button('Media', rail).click()
  await free(page.locator('.sv-gallery'))
  await page.setViewportSize({ width: 1440, height: 900 })
  await button('My projects', editor).click()
  await route('projects')
  await page.locator('.ss-projects').waitFor()
  await button('Home').click()
  await route('home')
  await home.waitFor()
  assert.deepEqual(errors, [])
  console.log('Motion, mobile shortcuts, Projects and Home passed.')

  // A cold legacy bookmark and an in-app hash change must land in the single editor.
  await page.goto('about:blank')
  await page.goto(base + '/#advanced')
  await route('canvas')
  await canvas.waitFor()
  await button('Return to workspace').click()
  await home.waitFor()
  await page.evaluate(() => (location.hash = 'advanced'))
  await route('canvas')
  await canvas.waitFor()
  assert.deepEqual(errors, [])
  console.log('Legacy editor links resolve to Canvas.')
} catch (error) {
  await page.screenshot({ path: out + '/unified-failure.png' })
  console.error(page.url(), errors, (await page.locator('body').innerText()).slice(-450))
  throw error
} finally {
  await browser.close()
}
