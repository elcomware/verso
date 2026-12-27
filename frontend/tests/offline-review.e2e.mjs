// EW-083. Two isolated local Studio installations, one private loopback
// account service. Stop the service to exercise real pending device writes.
// No destination credentials, external traffic or posting.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../../', import.meta.url))
const home = await mkdtemp(join(tmpdir(), 'studio-review-'))
const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('STUDIO_')))
const outbox = join(home, 'outbox')
const email = 'reviewer@example.test'
const processes = []
const errors = []
let browser

function build(name, ...args) {
  const bin = join(home, name + (process.platform === 'win32' ? '.exe' : ''))
  execFileSync('go', ['build', '-buildvcs=false', '-o', bin, ...args], { cwd: root, env: clean })
  return bin
}

async function launch(bin, name, origin, reuse) {
  const socket = createServer()
  socket.listen(reuse || 0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise((resolve) => socket.close(resolve))
  const host = '127.0.0.1:' + port
  const url = 'http://' + host
  const env = origin
    ? { STUDIO_ACCOUNT_URL: origin }
    : { STUDIO_FREEMIUS_SANDBOX: 'true', STUDIO_ACCOUNTS_DEV_OUTBOX: outbox }
  const args = origin ? ['-port', String(port)] : ['-listen', host, '-project-sync']
  const server = spawn(bin, ['-data', join(home, name), ...args], {
    env: { ...clean, ...env },
    stdio: 'inherit',
  })
  processes.push(server)
  for (let n = 0; n < 120 && server.exitCode === null; n++) {
    if (await fetch(url + '/').catch(() => null)) return { server, port, url }
    await pause(50)
  }
  throw Error('Failed to start ' + name)
}

async function stop(server) {
  if (server.exitCode !== null || server.signalCode !== null) return
  const stopped = once(server, 'exit')
  server.kill('SIGINT')
  await stopped
}

const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const queue = (page) => page.locator('dialog.ew-planner')
const options = (page) => page.getByTitle('Project options').click()
async function open(client, width, signedIn = false) {
  const page = await browser.newPage({ viewport: { width, height: 820 }, hasTouch: width < 600 })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(client.url + (signedIn ? '/#canvas' : '/#settings'))
  if (!signedIn) {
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
  }
  const billing = await page.request.get(client.url + '/api/billing')
  const profile = await billing.json()
  assert.ok(profile.signedIn && profile.accountId)
  const headers = { 'x-studio-workspace': billing.headers()['x-studio-workspace'] }
  const api = async (path, data, status = 200) => {
    const response = await page.request.fetch(client.url + '/api/' + path, {
      method: data ? 'POST' : 'GET',
      data,
      headers,
    })
    assert.equal(response.status(), status, path)
    return response.json()
  }
  assert.ok((await api('channels')).every((c) => !c.connected))
  return { page, api, account: profile.accountId }
}

async function enable(page) {
  await options(page)
  await click(page, 'Sync project')
  const panel = page.getByRole('region', { name: 'Project storage' })
  await click(panel, 'Enable sync')
  await page.getByText('Saved and synced', { exact: true }).waitFor()
}

async function changeArtwork(page, pattern, expected) {
  await click(page, 'Backgrounds')
  await click(page, 'Soft')
  const write = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && r.url().includes('/api/projects/'),
  )
  await click(page, pattern)
  await click(page, 'Close tools')
  const response = await write
  assert.ok(response.ok())
  assert.equal(response.headers()['x-studio-sync'], expected)
}

// The editable canvas must survive sync untouched. The scheduled image adds
// a Studio badge, so compare both sides of the export boundary separately.
async function artwork(page) {
  return page.locator('.pe-board canvas[width="1080"]').first().evaluate(c => c.toDataURL('image/jpeg', 0.9))
}

async function checkBadge(page, source, scheduled) {
  const delta = await page.evaluate(async ([before, after]) => {
    async function decode(src) {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const c = canvas.getContext('2d')
      c.drawImage(img, 0, 0)
      return c.getImageData(0, 0, canvas.width, canvas.height)
    }
    const [a,b] = await Promise.all([decode(before), decode(after)])
    if (a.width !== b.width || a.height !== b.height) throw Error('Scheduled dimensions changed')
    let badge = 0, outside = 0
    for (let i = 0; i < a.data.length; i += 4) {
      if (a.data[i] === b.data[i] && a.data[i+1] === b.data[i+1] && a.data[i+2] === b.data[i+2]) continue
      const x = (i / 4) % a.width, y = Math.floor(i / 4 / a.width)
      if (x >= a.width - 320 && y >= a.height - 128) badge++
      else outside++
    }
    return {badge, outside}
  }, [source, scheduled])
  assert.equal(delta.outside, 0, 'The image changed outside the badge corner')
  assert.ok(delta.badge > 1000, 'Scheduled JPEG must include the Studio badge')
}

async function preview(page) {
  await options(page)
  await click(page, 'Schedule post')
  const url = await queue(page).locator('.ep-poster img').getAttribute('src')
  assert.ok(url.startsWith('data:image/jpeg;base64,'))
  return url
}

async function requestReview(client, project, expected) {
  const { page, api } = client
  const canvas = await artwork(page)
  const image = await preview(page)
  await checkBadge(page, canvas, image)
  if (expected) assert.ok(image === expected, 'A synced approved preview must match between devices')
  const dialog = queue(page)
  await click(dialog, 'LinkedIn')
  await dialog.getByLabel('Require named approval before delivery').check()
  await click(dialog, 'Prepare for review')
  const row = dialog
    .getByRole('article')
    .filter({ hasText: 'Needs approval' })
    .filter({
      has: page.getByText(project.name, { exact: true }),
    })
  await row.waitFor()
  const pending = (await api('deliveries')).filter(
    (d) => d.status === 'awaiting' && d.approval.projectId === project.id,
  )
  assert.equal(pending.length, 1)
  const [job] = pending
  assert.equal(job.auto, false)
  assert.equal(job.approval.projectId, project.id)
  assert.equal(job.approval.revision, project.revision)
  assert.equal(job.approval.pageId, project.pages[0].id)
  assert.equal(job.approval.channel, 'linkedin')
  assert.equal(job.approval.approver, undefined)
  assert.equal((await api('deliveries/due')).due, 0)
  await click(row, 'Review saved output')
  const proof = row.locator('.delivery-approval')
  assert.ok((await proof.locator('img').getAttribute('src')) === image, 'Review must show the exact JPEG')
  assert.ok(await proof.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  return { image, job, proof, canvas }
}

async function approve(client, review, name) {
  const { page, api } = client
  await review.proof.getByLabel('Your name').fill(name)
  await review.proof.getByRole('checkbox').check()
  await click(review.proof, 'Approve delivery')
  await queue(page)
    .getByText('Local approval by ' + name, { exact: false })
    .waitFor()
  assert.equal((await api('deliveries/due')).due, 1)
  await click(queue(page), 'Close planner')
}

try {
  const service = build('accounts', './cmd/accounts')
  const studio = build('studio', '-tags', 'server', '.')
  const central = await launch(service, 'central')
  const mobile = await launch(studio, 'phone', central.url)
  const laptop = await launch(studio, 'desktop', central.url)
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const phone = await open(mobile, 360)
  const desktop = await open(laptop, 1366)
  assert.equal(phone.account, desktop.account)
  await phone.page.goto(mobile.url + '/?start=post#canvas')
  await phone.page.locator('.pe-board').waitFor()
  await enable(phone.page)
  const [summary] = await phone.api('projects')
  const path = 'projects/' + summary.id
  const original = await phone.api(path)
  const first = await requestReview(phone, original)
  await approve(phone, first, 'Ana')
  assert.equal((await desktop.api('projects')).length, 1)
  await desktop.page.goto(laptop.url + '/?start=post#canvas')
  await desktop.page.locator('.pe-board').waitFor()
  assert.deepEqual((await desktop.api(path)).pages, original.pages)

  // Keep the local editor running without its account service. Capture
  // the actual page pixels before shutting down the phone installation.
  const role = (value) => execFileSync(service,
    ['-data', join(home, 'central'), '-workspace-account', phone.account, '-workspace-role', value],
    { env: clean })
  role('editor')
  assert.equal((await phone.api('billing')).workspace.role, 'editor')
  await stop(central.server)
  await changeArtwork(phone.page, 'Petal', 'pending')
  const offline = await phone.api(path)
  assert.equal(offline.pages[0].style, 17)
  assert.ok(offline.revision > original.revision)
  assert.equal((await phone.api('project-sync/' + original.id)).state, 'pending')
  const [held] = await phone.api('deliveries')
  assert.equal(held.status, 'held')
  assert.ok(held.approval.invalidatedAt)
  assert.equal((await phone.api('deliveries/due')).due, 0)
  const checkOffline = async ({page, api}) => {
    await page.locator('.pe-board').waitFor()
    const profile = await api('billing')
    assert.equal(profile.workspace.role, 'editor')
    assert.equal(profile.projectSync, false)
    assert.equal((await api('project-sync/' + original.id)).state, 'pending')
    await options(page)
    const panel = page.getByRole('dialog', {name: 'Project options'})
    await panel.getByText('Saved locally · Sync pending', {exact: true}).waitFor()
    for (const name of ['Schedule post', 'Sync project', 'Upload', 'Enable sync']) {
      assert.equal(await button(panel, name).count(), 0, name)
    }
    await click(panel, 'Close')
    assert.deepEqual((await api(path)).pages, offline.pages)
    return artwork(page)
  }
  const pixels = await checkOffline(phone)
  assert.ok(pixels !== first.canvas)
  await phone.page.close()
  await stop(mobile.server)
  const restarted = await launch(studio, 'phone', central.url)
  const offlinePhone = await open(restarted, 360, true)
  assert.equal(await checkOffline(offlinePhone), pixels)
  await offlinePhone.page.close()
  await stop(restarted.server)

  // The other installation publishes only a document revision to the
  // private account service while the phone is still disconnected.
  await launch(service, 'central', undefined, central.port)
  role('owner')
  await changeArtwork(desktop.page, 'Halo', 'synced')
  const accountCopy = await desktop.api(path)
  assert.equal(accountCopy.pages[0].style, 15)
  const desktopImage = await preview(desktop.page)
  assert.ok((await artwork(desktop.page)) !== pixels && desktopImage !== first.image)
  await click(queue(desktop.page), 'Close planner')
  const resumed = await open(await launch(studio, 'phone', central.url), 360, true)
  const { page, api } = resumed
  assert.equal(resumed.account, phone.account)
  await page.locator('.pe-board').waitFor()
  assert.equal((await api('project-sync/' + original.id)).state, 'conflict')
  await options(page)
  await click(page, 'Sync project')
  await click(page, 'Compare versions')
  const versions = page.getByRole('region', { name: 'Version history' })
  const previews = versions.locator('canvas[data-rendered]')
  await previews.nth(1).waitFor()
  assert.ok(await previews.evaluateAll(([a, b]) => a.toDataURL() !== b.toDataURL()))
  assert.ok(await versions.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await click(versions, 'Keep both')
  await versions.waitFor({ state: 'hidden' })
  const projects = await api('projects')
  assert.equal(projects.length, 2)
  const branch = projects.find((p) => p.id !== original.id)
  const local = await api('projects/' + branch.id)
  assert.deepEqual(local.pages, offline.pages)
  const latest = await api(path)
  assert.deepEqual(latest.pages, accountCopy.pages)
  assert.ok(latest.revision > offline.revision)
  assert.equal((await api('project-sync/' + branch.id)).enabled, false)
  assert.equal((await desktop.api('projects')).length, 1)

  // The current account revision and the offline branch both need fresh
  // decisions. The first one retains the original project and page IDs.
  const replaced = await requestReview(resumed, latest, desktopImage)
  assert.equal(replaced.job.approval.projectId, first.job.approval.projectId)
  assert.equal(replaced.job.approval.pageId, first.job.approval.pageId)
  await click(queue(page), 'Close planner')

  // Keep both gives the phone draft its own ID without sharing it. Opt in
  // separately and verify the desktop gets those editable layers.
  await page.goto(new URL('/#projects', page.url()).href)
  await page.getByText(branch.name, { exact: true }).first().click()
  await page.locator('.pe-board').waitFor()
  await enable(page)
  await desktop.api('projects')
  assert.deepEqual((await desktop.api('projects/' + branch.id)).pages, offline.pages)
  const second = await requestReview(resumed, local)
  assert.ok(second.canvas === pixels, 'Reconnected draft must render the offline pixels')
  const jobs = [first.job, replaced.job, second.job]
  assert.equal(new Set(jobs.map((job) => job.approval.fingerprint)).size, 3)
  const stale = { approver: 'Ana', reviewed: true, fingerprint: first.job.approval.fingerprint }
  for (const job of jobs) await api('deliveries/' + job.id + '/approve', stale, 409)
  assert.equal((await api('deliveries/due')).due, 0)
  const old = queue(page).getByRole('article').filter({ hasText: 'On hold' })
  await old.getByText(/Local approval by Ana/).waitFor()
  assert.equal(await button(old, 'Image').count(), 0)
  await approve(resumed, second, 'Lou')
  const rows = await api('deliveries')
  assert.equal(rows.find((d) => d.id === first.job.id).status, 'held')
  assert.equal(rows.find((d) => d.id === replaced.job.id).status, 'awaiting')
  const fresh = rows.find((d) => d.id === second.job.id)
  assert.equal(fresh.status, 'manual')
  assert.equal(fresh.approval.approver, 'Lou')
  assert.ok((await api('deliveries/' + fresh.id + '/media')).image === second.image, 'Stored JPEG must match the exact watermarked review')
  assert.deepEqual(await desktop.api('deliveries'), [])
  assert.deepEqual(errors, [])
  console.log(
    'Offline phone edit, restart, desktop conflict, both projects, stale approval refusal and fresh JPEG review passed.',
  )
} finally {
  await browser?.close()
  await Promise.all(processes.map(stop))
  await rm(home, { recursive: true, force: true })
}
