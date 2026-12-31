import { googleHost, registerInstallation, completeGoogle } from '../fixtures/google-fixture.mjs'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const home = await mkdtemp(join(tmpdir(), 'studio-preferences-'))
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('STUDIO_')))
const children = []
const errors = []
const author = 'owner@example.test'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()

let browser

function build(name, ...args) {
  if (process.env.STUDIO_WORKSPACE_BINS)
    return join(process.env.STUDIO_WORKSPACE_BINS, name === 'studio' ? 'verso-server' : name)
  const bin = join(home, name + (process.platform === 'win32' ? '.exe' : ''))
  execFileSync('go', [...(name === 'accounts' ? ['test', '-c'] : ['build']), '-buildvcs=false', '-o', bin, ...args], { cwd: root, env })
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
  registerInstallation(url, origin)
  const config = origin
    ? { STUDIO_ACCOUNT_URL: origin }
    : googleHost
  const args = origin ? ['-port', port] : ['-listen', host]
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

// Two local installations. Use separate temporary profiles with the same
// simulated Google identity. Project transfer is deliberately disabled.
const out = process.env.STUDIO_RESULTS || 'test-results/preferences'
await mkdir(out, { recursive: true })
async function open(url, width) {
  const page = await browser.newPage({ viewport: { width, height: 850 }, timezoneId: 'Africa/Lome' })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  const api = url + '/api/'
  const billing = await page.request.get(api + 'billing')
  const headers = { 'X-Studio-Workspace': billing.headers()['x-studio-workspace'] }
  const blocked = await page.request.get(api + 'account/preferences', { headers })
  assert.equal(blocked.status(), 401)
  const start = await page.request.post(api + 'account/google/start', { headers, data: { mode: 'login' } })
  assert.equal(start.status(), 200)
  const code = await completeGoogle(url, (await start.json()).url, author)
  const r = await page.request.post(api + 'account/google/finish', { headers, data: { code } })
  assert.equal(r.status(), 200, await r.text())
  const plan = await r.json()
  assert.equal(plan.projectSync, false)
  headers['X-Studio-Workspace'] = r.headers()['x-studio-workspace']
  await page.goto(url + '/#settings')
  await click(page.locator('.ws-settings'), 'Preferences')
  await page.locator('.preference-sync').waitFor()
  return {
    page,
    current: async () => (await page.request.get(api + 'account/preferences', { headers })).json(),
  }
}
const sync = (page) => click(page, 'Sync preferences')
const saved = (page) => page.locator('.preference-sync [role=status]').waitFor()
try {
  const service = build('accounts', './internal/adapters/accounthost')
  const studio = build('studio', '-tags', 'server', '.')
  const origin = await launch(service, 'central')
  const [desktop, phone] = await Promise.all([
    launch(studio, 'desktop', origin),
    launch(studio, 'phone', origin),
  ])
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const { page: a, current } = await open(desktop, 1250)
  const { page: b } = await open(phone, 360)
  // Local writing data must survive a preferences sync without joining its
  // payload, even for another installation belonging to the same user.
  await click(a, 'Writing')
  await a.getByLabel('Dictionary word').fill('Vallora')
  await click(a, 'Add word')
  await a.getByLabel('Reusable point').fill('Internal copy.')
  await a.getByLabel('Source', { exact: true }).fill('Restricted source')
  await click(a, 'Approve point')
  await a.locator('.vs-writing').getByRole('checkbox').uncheck()
  await click(a, 'Preferences')
  const helpTitle = 'Which preferences sync?'
  await click(b, helpTitle)
  const help = b.getByRole('dialog', { name: helpTitle })
  await help.waitFor()
  assert.match(await help.innerText(), /avatar and app appearance stay on this device/)
  await b.keyboard.press('Escape')
  await help.waitFor({ state: 'hidden' })
  assert.equal(await button(b, helpTitle).evaluate((el) => el === document.activeElement), true)
  assert.deepEqual(await current(), { revision: 0 })
  await a.getByLabel('Default layout').selectOption('list')
  await sync(a)
  await saved(a)
  assert.equal((await current()).layout, 'list')
  assert.deepEqual(Object.keys(await current()).sort(), [
    'confirm',
    'displayName',
    'language',
    'layout',
    'revision',
    'samples',
    'sort',
    'zone',
  ])
  await sync(b)
  const online = 'Use synced settings'
  const local = 'Keep this device’s settings'
  await button(b, online).waitFor()
  assert.ok(await b.locator('.preference-sync').evaluate((n) => n.scrollWidth <= n.clientWidth + 2))
  await b.screenshot({ path: out + '/preferences-phone.png' })
  await click(b, online)
  await saved(b)
  assert.equal(await b.getByLabel('Default layout').inputValue(), 'list')
  await a.getByLabel('Default sort').selectOption('Oldest first')
  await sync(a)
  await a.waitForFunction(
    () => document.querySelector('.preference-sync')?.getAttribute('aria-busy') === 'false',
  )
  await saved(a)
  await b.getByLabel('Confirm trash').uncheck()
  await sync(b)
  await button(b, local).waitFor()
  assert.equal((await current()).confirm, true)
  await click(b, local)
  await saved(b)
  assert.equal((await current()).confirm, false)
  assert.equal((await current()).revision, 3)
  // The former examples switch is no longer shown. Exercise offline retry with the layout.
  await b.getByLabel('Default layout').selectOption('grid')
  await b.route('**/api/account/preferences', (route) => route.abort())
  await sync(b)
  await b.locator('.preference-sync [role=alert]').waitFor()
  assert.equal(await b.getByLabel('Default layout').inputValue(), 'grid')
  assert.equal((await current()).layout, 'list')
  await b.unroute('**/api/account/preferences')
  await sync(b)
  await saved(b)
  assert.equal((await current()).layout, 'grid')
  await click(b, 'Back to settings')
  await click(b, 'Writing')
  const checkEmpty = async page => {
    const pane = page.locator('.vs-writing')
    await pane.waitFor()
    assert.ok(await pane.getByRole('checkbox').isChecked())
    assert.equal(await pane.getByRole('listitem').count(), 0)
  }
  await checkEmpty(b)
  await click(a, 'Writing')
  await button(a, 'Forget vallora').waitFor()
  await button(a, 'Forget Internal copy.').waitFor()
  await click(a, 'Account')
  await click(a.locator('.ws-settings'), 'Manage account')
  await click(a, 'Sign out on this device')
  await Promise.all([a.waitForEvent('load'), a.locator('.sign-out-prompt').getByRole('button',{name:'Sign out',exact:true}).click()])
  await a.goto(desktop + '/#settings')
  await click(a, 'Writing')
  await checkEmpty(a)
  assert.deepEqual(errors, [])
  console.log(
    'Two devices, separate project sync switch, explicit conflict choices, guest exclusion and offline retry passed.',
  )
} catch (e) {
  for (const ctx of browser?.contexts() ?? [])
    for (const p of ctx.pages())
      console.error(
        (
          await p
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-830),
      )
  throw e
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
