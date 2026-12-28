// Private SQLite queue. Browser touch and loss of connectivity are emulated.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, request } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/touch-approval'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true })
const peer = await request.newContext({ baseURL: url + '/api/' })
const errors = []
const writes = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (r) => {
  if (r.method() === 'POST' && r.url().endsWith('/approve')) writes.push(r.url())
})
page.setDefaultTimeout(14000)
const api = async (path) => (await peer.get(path)).json()
const rows = () => api('deliveries')
const inbox = page.getByRole('dialog', { name: 'Review inbox' })
const button = (name, root = inbox) => root.getByRole('button', { name, exact: true })
const tap = (name, root) => button(name, root).tap()
const checkbox = inbox.getByRole('checkbox')
const offline = async () => {
  await page.context().setOffline(true)
  await inbox.getByText(/Offline. Reconnect/).waitFor()
  assert.equal(await button('Approve delivery').count(), 0)
}
const inspect = async (name) => {
  await tap('Review saved output')
  await inbox.locator('.delivery-approval img').waitFor()
  await inbox.getByLabel('Your name').fill(name)
  await checkbox.tap()
  assert.equal(await button('Approve delivery').isDisabled(), false)
}
try {
  await page.goto(url + '/?start=post#canvas')
  await page.getByTitle('Duplicate page', { exact: true }).click()
  await saveLocal(page)
  const [summary] = await api('projects')
  const key = 'projects/' + summary.id
  const doc = await api(key)
  doc.pages[0].duration = 8
  doc.name = 'Workshop'
  assert.ok((await peer.put(key, { data: doc })).ok())
  const source = await api(key)
  const image = await page
    .locator('canvas')
    .first()
    .evaluate((c) => c.toDataURL('image/jpeg'))
  for (const channel of ['facebook', 'linkedin']) {
    const r = await peer.post('deliveries', {
      data: {
        id: channel,
        channel,
        project: doc.name,
        image,
        auto: false,
        caption: channel + ' copy',
        alt: 'Cover',
        review: {
          projectId: doc.id,
          pageId: doc.pages[0].id,
          revision: source.revision,
          audience: 'limited',
        },
      },
    })
    assert.ok(r.ok(), await r.text())
  }
  await page.goto(url + '/#planner')
  await page.reload()
  await page.setViewportSize({ width: 390, height: 844 })
  await tap('Review inbox', page)
  await inbox.getByText(/linkedin · #/).tap()
  await tap('Next page')
  await tap('FR')
  const rendered = inbox.locator('canvas[data-page="' + doc.pages[1].id + '"][data-language=fr]')
  await rendered.waitFor()
  await tap('Comment at 00:08')
  const editor = inbox.locator('textarea')
  await editor.waitFor()
  assert.ok(await editor.evaluate((el) => el === document.activeElement), 'comment field receives focus')
  await editor.fill('Laisser respirer cette image.')
  assert.ok(await button('Review saved output').isDisabled(), 'do not lose an unfinished comment to approval')
  // A mismatched acknowledgement after a committed write must not clear the draft.
  // Retrying the same note ID must recover the original without duplicating it.
  await page.route(
    '**/api/deliveries/linkedin/comments',
    async (route) => {
      const response = await route.fetch()
      const data = await response.json()
      data.notes[0].locale = 'en'
      await route.fulfill({ json: data })
    },
    { times: 1 },
  )
  await tap('Save comment')
  await inbox.getByRole('alert').waitFor()
  assert.equal(await editor.inputValue(), 'Laisser respirer cette image.')
  await tap('Save comment')
  await inbox.getByText('Laisser respirer cette image.').waitFor()
  const thread = await api('deliveries/linkedin/comments')
  assert.equal(thread.notes.length, 1)
  const [note] = thread.notes
  assert.equal(thread.revision, source.revision)
  assert.equal(note.fingerprint, (await rows()).find((r) => r.channel === 'linkedin').approval.fingerprint)
  assert.equal(note.pageId, doc.pages[1].id)
  assert.equal(note.atMs, 8000)
  assert.equal(note.offsetMs, 0)
  assert.equal(note.locale, 'fr')
  assert.deepEqual((await api('deliveries/facebook/comments')).notes, [])
  await tap('Previous page')
  await tap('EN')
  await inbox.locator('canvas[data-page="' + doc.pages[0].id + '"][data-language=en]').waitFor()
  await button('Page 2 · 00:08 · FR').press('Enter')
  await rendered.waitFor()
  assert.ok(await inbox.locator('.ri-stage').evaluate((el) => el === document.activeElement))
  await inspect('Afi')
  assert.equal(await inbox.locator('.delivery-approval img').getAttribute('src'), image)
  assert.equal(await inbox.getByText('linkedin copy', { exact: true }).count(), 1)
  await button('Comment at 00:08').press('Enter')
  assert.ok(await editor.evaluate((el) => el === document.activeElement))
  assert.equal(await checkbox.isChecked(), false)
  assert.ok(await button('Approve delivery').isDisabled())
  await button('Cancel').press('Enter')
  assert.ok(await button('Comment at 00:08').evaluate((el) => el === document.activeElement))
  await checkbox.tap()
  await offline()
  await page.context().setOffline(false)
  await inbox.getByText(/Review the saved output again/).waitFor()
  assert.equal(writes.length, 0)
  await tap('Review saved output')
  await inbox.locator('.delivery-approval img').waitFor()
  assert.ok(await button('Approve delivery').isDisabled())
  assert.equal(await checkbox.isChecked(), false)
  await checkbox.tap()
  await page.screenshot({ path: out + '/reconfirm.png' })
  await tap('Approve delivery')
  await inbox.getByText('Approved local revision ' + source.revision, { exact: false }).waitFor()
  const approved = (await rows()).find((r) => r.channel === 'linkedin')
  assert.equal(approved.status, 'manual')
  assert.equal(approved.approval.approver, 'Afi')
  assert.deepEqual(await api(key), source)
  assert.equal(writes.length, 1)
  // A second request is revised by a different client while disconnected.
  await tap('All requests')
  await inbox.getByText(/facebook · #/).tap()
  await page.setViewportSize({ width: 320, height: 640 })
  await inspect('Kofi')
  assert.ok(await inbox.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await offline()
  assert.ok((await peer.put(key, { data: { ...source, name: 'Updated by another client' } })).ok())
  // The agenda normally polls every eight seconds. Reconnection must
  // pick up invalidated approvals without waiting for the next poll.
  const reloaded = page.waitForResponse(r => r.url() === url + '/api/deliveries' &&
    r.request().method() === 'GET' && r.ok(), { timeout: 4500 })
  await page.context().setOffline(false)
  await reloaded
  await inbox.getByText('This request has changed.').waitFor()
  assert.equal(await button('Approve delivery').count(), 0)
  assert.equal(writes.length, 1)
  assert.equal((await rows()).find((r) => r.channel === 'facebook').status, 'held')
  assert.deepEqual((await api('deliveries/linkedin/comments')).notes, thread.notes)
  assert.deepEqual(errors, [])
  console.log(
    'Touch comment at 00:08 and named local approval retained the exact output. Reconnection required fresh confirmation. Offline edits blocked the stale approval. Project remained unchanged by review.',
  )
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-620))
  await page.screenshot({ path: out + '/failure.png' })
  throw e
} finally {
  await peer.dispose()
  await browser.close()
}
