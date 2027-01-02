import { plannerFilters } from '../helpers/planner-filters.mjs'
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
  await page.goto(url + '/?start=post')
  const click = (name, root = page) => root.getByRole('button', { name, exact: true }).click()
  const schedule = async () => {
    await page.getByTitle('Project options').click()
    await click('Schedule post')
  }
  await schedule()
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
  await page.locator('.pe-due').filter({ hasText: /^1$/ }).waitFor()
  await schedule()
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
  // Reopen the saved queue from the workspace on a touch screen, independently
  // of the editor. Use real local Go responses and a separate job per action.
  const phone = await browser.newPage({ hasTouch: true, isMobile: true, timezoneId: 'Africa/Lome' })
  phone.setDefaultTimeout(8500)
  phone.on('pageerror', (e) => errors.push(e.message))
  const scheduleLocal = async (id, project, scheduledAt) => {
    const result = await context.request.post(url + '/api/deliveries', {
      data: {
        id,
        project,
        channel: 'linkedin',
        scheduledAt,
        caption: 'From the workspace',
        alt: 'Poster',
        image: await media(linkedin),
        timeZone: 'Africa/Lome',
        auto: false,
      },
    })
    assert.ok(result.ok())
  }
  await scheduleLocal('planner-later', 'Evening workshop', '2038-09-14T17:15:00Z')
  await scheduleLocal('planner-now', 'Lunch break', '')
  const choose = plannerFilters(phone)
  const see = (name) => phone.getByText(name, { exact: true }).first().waitFor()
  const sheet = phone.getByRole('dialog')
  await phone.setViewportSize({ width: 360, height: 806 })
  await phone.goto(url + '/#planner')
  await see('Lunch break')
  await choose('Channel', 'linkedin')
  await choose('Delivery status', 'scheduled')
  await see('Evening workshop')
  await click('Calendar', phone)
  // The calendar displays complete weeks, not always six rows. Choose a
  // deterministic six-week month rather than depending on the current date.
  await phone.getByLabel('Go to date').fill('2027-05-15')
  await phone.locator('.ag-day[data-date="2027-05-15"][aria-pressed=true]').waitFor()
  assert.equal(await phone.locator('.ag-day').count(), 42)
  assert.equal(await phone.locator('.ag-day').first().getAttribute('data-date'),'2027-04-26')
  assert.equal(await phone.locator('.ag-day').last().getAttribute('data-date'),'2027-06-06')
  await click('Previous month', phone)
  await click('Next month', phone)
  await phone.getByLabel('Go to date').fill('2038-09-14')
  await click('Agenda', phone)
  assert.equal(await phone.locator('.ag-job').count(), 1)
  for (const [width, height] of [
    [320, 650],
    [360, 806],
    [768, 1024],
    [806, 360],
    [1024, 768],
    [1250, 720],
    [1366, 768],
    [1600, 1000],
    [1920, 1080],
  ]) {
    await phone.setViewportSize({ width, height })
    await phone.waitForFunction(() => document.fonts.status === 'loaded')
    const queue = phone.locator('.agenda')
    const useSheet = (await queue.boundingBox()).width <= 865
    assert.equal(await phone.locator('.ag-preview').isVisible(), !useSheet, 'Preview at ' + width)
    assert.equal(
      await queue.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      true,
      'Queue fits at ' + width,
    )
    assert.equal(await phone.locator('.ag-pick time').innerText(), '17:15')
    assert.equal(await phone.locator('.ag-pick .ag-channel span:last-child').isVisible(), true)
    await phone.locator('.ag-pick').tap()
    if (useSheet) {
      await sheet.waitFor()
      assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Sheet fits at ' + width)
      await click('Close', sheet)
    } else await phone.locator('.ag-preview img').waitFor()
  }
  await phone.setViewportSize({ width: 360, height: 806 })
  await choose('Display time zone', 'Asia/Tokyo')
  assert.equal(await phone.locator('.ag-pick time').innerText(), '02:15')
  await click('Actions for Evening workshop', phone)
  await sheet.getByText(/On this device.*17:15/).waitFor()
  await click('Reschedule', sheet)
  await sheet.getByLabel('Date',{exact:true}).fill('2038-09-20')
  await sheet.getByLabel('Time',{exact:true}).fill('17:30')
  await click('Save time', sheet)
  await see('New delivery time saved.')
  const next = (await api('deliveries')).find((d) => d.id === 'planner-later').replacedBy
  assert.ok(next)
  assert.equal((await api('deliveries')).find((d) => d.id === next).localTime, '2038-09-20T17:30')
  await choose('Delivery status', 'scheduled')
  await click('Actions for Evening workshop', phone)
  await click('Cancel delivery', sheet)
  await click('Confirm cancellation', sheet)
  await see('Delivery cancelled.')
  assert.equal((await api('deliveries')).find((d) => d.id === next).status, 'cancelled')
  await choose('Delivery status', 'ready')
  await click('Actions for Lunch break', phone)
  await click('Mark as posted', sheet)
  await click('I posted this', sheet)
  await see('Manual publication recorded.')
  assert.ok((await api('deliveries')).find((d) => d.id === 'planner-now').confirmedAt)
  await choose('Delivery status', 'scheduled')
  await click('Clear filters', phone)
  // Cross-client updates and malformed responses must not lead to a second
  // change or a false success. These routes never contact a provider.
  let rows = [
    { ...linkedin, id: 'active', project: 'Green', auto: true, account: 'Studio team' },
    { ...linkedin, id: 'sibling', project: 'Blue', auto: true, account: 'Other account' },
  ]
  const writes = []
  const checks = []
  await phone.route('**/api/channels', (r) =>
    r.fulfill({
      json: [{ id: 'linkedin', name: 'LinkedIn', connected: true, account: 'Studio team' }],
    }),
  )
  await phone.route('**/api/deliveries**', async (route) => {
    const req = route.request()
    if (req.method() === 'GET') {
      if (req.url().endsWith('/media')) return route.fulfill({ json: { image: await media(linkedin) } })
      return route.fulfill({ json: rows })
    }
    if (req.url().endsWith('/review/reconcile')) {
      checks.push(req.postDataJSON())
      rows[0].checkedAt = '2038-01-01T14:00:45Z'
      if (checks.length === 1) return route.fulfill({ json: { status: 'unknown', receipt: '' } })
      const receipt = 'urn:li:share:242'
      Object.assign(rows[0], { status: 'published', receipt, verifiedAt: rows[0].checkedAt })
      return route.fulfill({ json: { status: 'published', receipt } })
    }
    writes.push(new URL(req.url()).pathname)
    await route.fulfill({ json: { status: 'queued', id: 'unrelated-job' } })
  })
  await phone.reload()
  await phone.getByText('Studio team', { exact: true }).first().waitFor()
  await choose('Channel', 'linkedin:Other account')
  assert.equal(await phone.locator('.ag-job').count(), 1)
  await click('Actions for Blue', phone)
  assert.equal(await sheet.getByText('Reschedule', { exact: true }).count(), 0)
  await click('Close', sheet)
  await choose('Channel', 'linkedin')
  await click('Actions for Green', phone)
  await click('Reschedule', sheet)
  const consent = sheet.getByLabel('I approve automatic posting to Studio team at this time.')
  const save = sheet.getByRole('button', { name: 'Save time' })
  assert.ok(await save.isDisabled())
  await consent.check()
  await sheet.getByLabel('Date',{exact:true}).fill('2038-01-02')
  await sheet.getByLabel('Time',{exact:true}).fill('12:00')
  assert.ok(await save.isDisabled())
  await consent.check()
  await save.tap()
  await sheet.getByText(/change was not confirmed/).waitFor()
  await click('Close', sheet)
  await click('Actions for Green', phone)
  await click('Cancel delivery', sheet)
  rows = rows.slice(1)
  await phone.evaluate(() => window.dispatchEvent(new Event('focus')))
  await phone.getByText(/delivery changed/).waitFor()
  assert.equal(await sheet.count(), 0)
  assert.deepEqual(writes, ['/api/deliveries/active/replace'])
  // No handoff or retry for an uncertain send. The operator must compare
  // the saved image and provide the post ID on the original account.
  const review = {
    ...linkedin,
    id: 'review',
    status: 'unknown',
    account: 'Studio team',
    auto: true,
    project: 'Review job',
    receipt: '',
  }
  rows = [
    { ...review },
    { ...review, id: 'offline', account: 'Other account', project: 'Disconnected' },
    { ...review, id: 'limited', retryAt: '2038-03-01T11:00:21Z', project: 'Cooling down' },
  ]
  await phone.setViewportSize({ width: 320, height: 650 })
  await phone.reload()
  await choose('Delivery status', 'attention')
  await click('Actions for Disconnected', phone)
  await sheet.getByText(/Reconnect Other account/).waitFor()
  assert.equal(await sheet.locator('.pr-check button').count(), 0)
  await click('Close', sheet)
  await click('Actions for Cooling down', phone)
  await sheet.getByText(/Provider limit until/).waitFor()
  assert.equal(await sheet.locator('.pr-check button').count(), 0)
  await click('Close', sheet)
  await click('Actions for Review job', phone)
  assert.equal(
    await sheet.getByRole('button', { name: /Reschedule|Mark as posted|Image|Caption/ }).count(),
    0,
  )
  await click('Check provider receipt', sheet)
  await sheet.getByAltText('Approved image for comparison').waitFor()
  await sheet.getByLabel('LinkedIn post URN').fill(' urn:li:share:242 ')
  const verify = sheet.getByRole('button', { name: 'Verify receipt' })
  const reviewed = sheet.getByLabel(/I matched the image/)
  assert.ok(await verify.isDisabled())
  await reviewed.check()
  assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await verify.tap()
  await sheet.getByText(/could not confirm this post/).waitFor()
  await sheet.getByText(/Last checked/).waitFor()
  assert.ok(await verify.isDisabled())
  const body = { account: 'Studio team', receipt: 'urn:li:share:242', reviewedMedia: true }
  assert.deepEqual(checks, [body])
  await reviewed.check()
  await verify.tap()
  await sheet.getByText(/Verified by provider/).waitFor()
  await sheet.getByText('Receipt · urn:li:share:242').waitFor()
  assert.equal(await verify.count(), 0)
  assert.deepEqual(checks, [body, body])
  assert.deepEqual(writes, ['/api/deliveries/active/replace'])
  await phone.close()
  // Keep every automatic request in the browser. The Go integration test
  // exercises the four adapters against its own in-memory transports.
  await page.keyboard.press('Escape')
  const channels = [
    { id: 'facebook', name: 'Facebook', connected: true, account: 'Page 420' },
    { id: 'linkedin', name: 'LinkedIn', connected: true, account: 'urn:li:person:abc' },
    { id: 'bluesky', name: 'Bluesky', connected: true, account: 'my.design' },
    { id: 'mastodon', name: 'Mastodon', connected: true, account: 'my@instance.test' },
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
      retryAt: '2038-03-01T10:01:43Z',
    },
    {
      ...facebook,
      id: 'unknown',
      account: channels[0].account,
      auto: true,
      status: 'unknown',
      project: 'Unconfirmed post',
    },
    {
      ...review,
      id: 'silent',
      project: 'No caption',
      channel: 'facebook',
      account: channels[0].account,
      caption: '',
    },
    { ...review, id: 'blue', project: 'Quote', channel: 'bluesky', account: channels[2].account },
    { ...review, id: 'mast', project: 'Event', channel: 'mastodon', account: channels[3].account },
  ]
  const mutations = []
  await page.route('**/api/deliveries**', async (route) => {
    const req = route.request()
    if (req.method() === 'GET') {
      if (req.url().endsWith('/mast/media'))
        return route.fulfill({ json: { image: 'https://example.invalid/blocked' } })
      if (req.url().endsWith('/media')) return route.fulfill({ json: { image: await media(facebook) } })
      return route.fulfill({ json: mixed })
    }
    if (req.url().endsWith('/unknown/reconcile')) {
      checks.push(req.postDataJSON())
      return route.fulfill({ json: { status: 'published', receipt: '420_999' } })
    }
    mutations.push({ path: new URL(req.url()).pathname, body: req.postDataJSON() })
    const { id, account, auto, scheduledAt, channel = 'facebook' } = req.postDataJSON()
    await route.fulfill({ json: { id, account, auto, scheduledAt, channel, status: 'queued' } })
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await schedule()
  await dialog.getByRole('button', { name: /^Queue/ }).click()
  await dialog.getByText('urn:li:share:1234', { exact: true }).waitFor()
  await dialog.getByText(/Verified by provider/).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Retry delivery' }).count(), 1)
  const unknown = dialog.getByRole('article', { name: /Unconfirmed post/ })
  assert.equal(await unknown.getByRole('button').count(), 1)
  await click('Check provider receipt', unknown)
  const fbID = unknown.getByLabel('Facebook Page post ID')
  const matched = unknown.getByLabel(/I matched the image/)
  await fbID.fill('123_812')
  await unknown.getByText(/Use this format/).waitFor()
  assert.ok(await matched.isDisabled())
  await fbID.fill('420_812')
  await matched.check()
  await fbID.fill('420_8120')
  assert.ok(!(await matched.isChecked()))
  await matched.check()
  await click('Verify receipt', unknown)
  await unknown.getByText(/Could not confirm the receipt/).waitFor()
  assert.equal(await unknown.getByText(/Verified by provider/).count(), 0)
  assert.equal(checks.length, 3)
  assert.deepEqual(checks.at(-1), { account: 'Page 420', receipt: '420_8120', reviewedMedia: true })
  await click('Close check', unknown)
  await dialog.getByText(/Facebook needs an original caption/).waitFor()
  const blue = dialog.getByRole('article', { name: /Bluesky/ })
  await click('Check provider receipt', blue)
  const uri = blue.getByLabel('Bluesky record URI')
  await uri.fill('https://example.invalid/post/120')
  await blue.getByText(/Use this format/).waitFor()
  await uri.fill('at://did:plc:abc/app.bsky.feed.post/120')
  await blue.getByLabel(/I matched the image/).check()
  await click('Close check', blue)
  const mast = dialog.getByRole('article', { name: /Mastodon/ })
  await click('Check provider receipt', mast)
  await mast.getByLabel('Mastodon status ID').fill('102989893')
  await mast.getByText(/could not be loaded/).waitFor()
  assert.ok(await mast.getByRole('button', { name: 'Verify receipt' }).isDisabled())
  assert.equal(await mast.locator('img').count(), 0)
  await click('Close check', mast)
  assert.equal(checks.length, 3)
  await click('Retry delivery', dialog)
  const approve = dialog.getByLabel('Approve public posting as Page 420')
  assert.equal(await dialog.getByLabel(/^New time/).inputValue(), '2038-03-01T10:02')
  await dialog.getByLabel(/^New time/).fill('2038-03-01T10:01')
  await approve.check()
  assert.ok(await dialog.getByRole('button', { name: 'Save new time' }).isDisabled())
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
  const publicPost = dialog.getByRole('dialog',{name:'Publish now?'})
  await publicPost.getByText(/LinkedIn/).waitFor()
  assert.equal(mutations.length, 1)
  await click('Cancel', publicPost)
  assert.equal(mutations.length, 1)
  await click('Publish now', dialog)
  await click('Confirm public post', publicPost)
  await dialog.getByText(/Added to the queue/).waitFor()
  assert.equal(mutations.length, 3)
  assert.equal(mutations[1].body.auto, false)
  assert.equal(mutations[1].body.account, '')
  assert.equal(mutations[2].body.auto, true)
  assert.equal(mutations[2].body.account, channels[1].account)
  // A blocked preflight offers the exact manual copy. The action must never
  // publish, silently downgrade a named approval or trust an unrelated receipt.
  assert.equal(await dialog.getByRole('button', { name: 'Prepare manual handoff' }).count(), 0)
  let requests = 0
  mixed.push({
    ...facebook, id: 'blocked', auto: true, project: 'No grant', status: 'failed',
    error: 'Permission expired', manualFallback: true, account: 'Page 420',
  })
  await page.route('**/api/deliveries/blocked/handoff', async (route) => {
    const req = route.request()
    assert.equal(req.method(), 'POST')
    assert.deepEqual(Object.keys(req.postDataJSON()), ['id'])
    const { id } = req.postDataJSON()
    if (++requests === 1) return route.fulfill({ json: { id, status: 'published' } })
    mixed.at(-1).replacedBy = id
    const manual = { ...facebook, project: 'New manual copy', id, account: '', auto: false, status: 'manual' }
    mixed.push(manual)
    await route.fulfill({ json: manual })
  })
  await page.setViewportSize({ width: 360, height: 780 })
  await click('Refresh', dialog)
  await click('Prepare manual handoff', dialog)
  await dialog.getByText(/Handoff unconfirmed/).waitFor()
  await click('Refresh', dialog)
  await click('Prepare manual handoff', dialog)
  await dialog.getByText('New manual copy').waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Prepare manual handoff' }).count(), 0)
  assert.equal(requests, 2)
  assert.equal(mutations.length, 3)
  assert.deepEqual(errors, [])
  console.log(
    'Lomé schedule, touch layouts, account filters, receipts, stale updates and manual queue actions passed',
  )
} finally {
  await browser.close()
}
