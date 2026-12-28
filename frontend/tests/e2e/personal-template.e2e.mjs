import {designFolds} from '../helpers/design-folds.mjs'
// EW-127. An isolated, initially empty loopback profile.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createProject, formats } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/personal-template'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const desktop = { width: 1440, height: 920 }
const page = await browser.newPage({ viewport: desktop, hasTouch: true })
const at = (s) => page.locator(s)
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const field = (name) => page.getByLabel(name, { exact: true })
const tool = (name) => page.getByTitle(name, { exact: true })
const api = async (id = '') =>
  (await page.request.get(url + '/api/projects' + (id ? '/' + id : ''))).json()
const scope = at('.pe-inspect .copy-scope')
const check = at('.sh-copy-lock input')
const board = at('.pe-board canvas').first()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(7000)

async function headline(before, after) {
  await tap('Edit on canvas')
  const editor = at('.direct-copy')
  await editor.waitFor()
  assert.equal(await editor.textContent(), before)
  if (after) await page.keyboard.insertText(after)
  await page.keyboard.press(after ? 'Control+Enter' : 'Escape')
  await editor.waitFor({ state: 'detached' })
}
async function selectSize(size) {
  await at('.platform-trigger').tap()
  await at('.platform-settings [data-size="' + size + '"]').tap()
  await at('.platform-settings footer button').tap()
  await at('.platform-settings').waitFor({ state: 'detached' })
}
async function showLayers() {
  if (!(await at('.pe-tree').isVisible())) await tool('Layers').click()
  await at('.pe-tree').waitFor()
}
async function templates(master) {
  await tap('My projects')
  await at('.ss-side').getByRole('button', { name: 'New content', exact: true }).click()
  await field('Template collection').selectOption({ label: 'My templates' })
  await at('.sh-open')
    .filter({ has: page.getByText(master.name, { exact: true }) })
    .tap()
  await check.waitFor()
  assert.equal(await check.isChecked(), false)
}
try {
  assert.deepEqual(await api(), [])
  await page.goto(url + '/#projects')
  const doc = createProject()
  doc.name = 'Workshops'
  const p = doc.pages[0]
  p.en.title = 'Open day'
  p.copyOverrides = { 'custom-800x600': { en: { title: { value: 'Flyer' } } } }
  p.en.label = 'Workshop'
  p.en.footer = 'Reserve now'
  await at('.ss-projects input[accept*=".json"]').setInputFiles({
    name: 'master.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(doc)),
  })
  await board.waitFor()
  await showLayers()
  await tool('Lock Workshop').click()
  await tool('Lock Reserve now').click()
  await tool('Select Workshop').click()
  await designFolds(page,'Content')
  assert.equal(await scope.isDisabled(), true)
  await tool('Select Open day').click()
  for (const size of Object.keys(formats)) {
    if (size !== 'portrait') await selectSize(size)
    await designFolds(page,'Content')
    assert.equal(await scope.getAttribute('data-local'), 'false')
    await scope.tap()
    await headline('Open day', 'Event · ' + size)
  }
  await saveLocal(page)
  const master = await api((await api())[0].id)
  const original = master.pages[0]
  assert.equal(original.en.title, 'Open day')
  assert.equal(original.layers.filter((l) => l.locked).length, 2)
  for (const size of Object.keys(formats))
    assert.equal(original.copyOverrides[size].en.title.value, 'Event · ' + size)
  await templates(master)
  await field('Choose size').selectOption('story')
  await at('.sh-details').getByRole('button', { name: 'Use template' }).tap()
  await board.waitFor()
  await headline('Event · story')
  await showLayers()
  await tool('Select Workshop').click()
  await designFolds(page,'Content')
  assert.equal(await scope.isDisabled(), true)
  await tool('Select Event · story').click()
  await designFolds(page,'Content')
  await scope.tap()
  await headline('Open day', 'For families')
  await saveLocal(page)
  const linked = await api((await api()).find((d) => d.id !== master.id).id)
  assert.equal(linked.pages[0].en.title, 'For families')
  assert.equal(linked.pages[0].copyOverrides.story, undefined)
  assert.equal(linked.pages[0].copyOverrides.portrait.en.title.value, 'Event · portrait')
  assert.equal(linked.pages[0].layers.filter((l) => l.locked).length, 2)
  await templates(master)
  await tap('Expand preview')
  await page.setViewportSize({ width: 320, height: 640 })
  const dialog = page.getByRole('dialog', { name: master.name })
  await field('Choose size').selectOption('custom-800x600')
  await dialog.locator('canvas[width="800"][height="600"]').waitFor()
  await dialog.locator('.sh-copy-lock').tap()
  assert.equal(await check.isChecked(), true)
  assert.ok(
    await dialog.evaluate(
      (d) => d.scrollWidth <= d.clientWidth + 1 && d.scrollHeight <= d.clientHeight + 1,
    ),
  )
  await page.screenshot({ path: out + '/unlock-320.png' })
  await dialog.getByRole('button', { name: 'Use template' }).tap()
  await board.waitFor()
  await page.setViewportSize(desktop)
  // The layout listener opens Layers on desktop. Wait for that transition
  // before interacting, or a late click on the toggle closes the panel.
  await at('.pe-tree').waitFor()
  await tool('Select Workshop').click()
  await headline('Workshop', 'New label')
  await saveLocal(page)
  const unlocked = await api((await api()).find((d) => d.id !== master.id && d.id !== linked.id).id)
  assert.equal(
    unlocked.pages[0].layers.some((l) => l.locked),
    false,
  )
  assert.equal(unlocked.format, 'custom-800x600')
  assert.equal(unlocked.pages[0].en.label, 'New label')
  assert.deepEqual(unlocked.pages[0].copyOverrides, original.copyOverrides)
  await page.reload()
  await board.waitFor()
  assert.deepEqual(await api(master.id), master)
  assert.deepEqual(await api(linked.id), linked)
  assert.deepEqual(errors, [])
  console.log(
    'Two layer locks, seven distinct headline variants, linked reset and 320px unlocked copy passed. Both earlier projects remained unchanged.',
  )
} catch (e) {
  await page.screenshot({ path: out + '/template-error.png' })
  console.error((await page.locator('body').innerText()).slice(-650))
  throw e
} finally {
  await browser.close()
}
