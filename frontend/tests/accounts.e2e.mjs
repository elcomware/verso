// Run after the frontend build. This launches two isolated Studio installations
// and one real account service. Only a private test outbox receives the codes.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../../', import.meta.url))
const home = await mkdtemp(join(tmpdir(), 'studio-accounts-'))
const outbox = join(home, 'outbox')
const address = 'creator@example.test'
const children = []
const errors = []
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('STUDIO_')))
const header = 'x-studio-workspace'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const plan = (page) => page.getByTitle('Studio plan', { exact: true }).first().click()

function build(name, ...args) {
  const bin = join(home, name + (process.platform === 'win32' ? '.exe' : ''))
  execFileSync('go', ['build', '-o', bin, ...args], { cwd: root, env: clean })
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
  const env = origin
    ? { STUDIO_ACCOUNT_URL: origin }
    : { STUDIO_FREEMIUS_SANDBOX: 'true', STUDIO_ACCOUNTS_DEV_OUTBOX: outbox }
  const listener = origin ? ['-port', port] : ['-listen', host]
  const server = spawn(bin, ['-data', join(home, name), ...listener], {
    env: { ...clean, ...env }, stdio: 'inherit',
  })
  children.push(server)
  for (let n = 0; n < 100 && server.exitCode === null; n++) {
    const response = await fetch(url + '/').catch(() => null)
    if (response) return url
    await pause(50)
  }
  throw Error('Could not start the ' + name + ' process.')
}

async function open(url, width = 1360) {
  const page = await browser.newPage({ viewport: { width, height: 850 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  const requests = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/api/')) requests.push([path, req.headers()[header]])
  })
  await page.goto(url)
  await plan(page)
  await page.getByLabel('Account email').waitFor()
  assert.deepEqual(requests[0], ['/api/billing', undefined])
  const generation = requests[1]?.[1]
  assert.ok(generation)
  assert.ok(requests.slice(1).every(([, id]) => id === generation))
  return page
}

async function signIn(page) {
  const old = new Set(await readdir(outbox))
  await page.getByLabel('Account email').fill(address)
  await button(page, 'Send sign-in code').click()
  const otp = page.getByLabel('8-digit code')
  await otp.waitFor()
  const files = (await readdir(outbox)).filter((file) => file.endsWith('.json') && !old.has(file))
  assert.equal(files.length, 1)
  const message = JSON.parse(await readFile(join(outbox, files[0]), 'utf8'))
  assert.equal(message.email, address)
  assert.match(message.code, /^\d{8}$/)
  await otp.fill(message.code)
  await Promise.all([page.waitForEvent('load'), button(page, 'Sign in').click()])
  await plan(page)
  await page.getByText(address, { exact: true }).waitFor()
  assert.equal(await page.locator('.billing input[type=password]').count(), 0)
  const response = await page.request.get(new URL('/api/billing', page.url()).href)
  const status = await response.json()
  assert.equal(status.signedIn, true)
  assert.ok(status.accountId)
  assert.equal(status.tier, 'free')
  assert.equal(status.token, undefined)
  return status.accountId
}

let browser
try {
  const accounts = build('accounts', './cmd/accounts')
  const studio = build('studio', '-tags', 'server', '.')
  const origin = await launch(accounts, 'central')
  const first = await launch(studio, 'first', origin)
  const second = await launch(studio, 'second', origin)
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const desktop = await open(first)
  const other = await open(second, 390)
  const account = await signIn(desktop)
  assert.equal(await signIn(other), account)
  // Another tab on this installation stays pinned to the preceding generation.
  const stale = await browser.newPage()
  stale.setDefaultTimeout(12000)
  await stale.goto(first)
  await plan(stale)
  await stale.getByText(address, { exact: true }).waitFor()
  await Promise.all([desktop.waitForEvent('load'), button(desktop, 'Sign out on this device').click()])
  await plan(desktop)
  await desktop.getByLabel('Account email').waitFor()
  await Promise.all([
    stale.waitForResponse((r) => r.url() === first + '/api/billing' && r.status() === 409),
    stale.waitForEvent('load'),
    button(stale, 'Refresh plan').click(),
  ])
  await plan(stale)
  await stale.getByLabel('Account email').waitFor()
  await button(other, 'Refresh plan').click()
  const signedIn = await (await other.request.get(second + '/api/billing')).json()
  assert.equal(signedIn.accountId, account)
  assert.equal(signedIn.signedIn, true)
  assert.deepEqual(errors, [])
  console.log('Two local clients, one account, separate sign-out and stale-tab recovery passed.')
} finally {
  await browser?.close()
  await Promise.all(children.map(async (server) => {
    if (server.exitCode !== null || server.signalCode !== null) return
    const stopped = once(server, 'exit')
    server.kill('SIGINT')
    await stopped
  }))
  await rm(home, { recursive: true, force: true })
}
