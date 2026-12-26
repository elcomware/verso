import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const $ = (sel) => page.locator(sel)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const api = async (path) => (await page.request.get(url + '/api/projects' + path)).json()
  assert.deepEqual(await api(''), [])
  await page.goto(url)
  await $('.proof-art canvas[width="1080"]').waitFor()
  await page.waitForFunction(
    () => document.querySelectorAll('.desk-grid canvas[width="281"]').length === 14,
  )
  await page.screenshot({ path: out + '/desk.png' })
  assert.deepEqual(await api(''), [], 'Opening the gallery must not create an unused project')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: out + '/mobile.png' })
  await button('Travel').click()
  assert.equal(await $('.desk-item').count(), 2)
  await button('Forest trail').click()
  await page.getByLabel('Template language').selectOption('fr')
  await page.getByLabel('Find a template').fill('aube')
  assert.equal(await $('.desk-item').count(), 1)
  await page.waitForFunction(() => document.querySelector('.proof-art canvas')?.height === 1350)
  const preview = await $('.proof-art canvas').evaluate((c) => c.toDataURL())
  await button('Use template').click()
  await $('canvas[aria-label][width="1080"]').waitFor()
  await page.waitForFunction(() => document.querySelector('.state')?.title.startsWith('Saved locally'))
  await page.screenshot({ path: out + '/mobile-editor.png' })
  await page.waitForFunction(
    (pixels) => document.querySelector('canvas[aria-label][width="1080"]')?.toDataURL() === pixels,
    preview,
  )
  const id = (await api(''))[0].id
  const project = await api('/' + id)
  assert.equal(project.locale, 'fr')
  assert.equal(project.pages[0].fr.title, 'À l’aube')
  assert.equal(project.pages[0].logo, 'none')
  assert.ok(!JSON.stringify(project).includes('elcomware.com'))
  await page.setViewportSize({ width: 1440, height: 900 })
  await button('Open projects').click()
  await button('Clay workshop').click()
  await page.getByLabel('Template language').selectOption('en')
  await button('Use template').click()
  await $('canvas[aria-label][width="1080"]').waitFor()
  await page.getByTitle('Saved locally · Ctrl+S').waitFor()
  assert.equal((await api('')).length, 2)
  await page.screenshot({ path: out + '/editor.png' })
  await $('[data-layer="print-title"]').dblclick()
  await $('.direct-copy').waitFor()
  await page.screenshot({ path: out + '/inline.png' })
  await page.getByTitle('Deselect').click()
  await $('[data-layer=photograph]').click()
  await page.getByLabel('Replace image').setInputFiles('src/photographs/facade.jpg')
  await page.waitForFunction(() => document.querySelector('.state')?.title.startsWith('Unsaved'))
  await page.getByTitle('Saved locally · Ctrl+S').waitFor()
  await page.getByLabel('Vertical %').fill('30')
  await page.getByLabel('Vertical %').blur()
  await page.getByLabel('Image zoom').press('ArrowRight')
  await page.keyboard.press('Control+s')
  await page.getByTitle('Saved locally · Ctrl+S').waitFor()
  const doc = await api('/' + (await api(''))[0].id)
  assert.ok(doc.pages[0].layers.find((l) => l.kind === 'image').photo.startsWith('data:image/jpeg;'))
  const layer = doc.pages[0].layers.find((l) => l.kind === 'image')
  assert.equal(layer.cropY, 0.3)
  assert.equal(layer.zoom, 1.01)
  await page.reload()
  await $('[data-layer=photograph]').waitFor()
  await page.screenshot({ path: out + '/changed.png' })
  // A failed write must leave the project on screen.
  await page.route('**/api/projects/*', (r) =>
    r.request().method() === 'PUT'
      ? r.fulfill({ status: 503, json: { error: 'Test write refused' } })
      : r.continue(),
  )
  await page.getByLabel('Project name').fill('My unsaved project')
  await button('Open projects').click()
  await page.getByText('Test write refused', { exact: true }).waitFor()
  assert.equal(await page.getByLabel('Project name').inputValue(), 'My unsaved project')
  await page.unroute('**/api/projects/*')
  await button('Open projects').click()
  await $('.project-desk').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Desk, 14 templates, mobile filters, bilingual creation, direct editing, image replacement and reopen passed.',
  )
} finally {
  await browser.close()
}
