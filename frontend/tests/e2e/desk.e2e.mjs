import {designFolds} from '../helpers/design-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
// Run against a disposable local profile via packaging/checks/acceptance.sh.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
try {
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const $ = (sel) => page.locator(sel)
  const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click()
  const tool = (name) => page.getByTitle(name, { exact: true })
  const label = (name) => page.getByLabel(name, { exact: true })
  const api = async (path = '') => (await page.request.get(url + '/api/projects' + path)).json()
  const doc = (id) => api('/' + id)
  const board = $('.pe-board canvas[width="1080"]')
  const save = async () => {
    await board.waitFor()
    await saveLocal(page)
  }
  const reopen = async (name) => {
    // The sample gallery also has a Field Notes example.
    await click('My content')
    await click('Options for ' + name)
    await click('Open project')
    await board.waitFor()
    assert.equal(await $('.pe-title b').innerText(), name)
  }

  assert.deepEqual(await api(), [])
  await page.goto(url + '/#templates')
  await $('.sh-sheet canvas[data-rendered$=":en"]').waitFor()
  const cards = $('.sh-tile .sh-open b')
  const names = await cards.allTextContents()
  await click('Next results')
  names.push(...await cards.allTextContents())
  await click('Next results')
  names.push(...await cards.allTextContents())
  assert.deepEqual(names, [
    'Coastal Forms', 'Signal & form', 'After Hours', 'In Bloom', 'The garden',
    'Object Study', 'Frequency', 'Run Local', 'Slow Weekends', 'Structure', 'Field Notes',
    'Botanical care', 'A maker’s hands', 'At the table', 'New voices', 'Resort film',
    'Annual review', 'Reading room', 'Volume 01', 'Field journal', 'Still point', 'Open house',
  ])
  assert.ok(await page.getByRole('button', { name: 'Next results' }).isDisabled())
  await click('Previous results')
  await click('Previous results')
  await $('.sh-sheet canvas[data-rendered$=":en"]').waitFor()
  await page.screenshot({ path: out + '/desk.png' })
  assert.deepEqual(await api(), [], 'Browsing the gallery must not create a project')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: out + '/mobile.png' })
  assert.equal(await page.getByRole('button',{name:'Filters',exact:true}).count(),0)
  await label('Industry or subject').selectOption('Travel')
  assert.equal(await page.getByRole('dialog').count(),0)
  assert.deepEqual(await cards.allTextContents(), ['Slow Weekends', 'Field Notes'])
  await label('Search templates').fill('field')
  assert.deepEqual(await cards.allTextContents(), ['Field Notes'])
  await label('Template language').selectOption('fr')
  await $('.sh-sheet canvas[data-rendered$=":fr"]').waitFor()
  await click('Expand preview')
  const preview = await $('.sh-expanded canvas[width="1080"][data-rendered$=":fr"]').evaluate((c) =>
    c.toDataURL(),
  )
  await click('Use template', page.getByRole('dialog', { name: 'Field Notes' }))
  await save()
  await page.waitForFunction(
    (pixels) => document.querySelector('.pe-board canvas')?.toDataURL() === pixels,
    preview,
  )
  await page.screenshot({ path: out + '/mobile-editor.png' })
  const [{ id }] = await api()
  const travel = await doc(id)
  assert.equal(travel.locale, 'fr')
  assert.equal(travel.pages[0].fr.title, 'Sur le\nterrain')
  assert.equal(travel.pages[0].logo, 'none')
  assert.ok(!JSON.stringify(travel).includes('elcomware.com'))

  await page.setViewportSize({ width: 1440, height: 900 })
  await click('My projects')
  await click('Nouveau contenu', $('.ss-side'))
  await label('Rechercher un modèle').fill('clay')
  await $('.sh-open').filter({ hasText: 'A maker’s hands' }).click()
  await label('Template language').selectOption('en')
  await click('Use template')
  await board.waitFor()
  await click('Save project')
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const designs = await api()
  assert.equal(designs.length, 2)
  const other = designs.find((p) => p.id !== id).id
  const before = await doc(other)
  const image = (p) => p.pages[0].layers.find((l) => l.kind === 'image')
  assert.equal(before.locale, 'en')
  await page.screenshot({ path: out + '/editor.png' })
  await $('[data-layer="title"]').dblclick()
  await $('.direct-copy').waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('Shaped by hand')
  await page.screenshot({ path: out + '/inline.png' })
  await tool('Finish editing').click()

  await tool('Select Cover photo').click()
  await tool('Unlock').click()
  await page.locator('.pe-inspect .ss-tabs').getByText('Content', {exact:true}).click()
  await designFolds(page,'Content')
  await tool('Replace image').click()
  await label('Upload images').setInputFiles('src/features/media/photographs/facade.jpg')
  await $('.ml-full img[alt="facade"]').waitFor()
  await click('Choose image')
  await page.locator('.pe-inspect .ss-tabs').getByText('Photo', {exact:true}).click()
  await designFolds(page,'Framing')
  for (const [name, value] of [
    ['Vertical', '30'],
    ['Zoom', '101'],
  ]) {
    await label(name).fill(value)
    await label(name).blur()
  }
  await save()
  const edited = await doc(other)
  assert.equal(edited.pages[0].en.title, 'Shaped by hand')
  assert.equal(edited.pages[0].fr.title, before.pages[0].fr.title)
  assert.ok(image(edited).photo.startsWith('data:image/jpeg;'))
  assert.ok(image(edited).photo !== image(before).photo)
  assert.equal(image(edited).cropY, 0.3)
  assert.equal(image(edited).zoom, 1.01)
  await page.reload()
  await board.waitFor()
  await tool('Select Cover photo').click()
  assert.equal(await label('Vertical').inputValue(), '30')
  assert.equal(await label('Zoom').inputValue(), '101')
  await page.screenshot({ path: out + '/changed.png' })

  // Refuse writes only for this design. Leaving must fail without losing the edit.
  const endpoint = url + '/api/projects/' + other
  await page.route(endpoint, (r) =>
    r.request().method() === 'PUT'
      ? r.fulfill({ status: 503, json: { error: 'Test write refused' } })
      : r.continue(),
  )
  await tool('Project options').click()
  await label('Project name').fill('My unsaved project')
  await click('Rename')
  await click('My projects')
  await page.getByText('Test write refused', { exact: true }).waitFor()
  assert.equal(await $('.pe-title b').innerText(), 'My unsaved project')
  assert.deepEqual(await doc(other), edited)
  await page.unroute(endpoint)
  await click('My projects')
  await reopen('Field Notes')
  assert.deepEqual(await doc(id), travel)
  await click('My projects')
  await reopen('My unsaved project')
  assert.deepEqual((await doc(other)).pages, edited.pages)
  assert.equal((await api()).length, 2)
  assert.deepEqual(errors, [])
  console.log(
    '22 templates, French mobile preview parity, direct edits, image crop, failed-save retry and isolated reopen passed.',
  )
} catch (error) {
  await page.screenshot({ path: out + '/desk-failure.png' })
  console.error(page.url(), (await page.locator('body').innerText()).slice(-480))
  throw error
} finally {
  await browser.close()
}
