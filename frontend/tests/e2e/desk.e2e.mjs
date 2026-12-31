import {designFolds} from '../helpers/design-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
import { seedDesign } from '../helpers/bundled-design.mjs'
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
    await click('My content')
    await click('Options for ' + name)
    await click('Open project')
    await board.waitFor()
    assert.equal(await $('.pe-title b').innerText(), name)
  }

  assert.deepEqual(await api(), [])
  const { id } = await seedDesign(page, url, 'field')
  await seedDesign(page, url, 'clay')
  const travel = await doc(id)
  assert.equal(travel.pages[0].fr.title, 'Sur le\nterrain')
  assert.equal(travel.pages[0].logo, 'none')
  assert.ok(!JSON.stringify(travel).includes('elcomware.com'))
  await $('.ws-open').filter({ hasText: 'A maker’s hands' }).click()
  await board.waitFor()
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
  await label('Upload images').setInputFiles('../assets/builtin/images/photographs/facade.jpg')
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
  await page.locator('.pe-inspect .ss-tabs').getByText('Photo', {exact:true}).click()
  await designFolds(page,'Framing')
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
    'Direct edits, image crop, failed-save retry and isolated reopen passed.',
  )
} catch (error) {
  await page.screenshot({ path: out + '/desk-failure.png' })
  console.error(page.url(), (await page.locator('body').innerText()).slice(-480))
  throw error
} finally {
  await browser.close()
}
