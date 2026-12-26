// Run against a new local host in manual mode. No external accounts.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--disable-gpu'],
})
try {
  const context = await browser.newContext({
    timezoneId: 'Africa/Lome',
    viewport: { width: 1350, height: 800 },
    acceptDownloads: true,
  })
  const api = async (path) => (await context.request.get(url + '/api/' + path)).json()
  assert.equal((await api('deliveries')).length, 0)
  assert.ok((await api('channels')).every((c) => !c.connected))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(9000)
  await page.goto(url + '/#advanced')
  const click = (name, root = page) => root.getByRole('button', { name, exact: true }).click()
  await click('Announcement')
  await click('Use template')
  await page.getByTitle('Saved locally · Ctrl+S').waitFor()
  await page.locator('.schedule').click()
  const dialog = page.getByRole('dialog')
  await click('LinkedIn', dialog)
  await click('Facebook', dialog)
  await dialog.getByLabel('Custom post for LinkedIn').check()
  await dialog.getByLabel('Caption for LinkedIn').fill('Lomé — édition en français')
  await dialog.getByLabel('Image for LinkedIn').setInputFiles({
    name: 'portrait.png',
    mimeType: 'image/png',
    buffer: await page.locator('.ep-poster').screenshot(),
  })
  await dialog.getByText('Use original image', { exact: true }).waitFor()
  await dialog.getByLabel('Alt text for LinkedIn').fill('Invitation')
  await dialog.getByLabel('Time for LinkedIn').fill('2038-01-01T14:00')
  await dialog.locator('.ep-options > .ep-label textarea').fill('Shared caption')
  await click('Schedule post', dialog)
  await dialog.getByText('One manual post is due').waitFor()
  const jobs = await api('deliveries')
  const linkedin = jobs.find((d) => d.channel === 'linkedin')
  const facebook = jobs.find((d) => d.channel === 'facebook')
  assert.equal(jobs.length, 2)
  assert.equal(linkedin.timeZone, 'Africa/Lome')
  assert.equal(linkedin.localTime, '2038-01-01T14:00')
  assert.equal(linkedin.scheduledAt, '2038-01-01T14:00:00Z')
  assert.equal(linkedin.caption, 'Lomé — édition en français')
  assert.equal(linkedin.alt, 'Invitation')
  assert.equal(facebook.status, 'manual')
  assert.equal(facebook.caption, 'Shared caption')
  const media = async (item) => (await api('deliveries/' + item.id + '/media')).image
  assert.match(await media(linkedin), /^data:image\/png/)
  assert.match(await media(facebook), /^data:image\/jpeg/)
  const fb = dialog.getByRole('article', { name: /Facebook/ })
  const download = async (name) => {
    const [result] = await Promise.all([page.waitForEvent('download'), click(name, fb)])
    return readFile(await result.path())
  }
  assert.equal((await download('Caption')).toString(), facebook.caption)
  assert.equal((await download('Image')).toString('base64'), (await media(facebook)).split(',')[1])
  assert.equal((await api('deliveries/due')).due, 1)
  await page.keyboard.press('Escape')
  await page.locator('.schedule').filter({ hasText: '1 due' }).waitFor()
  await page.locator('.schedule').click()
  await click('View queue', dialog)
  await click('I posted this', fb)
  await fb.getByText('Posted manually').waitFor()
  const confirmed = (await api('deliveries')).find((j) => j.id === facebook.id)
  assert.ok(confirmed.confirmedAt && !confirmed.verifiedAt && !confirmed.receipt)
  assert.equal((await api('deliveries/due')).due, 0)
  const li = dialog.getByRole('article', { name: /LinkedIn/ }).first()
  await click('Reschedule', li)
  await li.getByLabel(/^New time/).fill('2038-02-10T19:30')
  await click('Save new time', li)
  await dialog.getByText('New delivery time saved.').waitFor()
  const moved = (await api('deliveries')).find((j) => j.status === 'queued')
  assert.equal(moved.timeZone, 'Africa/Lome')
  assert.equal(moved.localTime, '2038-02-10T19:30')
  assert.equal(await media(moved), await media(linkedin))
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await click('Cancel delivery', dialog)
  await click('Confirm cancellation', dialog)
  await dialog.getByText('Delivery cancelled.').waitFor()
  assert.equal((await api('deliveries')).filter((j) => j.status === 'cancelled').length, 2)
  // Keep every automatic request in the browser. The Go integration test
  // exercises the four adapters against its own in-memory transports.
  await page.keyboard.press('Escape')
  const channels = [
    { id: 'facebook', name: 'Facebook', connected: true, account: 'Page 420' },
    { id: 'linkedin', name: 'LinkedIn', connected: true, account: 'urn:li:person:abc' },
  ]
  await page.route('**/api/channels', (route) => route.fulfill({ json: channels }))
  const mixed = [
    {
      ...linkedin,
      id: 'published',
      account: channels[1].account,
      auto: true,
      status: 'published',
      receipt: 'urn:li:share:1234',
      verifiedAt: '2038-01-01T14:00:30Z',
    },
    {
      ...facebook,
      id: 'failed',
      account: channels[0].account,
      auto: true,
      status: 'failed',
      error: 'Not sent',
    },
    {
      ...facebook,
      id: 'unknown',
      account: channels[0].account,
      auto: true,
      status: 'unknown',
      project: 'Unconfirmed post',
    },
  ]
  const mutations = []
  await page.route('**/api/deliveries**', async (route) => {
    const req = route.request()
    if (req.method() === 'GET') return route.fulfill({ json: mixed })
    mutations.push({ path: new URL(req.url()).pathname, body: req.postDataJSON() })
    await route.fulfill({ json: {} })
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('.schedule').click()
  await dialog.getByRole('button', { name: /^Queue/ }).click()
  await dialog.getByText('urn:li:share:1234', { exact: true }).waitFor()
  await dialog.getByText(/Verified by provider/).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Retry delivery' }).count(), 1)
  assert.equal(
    await dialog
      .getByRole('article', { name: /Unconfirmed post/ })
      .getByRole('button')
      .count(),
    0,
  )
  await click('Retry delivery', dialog)
  const approve = dialog.getByLabel('Approve public posting as Page 420')
  await approve.check()
  await dialog.getByLabel(/^New time/).fill('2038-03-01T11:00')
  assert.equal(await approve.isChecked(), false)
  await approve.check()
  await click('Save new time', dialog)
  await dialog.getByText('New delivery time saved.').waitFor()
  assert.equal(mutations.length, 1)
  assert.equal(mutations[0].path, '/api/deliveries/failed/replace')
  assert.equal(mutations[0].body.account, 'Page 420')
  assert.equal(mutations[0].body.auto, true)
  await click('Compose', dialog)
  await click('LinkedIn', dialog)
  await click('Facebook', dialog)
  await dialog.getByLabel(/Publish this post publicly on LinkedIn/).check()
  await dialog.getByLabel('Custom post for LinkedIn').check()
  assert.equal(await dialog.getByLabel(/Publish this post publicly on LinkedIn/).isChecked(), false)
  await dialog.getByLabel(/Publish this post publicly on LinkedIn/).check()
  await click('Publish now', dialog)
  await dialog.getByText(/Added to the queue/).waitFor()
  assert.equal(mutations.length, 3)
  assert.equal(mutations[1].body.auto, false)
  assert.equal(mutations[1].body.account, '')
  assert.equal(mutations[2].body.auto, true)
  assert.equal(mutations[2].body.account, channels[1].account)
  assert.deepEqual(errors, [])
  console.log(
    'Lomé schedule, per-channel media, reminder, downloads, confirmation, move and cancellation passed',
  )
} finally {
  await browser.close()
}
