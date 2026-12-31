// Exercise both installed callback shapes without opening a real account,
// launching a native client, or contacting Google.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/installed-google'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const prefix = '/api/account/google/'
const profile = { id: '5'.repeat(32), email: 'designer@example.test' }
const errors = []

async function check(mobile) {
  const context = await browser.newContext({
    viewport: { width: mobile ? 360 : 1366, height: 844 },
    isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', locale: 'en-GB',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const fixture = await page.request.get(root + '/api/billing')
  assert.ok(fixture.ok() && !(await fixture.json()).accountEnabled)
  page.on('pageerror', (err) => errors.push(err.message))
  const button = (label) => page.getByRole('button', { name: label, exact: true })
  const google = page.locator('.google-control')
  const snap = (name) => page.screenshot({ path: out + '/' + name + '-' + (mobile ? 'phone' : 'desktop') + '.png' })
  const generation = () => linked ? 'local-profile-generation' : 'local-guest-generation'
  const plan = () => ({
    localGoogle: true, accountEnabled: false, signedIn: false, tier: 'mini', configured: true, activated: true,
    device: mobile ? 'android' : 'linux', ...(linked ? { localProfile: profile } : {}),
  })
  let linked = false, drive = false, wrongAccount = true, pending = '', polls = 0, popups = 0
  const calls = []
  await context.addInitScript(({id, origin}) => {
    if (location.origin !== origin) return
    localStorage.setItem('social-studio.device.profile', '"Guest designer"')
    localStorage.setItem('social-studio.device.google.' + id + '.profile', '"Local designer"')
  }, {id: profile.id, origin: root})
  await context.route('**/*', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    const respond = (json, status = 200) => route.fulfill({
      json, status, headers: { 'X-Studio-Workspace': generation(), 'Cache-Control': 'no-store' },
    })
    try {
      if (u.origin !== root) {
        assert.equal(mobile, false)
        assert.equal(u.origin, 'https://accounts.google.com')
        assert.equal(u.pathname, '/o/oauth2/v2/auth')
        assert.equal(req.isNavigationRequest(), true)
        assert.equal(u.searchParams.get('state'), 'fixture-state')
        popups++
        return route.fulfill({ contentType: 'text/html', body: '<title>Simulated consent</title>' })
      }
      if (u.pathname === '/api/billing') return respond(plan())
      if (!u.pathname.startsWith('/api/account/')) {
        const headers = req.headers()
        delete headers['x-studio-workspace']
        return route.continue({ headers })
      }
      assert.equal(req.headers()['x-studio-workspace'], generation())
      assert.equal(req.headers().authorization, undefined)
      assert.equal(u.search, '')
      if (u.pathname === prefix + 'status') {
        assert.equal(req.method(), 'GET')
        return respond({ local: true, enabled: true, linked, drive })
      }
      assert.equal(req.method(), 'POST')
      const body = req.postDataJSON()
      if (u.pathname === prefix + 'start') {
        assert.equal(pending, '')
        assert.deepEqual(body, { mode: linked ? 'drive' : 'login' })
        pending = body.mode
        polls = 0
        calls.push(pending)
        return respond({ native: mobile, url: mobile ? '' :
          'https://accounts.google.com/o/oauth2/v2/auth?state=fixture-state' })
      }
      assert.deepEqual(body, {}, 'no code, token or identity may come from the webview')
      if (u.pathname === prefix + 'cancel') {
        pending = ''
        calls.push('cancel')
        return respond({ ok: true })
      }
      if (u.pathname === prefix + 'finish') {
        assert.ok(pending)
        if (polls++ === 0 || calls.length === 1) return respond({ pending: true }, 202)
        const mode = pending
        pending = ''
        if (mode === 'login') {
          linked = true
          calls.push('signed-in')
          return respond(plan())
        }
        if (wrongAccount) {
          wrongAccount = false
          calls.push('mismatch')
          return respond({ error: 'wrong profile' }, 403)
        }
        drive = true
        calls.push('connected')
        return respond({ ok: true })
      }
      if (u.pathname === prefix + 'disconnect') {
        assert.ok(drive)
        drive = false
        calls.push('disconnect')
        return respond({ ok: true })
      }
      if (u.pathname === '/api/account/logout') {
        assert.ok(linked)
        linked = drive = false
        calls.push('logout')
        return respond(plan())
      }
      assert.fail('Unexpected account operation ' + u.pathname)
    } catch (error) {
      errors.push(error.message)
      return respond({ error: 'fixture error' }, 400)
    }
  })
  const settings = async () => {
    await page.goto(root + '/#settings')
    await page.reload()
    await page.locator('.ws-settings').getByRole('button', { name: 'Account', exact: true }).click()
  }
  try {
    await page.goto(root)
    await button('Sign in with Google').waitFor()
    assert.deepEqual(calls, [])
    assert.equal(await page.locator('.wel-form input').count(), 0)
    await snap('welcome')
    await button('Sign in with Google').click()
    await button('Cancel').waitFor()
    assert.equal(await google.locator('input').count(), 0)
    assert.equal(await button('Open Google').count(), mobile ? 0 : 1)
    await button('Continue on this device as a guest').waitFor({state:'hidden'})
    await snap('consent')
    await button('Cancel').click()
    await button('Sign in with Google').waitFor()
    await button('Continue on this device as a guest').click()
    await settings()
    await page.locator('.ws-identity').getByText('Guest designer', { exact: true }).waitFor()
    await button('Sign in with Google').click()
    // A sign-in started from Settings returns to Account, ready for
    // optional Drive consent. The callback itself never initiates a transfer.
    await button('Connect Google Drive').waitFor()
    assert.equal(new URL(page.url()).hash, '#settings')
    await google.getByText(profile.email, { exact: true }).waitFor()
    await page.locator('.ws-identity').getByText('Local designer', { exact: true }).waitFor()
    assert.equal(await page.locator('.ws-identity').getByText('Guest designer').count(), 0)
    assert.equal(await button('Open Google Drive').count(), 0)
    assert.deepEqual(calls, ['login', 'cancel', 'login', 'signed-in'])
    await button('Connect Google Drive').click()
    await google.getByRole('alert').filter({ hasText: /same Google account/ }).waitFor()
    assert.equal(await button('Open Google Drive').count(), 0)
    await button('Connect Google Drive').click()
    await button('Open Google Drive').waitFor()
    await snap('connected')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await button('Disconnect Drive').click()
    await button('Confirm disconnect').click()
    await button('Connect Google Drive').waitFor()
    await google.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.locator('.sign-out-prompt').getByRole('button',{name:'Sign out',exact:true}).click()
    await button('Continue on this device as a guest').waitFor()
    await button('Continue on this device as a guest').click()
    await settings()
    await page.locator('.ws-identity').getByText('Guest designer', { exact: true }).waitFor()
    assert.equal(await google.getByText(profile.email).count(), 0)
    assert.deepEqual(calls.slice(4), ['drive', 'mismatch', 'drive', 'connected', 'disconnect', 'logout'])
    assert.equal(popups, mobile ? 0 : 4)
    assert.ok(!await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]).includes('fixture-state')))
  } catch (err) {
    console.error(errors, (await page.locator('body').innerText()).slice(-1000))
    await snap('failure').catch(() => {})
    throw err
  } finally {
    await context.close()
  }
}
try {
  await check(true)
  await check(false)
  assert.deepEqual(errors, [])
  console.log('Installed sign-in, cancellation, Google Drive consent, guest isolation and logout passed with simulated native and browser callbacks.')
} finally {
  await browser.close()
}
