// EW-057. Two accounts, separate local installations, a loopback account
// service and a temporary sign-in outbox. No email delivery or posting.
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
const home = await mkdtemp(join(tmpdir(), 'studio-private-review-'))
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('STUDIO_')))
const outbox = join(home, 'outbox')
const children = []
const errors = []
const reviewer = 'client@example.test'
const author = 'owner@example.test'
const title = 'Field notes'
const colours = ['#184535', '#B4492A']
const reviews = 'account/reviews'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const options = (page) => page.getByTitle('Project options').click()
let browser

function build(name, ...args) {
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
    hasTouch: width < 600,
    acceptDownloads: true,
  })
  page.setDefaultTimeout(20000)
  page.on('pageerror', (error) => errors.push(error.message))
  const originals = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/account/reviews/') && path.endsWith('/original')) originals.push(path)
  })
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
  const api = async (path, denied = false) => {
    const response = await page.request.get(url + '/api/' + path, { headers })
    if (path.startsWith(reviews)) assert.equal(response.headers()['cache-control'], 'no-store')
    if (denied) {
      assert.equal(response.status(), 404, 'A withheld or revoked item must look absent')
      assert.ok(!(await response.text()).includes('data:image/'))
      return
    }
    assert.equal(response.status(), 200, path)
    return response.json()
  }
  return { page, api, url, account: profile.accountId, originals }
}

async function design({ page, url, api }) {
  await page.goto(url + '/?start=post#canvas')
  await page.locator('.pe-board').waitFor()
  await options(page)
  await page.getByLabel('Project name', { exact: true }).fill(title)
  await click(page, 'Rename')
  for (const [index, colour] of colours.entries()) {
    if (index) await page.getByTitle('Duplicate page', { exact: true }).click()
    await click(page, 'Backgrounds')
    await page.getByLabel('Page colour hex').fill(colour)
    await click(page, 'Apply page colour')
    await click(page, 'Close tools')
  }
  await page.getByTitle('Page 1', { exact: true }).click()
  await options(page)
  await click(page, 'Sync project')
  await click(page, 'Enable sync')
  await page.getByText('Saved and synced', { exact: true }).waitFor()
  const [summary] = await api('projects')
  const project = await api('projects/' + summary.id)
  assert.equal(project.name, title)
  assert.deepEqual(
    project.pages.map((p) => p.fill),
    colours,
  )
  return project
}

async function invite(page, number) {
  await options(page)
  await click(page, 'Sync project')
  await click(page, 'Share selected pages')
  await page.getByText('Watermarks on shared images · Social Studio', {exact: true}).waitFor()
  await page.getByLabel('Reviewer email', { exact: true }).fill(reviewer)
  const duration = page.getByRole('combobox', { name: 'Access duration' })
  assert.equal(await duration.inputValue(), '24')
  await duration.selectOption('1')
  const check = (name) => page.getByRole('checkbox', { name, exact: true })
  assert.ok(await check('Share page 1').isChecked())
  assert.ok(!(await check('Allow download 1').isChecked()))
  assert.ok(!(await check('Share page 2').isChecked()))
  if (number === 2) {
    await check('Share page 2').check()
    await check('Share page 1').uncheck()
    assert.ok(!(await check('Allow download 2').isChecked()))
    await check('Allow download 2').check()
  }
  const start = Date.now()
  const sending = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/' + reviews))
  const [request] = await Promise.all([sending, click(page, 'Grant access')])
  const grant = request.postDataJSON()
  assert.equal((await request.response()).status(), 200)
  await page.getByText(/Review shared/).waitFor()
  assert.deepEqual(Object.keys(grant).sort(), ['hours', 'pages', 'project', 'recipient', 'revision'])
  assert.equal(grant.pages.length, 1)
  assert.equal(grant.hours, 1)
  assert.equal(grant.recipient, reviewer)
  assert.deepEqual(
    Object.keys(grant.pages[0]).sort(),
    number === 1 ? ['id', 'preview'] : ['id', 'original', 'preview'],
  )
  return { start, grant }
}

async function shared({ page, url }) {
  await page.goto(url + '/#projects')
  await click(page, 'Shared with me')
}

// The fixtures use solid, dark backgrounds. The bottom-right white badge
// should survive the account service's JPEG sanitisation at both resolutions.
async function checkSharedMark(page, src) {
  const bright = await page.evaluate(async src => {
    const img = new Image()
    img.src = src
    await img.decode()
    const cv = document.createElement('canvas')
    cv.width = 100
    cv.height = 22
    const ctx = cv.getContext('2d')
    const unit = Math.min(img.naturalWidth, img.naturalHeight) / 1000
    ctx.drawImage(img, img.naturalWidth - 205*unit, img.naturalHeight - 72*unit,
      174*unit, 44*unit, 0, 0, 100, 22)
    const pixels = ctx.getImageData(0, 0, 100, 22).data
    let count = 0
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 180 && pixels[i+1] > 180 && pixels[i+2] > 180) count++
    return count
  }, src)
  assert.ok(bright > 900, 'Missing Studio badge on the shared JPEG')
}

async function inspect(client, project, number, { start, grant: sent }) {
  const { page, api } = client
  const list = await api(reviews)
  assert.equal(list.length, 1)
  const [grant] = list
  const selected = project.pages[number - 1].id
  const other = project.pages[2 - number].id
  assert.deepEqual(Object.keys(grant).sort(), [
    'expiresAt',
    'id',
    'name',
    'owner',
    'pages',
    'project',
    'recipient',
    'revision',
  ])
  assert.equal(grant.project, project.id)
  assert.equal(grant.name, title)
  assert.equal(grant.recipient, reviewer)
  assert.equal(grant.owner, author)
  assert.ok(grant.revision > 0)
  assert.equal(grant.revision, sent.revision)
  const expires = Date.parse(grant.expiresAt)
  assert.ok(expires >= start + 3599000 && expires <= Date.now() + 3601000, 'One-hour grant')
  assert.equal(sent.pages[0].id, selected)
  assert.deepEqual(grant.pages, [{ id: selected, number, download: number === 2 }])
  const base = reviews + '/' + grant.id + '/'
  await api(base + other + '/preview', true)
  await api(base + other + '/original', true)
  const path = base + selected
  const { image } = await api(path + '/preview')
  assert.ok(image.startsWith('data:image/jpeg;base64,'))
  await checkSharedMark(page, image)
  // The account service re-encodes previews to strip embedded JPEG metadata.
  await page.getByRole('button', { name: new RegExp(title) }).click()
  const preview = page.getByRole('img', { name: 'Page ' + number, exact: true })
  await preview.waitFor()
  assert.ok((await preview.getAttribute('src')) === image, 'Shown preview differs from scoped output')
  // A swapped page number or an old cached preview should fail even if the
  // displayed label matches. Sample a corner clear of text and watermarks.
  const dialog = page.getByRole('dialog', { name: title })
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  const { pixel, size } = await preview.evaluate(async (img) => {
    await img.decode()
    const c = document.createElement('canvas').getContext('2d')
    c.drawImage(img, 0, 0)
    return {
      pixel: [...c.getImageData(3, 3, 1, 1).data],
      size: Math.max(img.naturalWidth, img.naturalHeight),
    }
  })
  assert.equal(size, 640)
  checkPixel(pixel, colours[number - 1])
  assert.equal(await page.getByRole('img', { name: 'Page ' + (3 - number) }).count(), 0)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  assert.deepEqual(client.originals, [])
  return { id: grant.id, path, preview }
}

function checkPixel(pixel, colour) {
  const rgb = colour
    .slice(1)
    .match(/../g)
    .map((v) => Number.parseInt(v, 16))
  assert.ok(rgb.every((value, index) => Math.abs(value - pixel[index]) < 8))
}

async function checkMemory(reader, scope) {
  const {page} = reader
  const checkbox = page.getByRole('checkbox',{name:/Keep previews in memory/})
  const close = () => click(page.getByRole('dialog',{name:title}), 'Close')
  const reopen = async () => {
    await click(page, 'Review ' + title)
    await scope.preview.waitFor()
  }
  let reads = 0
  page.on('request', req => {
    if (req.url().endsWith('/'+scope.path+'/preview')) ++reads
  })
  await close()
  assert.equal(await checkbox.isChecked(),false)
  await reopen()
  assert.equal(reads,1)
  await close()
  await checkbox.check()
  await reopen()
  assert.equal(reads,2)
  await close()
  const revalidated=page.waitForResponse(r=>r.url().endsWith('/api/'+reviews))
  await reopen()
  assert.equal((await revalidated).status(),200)
  assert.equal(reads,2)
  await close()
  // Deny the live grant check. A cached preview cannot be used offline.
  const list='**/api/'+reviews
  await page.route(list,route=>route.fulfill({status:403,json:{}}))
  await click(page, 'Review '+title)
  await page.getByRole('alert').filter({hasText:'Access unavailable'}).first().waitFor()
  await page.getByRole('dialog',{name:title}).waitFor({state:'detached'})
  assert.equal(await scope.preview.count(),0)
  assert.equal(reads,2)
  await page.unroute(list)
  await click(page,'Refresh reviews')
  await reopen()
  assert.equal(reads,3)
  await close()
  await checkbox.uncheck()
  await reopen()
  assert.equal(reads,4)
  console.log('Opt-in preview reuse, live grant check, permission loss, recovery and opt-out passed.')
}

async function revoke(owner, reader, scope) {
  await shared(owner)
  await click(owner.page, 'Revoke access')
  const decision = button(owner.page, 'Confirm revocation')
  await decision.click()
  await decision.waitFor({ state: 'hidden' })
  await reader.api(scope.path + '/preview', true)
  await reader.api(scope.path + '/original', true)
  const dialog = reader.page.getByRole('dialog', { name: title })
  await click((await dialog.isVisible()) ? dialog : reader.page, 'Refresh reviews')
  await scope.preview.waitFor({ state: 'detached' })
  await dialog.waitFor({ state: 'detached' })
  assert.deepEqual(await reader.api(reviews), [])
}

try {
  const service = build('accounts', './cmd/accounts')
  const studio = build('studio', '-tags', 'server', '.')
  const origin = await launch(service, 'central')
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const owner = await signIn(await launch(studio, 'owner', origin), author, 1366)
  const reader = await signIn(await launch(studio, 'reader', origin), reviewer, 360)
  assert.notEqual(owner.account, reader.account)
  const project = await design(owner)
  assert.deepEqual(await reader.api('projects'), [])
  const initial = await invite(owner.page, 1)
  await reader.page.clock.install()
  await shared(reader)
  const first = await inspect(reader, project, 1, initial)
  assert.equal(await reader.page.getByRole('button', { name: /^Download page/ }).count(), 0)
  await reader.api(first.path + '/original', true)
  await reader.api('projects/' + project.id, true)

  await checkMemory(reader,first)
  await revoke(owner, reader, first)
  await owner.page.goto(owner.url + '/?start=post#canvas')
  await owner.page.locator('.pe-board').waitFor()
  const replacement = await invite(owner.page, 2)
  await click(reader.page, 'Refresh reviews')
  const second = await inspect(reader, project, 2, replacement)
  assert.notEqual(first.id, second.id)
  await reader.api(first.path + '/preview', true)
  const [download] = await Promise.all([
    reader.page.waitForEvent('download'),
    click(reader.page, 'Download page 2'),
  ])
  const bytes = await readFile(await download.path())
  const original = await reader.api(second.path + '/original')
  assert.ok(original.image.startsWith('data:image/jpeg;base64,'))
  await checkSharedMark(reader.page, original.image)
  const { dimensions, pixel } = await reader.page.evaluate(async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const c = document.createElement('canvas').getContext('2d')
    c.drawImage(img, 0, 0)
    return { dimensions: [img.naturalWidth, img.naturalHeight], pixel: [...c.getImageData(3, 3, 1, 1).data] }
  }, original.image)
  assert.deepEqual(dimensions, [1080, 1350])
  checkPixel(pixel, colours[1])
  assert.ok(bytes.length > 0 && bytes.toString('base64') === original.image.split(',')[1])
  assert.deepEqual(reader.originals, ['/api/' + second.path + '/original'])
  assert.deepEqual(await reader.api('projects'), [])
  // Advance just the recipient's UI clock. The account service keeps its
  // real time, so revoke the download separately and check the server again.
  assert.ok(await second.preview.isVisible())
  await reader.page.clock.fastForward(61 * 60 * 1000)
  await reader.page.getByRole('dialog', { name: title }).waitFor({ state: 'detached' })
  await reader.page.getByRole('button', { name: 'Review ' + title }).waitFor({ state: 'detached' })
  assert.deepEqual(
    (await reader.api(reviews)).map((grant) => grant.id),
    [second.id],
  )
  await revoke(owner, reader, second)
  // Continue on a fresh view with the real clock for the sign-out check.
  await reader.page.close()
  const context = await browser.newContext({viewport:{width:360,height:820},hasTouch:true})
  reader.page = await context.newPage()
  reader.page.on('pageerror', error=>errors.push(error.message))
  assert.equal(
    (await readdir(outbox)).filter((f) => f.endsWith('.json')).length,
    2,
    'Only the two sign-in messages are expected',
  )
  await owner.page.goto(owner.url + '/?start=post#canvas')
  await owner.page.locator('.pe-board').waitFor()
  await invite(owner.page, 1)
  await shared(reader)
  const memory = reader.page.getByRole('checkbox',{name:/Keep previews in memory/})
  await memory.check()
  await click(reader.page,'Review '+title)
  const preview = reader.page.getByRole('img',{name:'Page 1',exact:true})
  await preview.waitFor()
  const settings = await reader.page.context().newPage()
  await settings.setViewportSize({width:1366,height:820})
  settings.on('pageerror',error=>errors.push(error.message))
  await settings.goto(reader.url + '/#settings')
  await click(settings.locator('.ws-settings'), 'Account')
  await click(settings.locator('.ws-settings'), 'Manage account')
  // The cross-tab notification first clears the preview cache. The next
  // request sees a stale workspace and reloads the signed-out guest profile.
  const guest = reader.page.waitForResponse(async r => r.url().endsWith('/api/billing') &&
    r.ok() && (await r.json().catch(() => null))?.signedIn === false)
  const [logout]=await Promise.all([
    settings.waitForResponse(r=>r.url().endsWith('/api/account/logout')),
    click(settings,'Sign out on this device'),
  ])
  assert.equal(logout.status(),200)
  await preview.waitFor({state:'detached'})
  await guest
  await reader.page.locator('.shared-reviews').waitFor({state:'detached'})
  await reader.page.locator('.ws-stage').first().waitFor()
  assert.equal(await memory.count(), 0)
  assert.equal(await button(reader.page, 'Review '+title).count(), 0)
  assert.equal(await reader.page.getByText(title, {exact:true}).count(), 0)
  assert.equal(await preview.count(), 0)
  assert.equal((await owner.api(reviews)).length,1)
  await shared(owner)
  await click(owner.page,'Revoke access')
  await click(owner.page,'Confirm revocation')
  await button(owner.page,'Confirm revocation').waitFor({state:'hidden'})
  assert.deepEqual(await owner.api(reviews),[])
  console.log('Signing out from another tab cleared the preview without changing the owner’s project.')
  assert.deepEqual(errors, [])
  console.log('Two private accounts, page-only preview, revoked links and explicit page 2 download passed.')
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
