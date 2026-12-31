// Hosted Google-only mode uses a web confirmation code, unlike the localGoogle
// native callback in installed-google.e2e.mjs. No provider request leaves here.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/web-google'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const accountId = '8'.repeat(32)
const email = 'writer@example.test'
const code = '06589124'
const prefix = '/api/account/google/'

async function check(phone) {
  const context = await browser.newContext({
    viewport: { width: phone ? 360 : 1366, height: 844 },
    isMobile: phone, hasTouch: phone, serviceWorkers: 'block', locale: 'en-GB',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const local = await page.request.get(root + '/api/billing')
  assert.ok(local.ok() && !(await local.json()).accountEnabled, 'Run with an isolated preview server')
  let signedIn = false, drive = false, pending = ''
  const errors = [], calls = []
  const generation = () => signedIn ? 'web-account' : 'web-guest'
  const report = () => ({
    accountEnabled: true, googleOnly: true, signedIn, sandbox: true,
    device: 'Web', configured: false, tier: signedIn ? 'mini' : 'free', deviceLimit: 3,
    ...(signedIn ? {
      accountId, email, devicesUsed: 1,
      workspace: { id: accountId, role: 'owner', actions: ['projects.read', 'projects.write', 'assets.read', 'assets.write'] },
    } : {}),
  })
  page.on('pageerror', error => errors.push(error.message))
  await context.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== root) {
      errors.push('Unexpected external navigation or provider request')
      return route.abort()
    }
    const reply = (json, status = 200) => route.fulfill({
      status, json, headers: { 'X-Studio-Workspace': generation(), 'Cache-Control': 'no-store' },
    })
    if (url.pathname === '/api/billing') return reply(report())
    if (!/^\/api\/(account|billing|drive)(\/|$)/.test(url.pathname)) {
      const headers = req.headers()
      delete headers['x-studio-workspace']
      return route.continue({ headers })
    }
    try {
      assert.equal(req.headers()['x-studio-workspace'], generation())
      assert.equal(req.headers().authorization, undefined)
      assert.equal(url.search, '')
      if (url.pathname === prefix + 'status') {
        assert.equal(req.method(), 'GET')
        return reply({ enabled: true, googleOnly: true, linked: signedIn, drive })
      }
      assert.equal(req.method(), 'POST')
      const body = req.postDataJSON()
      if (url.pathname === prefix + 'start') {
        pending = signedIn ? 'drive' : 'login'
        assert.deepEqual(body, { mode: pending })
        calls.push(pending)
        return reply({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=web-fixture' })
      }
      if (url.pathname === prefix + 'cancel') {
        assert.ok(pending)
        assert.deepEqual(body, {})
        pending = ''
        return reply({ok:true})
      }
      if (url.pathname === prefix + 'finish') {
        assert.ok(pending)
        assert.deepEqual(body, { code }, 'Hosted confirmation must contain only the typed code')
        const mode = pending
        pending = ''
        calls.push('confirmed-' + mode)
        signedIn = true
        drive = mode === 'drive'
        return reply(drive ? { ok: true } : report())
      }
      if (url.pathname === '/api/account/logout') {
        assert.ok(signedIn)
        assert.deepEqual(body, {})
        signedIn = drive = false
        calls.push('logout')
        // The old session is gone. The next bootstrap reads googleOnly again.
        return reply({ ...report(), googleOnly: undefined })
      }
      assert.fail('Unexpected account route ' + url.pathname)
    } catch (error) {
      errors.push(error.message)
      return reply({ error: 'Fixture error' }, 400)
    }
  })
  const welcome = page.locator('.wel-card')
  const settings = page.locator('.ws-settings')
  const account = page.locator('dialog.billing[open]')
  const signIn = scope => button(scope, 'Sign in with Google')
  const clean = async scope => {
    assert.equal(await scope.locator('input[type=email], .plan-current').count(), 0)
    assert.doesNotMatch(await scope.innerText(), /purchase email|account email|send sign-in code|subscription|compare plans|restore your plan|try a plan/i)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  const openSettings = async () => {
    await page.goto(root + '/#settings')
    await button(settings, 'Account').click()
  }
  const confirm = async (scope, mode) => {
    const input = scope.getByLabel('Google confirmation code')
    await input.waitFor()
    assert.equal(calls.at(-1), mode)
    assert.equal(await button(scope, 'Open Google').count(), 1)
    await clean(scope)
    await input.fill(code)
    await button(scope, mode === 'login' ? 'Finish sign-in' : 'Confirm').click()
  }
  const snap = name => page.screenshot({ path: out + '/' + name + (phone ? '-phone' : '-desktop') + '.png' })
  try {
    await page.goto(root)
    await button(page.locator('.launch-head'), 'Sign in').click()
    await signIn(welcome).waitFor()
    await clean(welcome)
    await snap('welcome')
    assert.deepEqual(calls, [])
    const guest = button(welcome, 'Continue on this device as a guest')
    if (phone) {
      await signIn(welcome).click()
      await welcome.getByLabel('Google confirmation code').waitFor()
      await guest.waitFor({state:'hidden'})
      await button(welcome, 'Cancel').click()
      await signIn(welcome).click()
      await confirm(welcome, 'login')
    } else {
      await guest.click()
      await openSettings()
      await signIn(settings).waitFor()
      await clean(settings)
      await button(page, 'Account menu').click()
      await button(page, 'Open account').click()
      await signIn(account).waitFor()
      await clean(account)
      await signIn(account).click()
      await confirm(account, 'login')
    }
    await page.waitForURL(root + '/#home')
    await page.locator('.ss-home').waitFor()
    assert.equal(calls.at(-1), 'confirmed-login')
    await openSettings()
    await settings.getByText(email, { exact: true }).first().waitFor()
    await button(settings, 'Connect Google Drive').waitFor()
    await clean(settings)
    assert.equal(await button(settings, 'Open Google Drive').count(), 0)
    assert.equal(await button(settings, 'Link Google account').count(), 0)
    await button(settings, 'Connect Google Drive').click()
    await confirm(settings, 'drive')
    await button(settings, 'Open Google Drive').waitFor()
    await snap('connected')
    if (phone) {
      await button(settings.getByRole('region', { name: 'Google account' }), 'Sign out').click()
    } else {
      await button(page, 'Account menu').click()
      await button(page, 'Open account').click()
      await clean(account)
      await button(account, 'Sign out on this device').click()
    }
    await page.locator('.sign-out-prompt').getByRole('button',{name:'Sign out',exact:true}).click()
    await button(page.locator('.launch-head'), 'Sign in').click()
    await signIn(welcome).waitFor()
    await clean(welcome)
    assert.deepEqual(calls, [...(phone ? ['login'] : []), 'login', 'confirmed-login', 'drive', 'confirmed-drive', 'logout'])
    assert.ok(!await page.evaluate(value => JSON.stringify([location.href, localStorage, sessionStorage]).includes(value), code))
    assert.deepEqual(errors, [])
  } catch (error) {
    console.error(errors, (await page.locator('body').innerText().catch(() => '')).slice(-700))
    await snap('failure').catch(() => {})
    throw error
  } finally {
    await context.close()
  }
}
try {
  await check(true)
  await check(false)
  console.log('Hosted Google-only guest access, web confirmation, Drive consent and logout passed without provider requests.')
} finally {
  await browser.close()
}
