// EW-048 and EW-085. Real loopback services and private roles. No email,
// social connection, automatic delivery or payment provider is configured.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../../', import.meta.url))
const home = await mkdtemp(join(tmpdir(), 'studio-workspace-actions-'))
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('STUDIO_')))
const outbox = join(home, 'outbox')
const children = []
const errors = []
const author = 'owner@example.test'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const options = (page) => page.getByTitle('Project options').click()
let browser

function build(name, ...args) {
  if (process.env.STUDIO_WORKSPACE_BINS)
    return join(process.env.STUDIO_WORKSPACE_BINS, name === 'studio' ? 'social-studio-server' : name)
  const bin = join(home, name + (process.platform === 'win32' ? '.exe' : ''))
  execFileSync('go', ['build', '-buildvcs=false', '-o', bin, ...args], { cwd: root, env })
  return bin
}

async function launch(bin, name, origin) {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = String(socket.address().port)
  await new Promise((resolve) => socket.close(resolve))
  const host = '127.0.0.1:' + port
  const url = 'http://' + host
  const config = origin
    ? { STUDIO_ACCOUNT_URL: origin }
    : { STUDIO_FREEMIUS_SANDBOX: 'true', STUDIO_ACCOUNTS_DEV_OUTBOX: outbox }
  const args = origin ? ['-port', port] : ['-listen', host, '-project-sync']
  const server = spawn(bin, ['-data', join(home, name), ...args], {
    env: { ...env, ...config },
    stdio: 'inherit',
  })
  children.push(server)
  for (let n = 0; n < 120 && server.exitCode === null; n++) {
    if (await fetch(url + '/').catch(() => null)) return url
    await pause(50)
  }
  throw Error('Failed to start ' + name)
}

async function signIn(url, email, width) {
  const page = await browser.newPage({
    viewport: { width, height: 820 },
    hasTouch: true,
    isMobile: true,
    timezoneId: 'Africa/Lome',
  })
  page.setDefaultTimeout(20000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(url + '/#settings')
  const settings = page.locator('.ws-settings')
  await click(settings, 'Account')
  await click(settings, 'Sign in')
  const seen = new Set(await readdir(outbox))
  await page.getByLabel('Account email').fill(email)
  await click(page, 'Send sign-in code')
  const field = page.getByLabel('8-digit code')
  await field.waitFor()
  const files = (await readdir(outbox)).filter((f) => !seen.has(f) && f.endsWith('.json'))
  assert.equal(files.length, 1)
  const message = JSON.parse(await readFile(join(outbox, files[0]), 'utf8'))
  assert.equal(message.email, email)
  await field.fill(message.code)
  await Promise.all([page.waitForEvent('load'), click(page.locator('.billing'), 'Sign in')])
  const billing = await page.request.get(url + '/api/billing')
  const profile = await billing.json()
  assert.ok(profile.signedIn && profile.accountId)
  const headers = { 'x-studio-workspace': billing.headers()['x-studio-workspace'] }
  const api = async (path, data) => {
    const response = await page.request.fetch(url + '/api/' + path, {
      method: data ? 'POST' : 'GET',
      data,
      headers,
    })
    assert.ok(response.ok(), path + ' ' + response.status())
    return response.json()
  }
  assert.ok((await api('channels')).every((c) => !c.connected))
  assert.equal(profile.workspace.role, 'owner')
  assert.equal(profile.workspace.id, profile.accountId)
  return { page, api, account: profile.accountId }
}

try {
  const service = build('accounts', './cmd/accounts')
  const studio = build('studio', '-tags', 'server', '.')
  const origin = await launch(service, 'central')
  const url = await launch(studio, 'installation', origin)
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const { page, api, account } = await signIn(url, author, 360)
  const roles = async (role) => {
    execFileSync(
      service,
      ['-data', join(home, 'central'), '-workspace-account', account, '-workspace-role', role],
      { env },
    )
    const profile = await api('billing')
    assert.equal(profile.workspace.role, role)
    assert.equal(profile.workspace.id, account)
  }
  const tap = (name, root = page) => button(root, name).tap()
  const visible = (text) => page.getByText(text, { exact: true }).first().waitFor()
  const choose = (label, value) => page.getByLabel(label, { exact: true }).selectOption(value)
  const sheet = page.getByRole('dialog')
  const rows = () => api('deliveries')
  const row = async (id) => (await rows()).find((d) => d.id === id)
  const hidden = async (...names) => {
    for (const name of names) assert.equal(await button(page, name).count(), 0, name + ' must be hidden')
  }
  const fits = async (locator) => {
    assert.ok(await locator.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }

  // Seed a real two-page draft and use the saved second page as a proof.
  await page.goto(url + '/?start=post#canvas')
  await page.locator('.pe-board').waitFor()
  await page.setViewportSize({ width: 1240, height: 820 })
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === 'PUT' &&
      r.url().includes('/api/projects/') &&
      r.request().postDataJSON().pages.length === 2,
  )
  await page.getByTitle('Duplicate page', { exact: true }).click()
  await page.keyboard.press('Control+s')
  assert.ok((await saved).ok())
  const [summary] = await api('projects')
  // EW-059. A version belongs to this installation's signed-in profile.
  // Only an explicit application can alter the selected page.
  const current = () => api('projects/' + summary.id)
  const original = await current()
  await roles('brand-manager')
  await page.reload()
  await page.locator('.pe-board').waitFor()
  await options(page)
  await hidden('Schedule post')
  await click(sheet,'Close')
  const releases = page.locator('.kit-releases')
  async function openVersions() {
    await page.getByTitle('Brand', { exact: true }).click()
    await releases.locator('summary').click()
  }
  async function saveChange(action) {
    const updated = page.waitForResponse(r =>
      r.request().method() === 'PUT' && r.url().endsWith('/api/projects/' + summary.id))
    await action()
    await page.keyboard.press('Control+s')
    assert.ok((await updated).ok())
    return current()
  }
  const applyKit = version => saveChange(() => click(releases, 'Apply to this page · v' + version))
  await openVersions()
  await page.getByLabel('Brand name', { exact: true }).fill('Field studio')
  await click(releases, 'Approve draft · v1')
  await visible('Version approved. Projects are unchanged.')
  assert.deepEqual(await current(), original)
  assert.equal((await api('kits')).brand, null)
  const first = await applyKit(1)
  const pageIndex = first.pages.findIndex(p => p.brand.name === 'Field studio')
  assert.ok(pageIndex >= 0)
  assert.deepEqual(first.pages[1 - pageIndex], original.pages[1 - pageIndex])
  await openVersions()
  await page.getByLabel('accent hex').fill('#73411D')
  await click(releases, 'Approve draft · v2')
  await releases.getByText(/→ #73411D/).waitFor()
  await releases.locator('canvas[data-rendered]').last().waitFor()
  if (process.env.STUDIO_RESULTS) {
    await mkdir(process.env.STUDIO_RESULTS, { recursive: true })
    await page.screenshot({ path: join(process.env.STUDIO_RESULTS, 'kit-comparison.png') })
  }
  assert.equal(await releases.locator('canvas').count(), 2)
  assert.deepEqual(await current(), first)
  const migrated = await applyKit(2)
  assert.equal(migrated.pages[pageIndex].brand.accent, '#73411D')
  assert.deepEqual(migrated.pages[1 - pageIndex], original.pages[1 - pageIndex])
  const reverted = await saveChange(() => page.keyboard.press('Control+z'))
  assert.deepEqual(reverted.pages, first.pages)
  await page.reload()
  await openVersions()
  await releases.getByRole('combobox', { name: 'Approved version' }).selectOption('1')
  await visible('This page matches v1.')
  await click(sheet, 'Close tools')
  const project = await current()
  await roles('owner')
  await page.reload()
  await page.locator('.pe-board').waitFor()
  console.log('Brand manager approved two device-local kits. Preview, page migration, undo and restart passed.')
  assert.equal(project.pages.length, 2)
  await options(page)
  await click(page, 'Schedule post')
  const image = await page.locator('.ep-poster img').getAttribute('src')
  assert.ok(image.startsWith('data:image/jpeg;base64,'))
  await page.keyboard.press('Escape')
  const job = {
    channel: 'linkedin',
    image,
    timeZone: 'Africa/Lome',
    auto: false,
    caption: 'Private queue',
    alt: 'Draft',
  }
  await api('deliveries', {
    ...job,
    id: 'future',
    project: 'Lomé workshop',
    scheduledAt: '2038-09-14T17:15:00Z',
  })
  await api('deliveries', { ...job, id: 'manual', project: 'Open house', scheduledAt: '' })
  await api('deliveries', {
    ...job,
    id: 'proof',
    project: project.name,
    scheduledAt: '',
    channel: 'facebook',
    review: {
      projectId: project.id,
      pageId: project.pages[1].id,
      revision: project.revision,
      audience: 'limited',
    },
  })
  assert.equal((await row('proof')).status, 'awaiting')
  await page.setViewportSize({ width: 360, height: 820 })
  await page.goto(url + '/#planner')
  await tap('Actions for ' + project.name)
  await button(sheet, 'Review saved output').waitFor()
  await tap('Close', sheet)
  await page.goto(url + '/#projects')
  await tap('Options for ' + project.name)
  await button(sheet, 'Move to trash').waitFor()
  await tap('Close', sheet)
  console.log('Private owner can review the saved output and manage the project.')

  await roles('editor')
  await page.setViewportSize({ width: 1240, height: 820 })
  await page.goto(url + '/?start=post#canvas')
  await openVersions()
  await button(releases, 'Apply to this page · v2').waitFor()
  await hidden('Approve draft · v3')
  await fits(releases)
  await click(sheet, 'Close tools')
  await page.setViewportSize({ width: 360, height: 820 })
  await page.goto(url + '/#projects')
  await tap('Options for ' + project.name)
  await button(sheet, 'Open design').waitFor()
  await hidden('Move to trash')
  await tap('Close', sheet)
  await page.goto(url + '/#planner')
  await tap('Actions for ' + project.name)
  await visible('Waiting for an authorised approver.')
  await hidden('Review saved output', 'Approve delivery')
  await tap('Close', sheet)
  await choose('Channel', 'linkedin')
  await choose('Delivery status', 'scheduled')
  await visible('Lomé workshop')
  await choose('Display time zone', 'Asia/Tokyo')
  assert.equal(await page.locator('.ag-pick time').innerText(), '02:15')
  await tap('Actions for Lomé workshop')
  await sheet.getByText(/On this device.*17:15/).waitFor()
  await tap('Reschedule', sheet)
  await sheet.getByLabel(/New date and time in Africa/).fill('2038-09-20T17:30')
  await fits(sheet)
  await tap('Save time', sheet)
  await visible('New delivery time saved.')
  const next = (await row('future')).replacedBy
  assert.ok(next && next !== 'future')
  const moved = await row(next)
  assert.equal(moved.status, 'queued')
  assert.equal(moved.timeZone, 'Africa/Lome')
  assert.equal(moved.scheduledAt, '2038-09-20T17:30:00Z')
  assert.equal(moved.localTime, '2038-09-20T17:30')
  assert.equal(moved.channel, 'linkedin')
  await choose('Delivery status', 'scheduled')
  await tap('Actions for Lomé workshop')
  await tap('Cancel delivery', sheet)
  await tap('Confirm cancellation', sheet)
  await visible('Delivery cancelled.')
  assert.equal((await row(next)).status, 'cancelled')
  assert.equal((await row('manual')).status, 'manual')
  console.log('Editor saw device time, rescheduled and cancelled only the selected delivery.')

  await api('deliveries', {
    ...job,
    id: 'untouched',
    project: 'Next event',
    scheduledAt: '2038-09-21T09:00:00Z',
  })
  await roles('reviewer')
  const before = await rows()
  const unexpected = []
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname
    if (/^\/api\/(?:projects|project-sync|kits|media)/.test(path)) unexpected.push(path)
    if (path.startsWith('/api/deliveries') && r.method() !== 'GET' && !path.endsWith('/comments'))
      unexpected.push(path)
  })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await visible('Review access')
  await page.goto(url + '/?start=post#canvas')
  await visible('Review access')
  await visible('Open house')
  await hidden('New design', 'Schedule post', 'Publishing settings', 'Project options')
  assert.equal(await page.locator('.pe-board').count(), 0)
  for (const [width, height] of [
    [320, 650],
    [800, 380],
    [768, 1024],
    [1600, 900],
    [360, 820],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(() => document.fonts.status === 'loaded')
    await fits(page.locator('.agenda'))
    await fits(page.locator('.limited-workspace > main'))
    if (width === 360 && process.env.STUDIO_RESULTS) {
      await mkdir(process.env.STUDIO_RESULTS, { recursive: true })
      await page.screenshot({ path: join(process.env.STUDIO_RESULTS, 'reviewer-360.png') })
    }
  }
  await tap('Details for Open house')
  await button(sheet, 'Preview').waitFor()
  await hidden('Mark as posted', 'Reschedule', 'Cancel delivery', 'Open project', 'Caption', 'Image')
  await fits(sheet)
  await tap('Close', sheet)
  await choose('Delivery status', 'scheduled')
  await tap('Details for Next event')
  await button(sheet, 'Preview').waitFor()
  await hidden('Reschedule', 'Cancel delivery', 'Open project')
  await tap('Close', sheet)
  await choose('Delivery status', '')
  await page.getByLabel('Go to date').fill((await row('proof')).scheduledAt.slice(0, 10))
  await tap('Details for ' + project.name)
  await visible('Waiting for an authorised approver.')
  await hidden('Approve delivery', 'Review saved output', 'Cancel delivery', 'Open project')
  await tap('Comment on this delivery', sheet)
  await sheet.locator('textarea').fill('Check the workshop title')
  await tap('Save comment', sheet)
  await visible('Check the workshop title')
  const thread = await api('deliveries/proof/comments')
  assert.equal(thread.notes.length, 1)
  assert.equal(thread.notes[0].pageId, project.pages[1].id)
  assert.equal(thread.notes[0].atMs, Math.round(project.pages[0].duration * 1000))
  await tap('Close', sheet)
  await page.setViewportSize({ width: 800, height: 380 })
  await page.getByRole('link', { name: 'Shared with me' }).tap()
  await visible('Private reviews')
  await hidden('New design', 'Open project')
  assert.deepEqual(await rows(), before)
  assert.deepEqual(unexpected, [])
  console.log('Reviewer can comment on page 2 without requesting projects or altering jobs.')

  await roles('revoked')
  await page.reload()
  await visible('Workspace unavailable')
  assert.equal(await page.locator('.agenda, .pe-board, .shared-reviews').count(), 0)
  await tap('Account')
  await button(page, 'Sign out on this device').waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(unexpected, [])
  console.log('Revoked membership retains sign-out with no project or queue UI.')
} finally {
  await browser?.close()
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null) return
      const stopped = once(child, 'exit')
      child.kill('SIGINT')
      await stopped
    }),
  )
  await rm(home, { recursive: true, force: true })
}
