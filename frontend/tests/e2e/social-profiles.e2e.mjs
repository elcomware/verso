// Isolated loopback host. No provider keys, login or external requests.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/social-profiles'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const desktop = { width: 1366, height: 850 }
const page = await browser.newPage({ viewport: desktop, hasTouch: true, timezoneId: 'Africa/Lome' })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(7500)
const get = async (path) => (await page.request.get(url + '/api/' + path)).json()
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const click = async (name, root) => button(name, root).click()
const planner = page.locator('dialog.ew-planner')
const accounts = page.locator('dialog.social-accounts')
const screenshot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const fits = async (el) => assert.ok(await el.evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
try {
  await page.goto(url + '/?start=post#canvas')
  // The navigation event precedes React's canvas mount on a cold start.
  // Send Ctrl+S only once the initial artwork is visible to the operator.
  await page.locator('.pe-board canvas[width="1080"]').first().waitFor()
  await saveLocal(page)
  assert.ok((await get('channels')).every((c) => !c.connected))
  await page.getByTitle('Project options').click()
  await click('Schedule post')
  await click('Connected accounts', planner)
  const tiles = accounts.locator('.sc-network .provider-mark')
  await tiles.first().waitFor()
  assert.equal(await tiles.count(), (await get('channels')).length)
  assert.ok(await tiles.evaluateAll((els) => els.every(el =>
    !el.textContent.trim() && el.querySelector('svg,img') && el.offsetWidth >= 19
  )), 'Every service has a visible graphic, never initials')
  for (const id of ['instagram', 'facebook', 'threads', 'mastodon']) {
    const mark = accounts.locator('.sc-network [data-network="' + id + '"] img')
    assert.ok(await mark.evaluate(async el => {
      await el.decode()
      return el.src.startsWith('data:image/') && el.naturalWidth > 0
    }), id + ' must use the bundled artwork, including offline')
  }
  assert.equal(await accounts.locator('.sc-network [data-network="linkedin"] img').count(), 0)
  for (const index of [1, 2]) {
    await click('Add profile', accounts)
    await accounts.getByLabel('Display name').fill('Atelier ' + index)
    await accounts.getByLabel('Public handle or ID').fill('@atelier' + index)
    await click('Save profile', accounts)
    await accounts
      .locator('.sc-profile')
      .nth(index - 1)
      .waitFor()
  }
  const firstLink = accounts.getByRole('link', { name: 'Open profile for @atelier1' })
  assert.equal(await firstLink.getAttribute('href'), 'https://www.linkedin.com/company/atelier1/')
  assert.equal(await firstLink.getAttribute('rel'), 'noopener noreferrer')
  assert.equal(await accounts.locator('.sc-network [data-network="linkedin"] img').count(), 1)
  await firstLink.locator('img').evaluate(el => el.decode())
  await screenshot('profiles')
  await page.setViewportSize({ width: 360, height: 806 })
  await fits(accounts)
  await fits(accounts.locator('.sc-info'))
  await screenshot('profiles-phone')
  await click('Close accounts', accounts)
  await fits(planner.locator('.ep-channels'))
  const more=planner.getByRole('button',{name:/^More networks/})
  if(await more.isVisible())await more.click()
  await fits(planner.locator('.ep-channels'))
  assert.equal(await planner.locator('.ep-channels .provider-mark').count(), (await get('channels')).length)
  await page.setViewportSize(desktop)
  for (const index of [1, 2]) {
    await planner
      .locator('.sp-targets button')
      .filter({ hasText: '@atelier' + index })
      .click()
  }
  const caption = planner.locator('.ep-options > .ep-label textarea')
  await caption.fill('Open studio')
  await caption.selectText()
  await click('Bold', planner)
  assert.equal(await planner.locator('.sp-rich strong').textContent(), 'Open studio')
  await click('Schedule', planner)
  await planner.locator('.ep-date input').fill('2038-01-07T09:00')
  await planner.getByLabel('Frequency').selectOption('weekly')
  await planner.getByText('6 individual approvals').waitFor()
  await planner.locator('.sp-dates').scrollIntoViewIfNeeded()
  await screenshot('series')
  await page.setViewportSize({ width: 360, height: 806 })
  await planner.locator('.sp-repeat').scrollIntoViewIfNeeded()
  await fits(planner.locator('.sp-repeat'))
  await screenshot('series-phone')
  await click('Prepare for review', planner)
  const rows = planner.locator('.ep-delivery')
  await rows.nth(5).waitFor()
  const pending = await get('deliveries')
  assert.equal(pending.length, 6)
  assert.equal(new Set(pending.map((j) => j.seriesId)).size, 2)
  assert.equal(new Set(pending.map((j) => j.approval.fingerprint)).size, 6)
  for (const item of pending) {
    assert.equal(item.caption, 'Open studio')
    assert.deepEqual(item.styles, [{ mark: 'bold', text: 'Open studio' }])
    assert.equal(item.status, 'awaiting')
    assert.equal(item.auto, false)
    assert.equal(item.target.handle, item.approval.target.handle)
    assert.match(item.target.handle, /^@atelier[12]$/)
  }
  const middle = rows
    .filter({ hasText: '@atelier1' })
    .filter({ has: page.locator('time[datetime^="2038-01-14"]') })
  await click('Cancel from here', middle)
  await click('Confirm series cancellation', middle)
  await rows.getByText('Cancelled', { exact: true }).nth(1).waitFor()
  await click('Compose', planner)
  await click('Connected accounts', planner)
  await click('Remove @atelier2', accounts)
  await click('Confirm removal', accounts)
  await accounts.getByText(/Profile removed/).waitFor()
  // Stand in for host-approved identities. No provider, bearer or grant file.
  await click('Close accounts', accounts)
  const channels = await get('channels')
  const linkedin = channels.find(c => c.id === 'linkedin')
  const account = 'urn:li:organization:123'
  const expiresAt = '2039-04-01T00:00:00Z'
  const connection = { account, subject: account, role: 'administrator', permissions: ['w_organization_social'], expiresAt }
  Object.assign(linkedin, { connected: true, account, accounts: [connection] })
  let requests = 0
  await page.route('**/api/channels', r => r.fulfill({ json: channels }))
  await page.route('**/api/channels/disconnect', async r => {
    assert.equal(r.request().method(), 'POST')
    assert.deepEqual(r.request().postDataJSON(), {channel: 'linkedin', account, subject: account, expiresAt})
    requests++
    Object.assign(linkedin, { connected: false, account: '', accounts: [] })
    await r.fulfill({ json: {status: 'disconnected', held: 2} })
  })
  await click('Connected accounts', planner)
  await accounts.locator('summary').filter({ hasText: account }).click()
  await click('Disconnect here', accounts)
  await click('Cancel', accounts)
  assert.equal(requests, 0)
  await click('Disconnect here', accounts)
  await fits(accounts.locator('.sc-confirm'))
  await click('Confirm disconnection', accounts)
  await accounts.getByRole('status').filter({ hasText: 'Posts put on hold · 2' }).waitFor()
  assert.equal(requests, 1)
  await accounts.getByText('Automatic publishing is off.', {exact:false}).waitFor()
  await accounts.getByText('@atelier1', {exact:true}).first().waitFor()
  await page.unroute('**/api/channels')
  await page.unroute('**/api/channels/disconnect')
  await page.reload()
  const final = await get('deliveries')
  const states = (handle) =>
    final
      .filter((j) => j.target.handle === handle)
      .map((j) => j.status)
      .sort()
  assert.deepEqual(states('@atelier1'), ['awaiting', 'cancelled', 'cancelled'])
  assert.deepEqual(states('@atelier2'), ['held', 'held', 'held'])
  assert.deepEqual(
    (await get('channels/profiles')).map((p) => p.handle),
    ['@atelier1'],
  )
  assert.deepEqual(errors, [])
  console.log(
    'Same-network profiles, formatted copy, six individual approvals, partial series cancellation and removal holds passed.',
  )
} catch (error) {
  await screenshot('failure')
  console.error(errors, (await page.locator('dialog[open]').allInnerTexts()).join('\n').slice(-1250))
  throw error
} finally {
  await browser.close()
}
