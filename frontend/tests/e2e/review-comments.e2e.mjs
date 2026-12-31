// EW-056. A private loopback guest project and real SQLite revisions.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/review-comments'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(7000)
const title = (name) => page.getByTitle(name, { exact: true })
const dialog = page.locator('.pe-popup[open] .project-notes')
const byText = (name) => page.getByRole('button', { name, exact: true })
const notes = async () => {
  await title('Project notes').click()
  await dialog.waitFor()
}
const doc = async () => {
  const [record] = await (await page.request.get(url + '/api/projects')).json()
  return (await page.request.get(url + '/api/projects/' + record.id)).json()
}
const finish = async () => {
  await dialog.locator('[role=status]').filter({ hasText: 'Saved with this project.' }).waitFor()
}
async function add(text) {
  await dialog.locator('textarea').fill(text)
  await byText('Add comment').click()
  await finish()
}
async function toggle(text, command) {
  const item = dialog.locator('article').filter({ hasText: text })
  await item.getByRole('button', { name: command, exact: true }).tap()
  await finish()
  assert.equal(await item.getAttribute('data-state'), command === 'Resolve' ? 'resolved' : 'open')
}
const pageText = 'Could the last line be shorter?'
const timeText = 'Hold this frame an extra second.'
try {
  await page.goto(url + '/?start=post#canvas')
  await title('Duplicate page').click()
  await title('Duplicate page').click()
  await saveLocal(page)
  const original = await doc()
  assert.equal(original.pages.length, 3)
  await page.evaluate((id) => localStorage.setItem('studio:notes:' + id, 'Do not share'), original.id)
  await notes()
  await byText('Private note').tap()
  assert.equal(await dialog.locator('textarea').inputValue(), 'Do not share')
  await dialog.locator('textarea').fill('Private scratchpad')
  await byText('Save note').tap()
  await dialog.getByText('Saved on this device.').waitFor()
  await dialog.getByRole('button', { name: /^Comments/ }).tap()
  // Simulate a failed write. A retry must persist this exact comment once.
  const path = '**/api/projects/' + original.id
  await page.route(path, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 503, json: { error: 'Simulated save failure' } })
      : route.continue(),
  )
  await dialog.locator('textarea').fill(pageText)
  await byText('Add comment').click()
  await dialog.getByRole('alert').filter({ hasText: 'Simulated save failure' }).waitFor()
  assert.equal((await doc()).reviewComments, undefined)
  await page.unroute(path)
  await byText('Retry save').tap()
  await finish()
  assert.equal((await doc()).reviewComments.length, 1)
  const before = (await doc()).reviewComments[0]
  assert.equal(before.pageId, original.pages[2].id)
  assert.equal(before.projectId, original.id)
  assert.equal(before.pageNumber, 3)
  assert.equal(before.revision, original.revision)
  assert.equal(before.moment, undefined)
  await toggle(pageText, 'Resolve')
  await toggle(pageText, 'Reopen')
  await page.keyboard.press('Escape')
  await byText('Video editor').click()
  // Entering Video can migrate timing. Record the revision after that write.
  await saveLocal(page)
  const ruler = page.getByLabel('Timeline playhead')
  await ruler.press('Home')
  for (let i = 0; i < 8; i++) await ruler.press('PageUp')
  assert.equal(await ruler.getAttribute('aria-valuenow'), '240')
  await notes()
  const stamp = page.getByLabel('Timestamp')
  assert.equal(await stamp.inputValue(), '00:08')
  await stamp.fill('00:15')
  assert.equal(await stamp.getAttribute('aria-invalid'), 'true')
  await stamp.fill('00:08')
  const current = await doc()
  await add(timeText)
  const snapshot = (await doc()).reviewComments
  assert.equal(snapshot[0].revision, current.revision)
  assert.equal(snapshot[0].pageId, original.pages[1].id)
  assert.deepEqual(snapshot[0].moment, { atMs: 8000, offsetMs: 3000 })
  await toggle(timeText, 'Resolve')
  await toggle(timeText, 'Reopen')
  await page.screenshot({ path: out + '/timeline.png' })
  await page.keyboard.press('Escape')
  await byText('Back to canvas').click()
  const thumb = name => page.locator('.pe-pages,.pe-strip').getByTitle(name, { exact: true })
  await thumb('Page 3').dragTo(thumb('Page 1'))
  await saveLocal(page)
  const after = await doc()
  assert.deepEqual(
    after.pages.map((pg) => pg.id),
    [original.pages[2].id, original.pages[0].id, original.pages[1].id],
  )
  assert.deepEqual(after.reviewComments, snapshot)
  assert.doesNotMatch(JSON.stringify(after), /Do not share|Private scratchpad/)
  await page.reload()
  await notes()
  await dialog
    .locator('article')
    .filter({ hasText: pageText })
    .getByRole('button', { name: 'Page 1', exact: true })
    .click()
  assert.equal(await page.locator('.pe-tile[aria-pressed=true] small').innerText(), '1')
  await byText('Video editor').click()
  // Entering Video can migrate timing. Record the revision after that write.
  await saveLocal(page)
  await notes()
  await dialog
    .locator('article')
    .filter({ hasText: timeText })
    .getByRole('button', { name: 'Page 3 · 00:13' })
    .click()
  assert.equal(await ruler.getAttribute('aria-valuenow'), '390')
  await byText('Back to canvas').click()
  await page.locator('.pe-lang select').selectOption('fr')
  await page.setViewportSize({ width: 320, height: 640 })
  await title('Options du projet').tap()
  await byText('Notes du projet').tap()
  await dialog.waitFor()
  await dialog.getByRole('button', { name: 'Commenter' }).waitFor()
  for (const [width, height] of [
    [320, 640],
    [806, 360],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const fits = await dialog.evaluate((el) => {
      const box = el.closest('dialog')
      const bounds = box.getBoundingClientRect()
      return (
        el.scrollWidth <= el.clientWidth + 1 &&
        box.scrollWidth <= box.clientWidth + 1 &&
        bounds.left >= 0 &&
        bounds.right <= innerWidth + 1 &&
        bounds.bottom <= innerHeight + 1
      )
    })
    assert.equal(fits, true, 'dialog fits ' + width)
    await page.screenshot({ path: out + '/' + width + '.png' })
  }
  await page.setViewportSize({ width: 320, height: 640 })
  await dialog
    .locator('article')
    .filter({ hasText: pageText })
    .getByRole('button', { name: 'Résoudre' })
    .tap()
  await dialog.getByText('Enregistré dans ce projet.').waitFor()
  await dialog.locator('article').filter({ hasText: pageText }).getByRole('button', { name: 'Rouvrir' }).tap()
  await dialog.getByText('Enregistré dans ce projet.').waitFor()
  await byText('Note privée').tap()
  assert.equal(await dialog.locator('textarea').inputValue(), 'Private scratchpad')
  assert.deepEqual((await doc()).reviewComments, snapshot)
  assert.deepEqual(errors, [])
  console.log(
    'Failed write retried once. Page 3 and 00:08 notes retained original revisions, navigated to page 1 and 00:13 after reorder, resolved and reopened. Private scratchpad isolated. EN/FR and four viewport checks passed.',
  )
} catch (error) {
  console.error(errors, (await page.locator('body').innerText()).slice(-900))
  await page.screenshot({ path: out + '/failure.png' })
  throw error
} finally {
  await browser.close()
}
