// Run with packaging/checks/acceptance.sh google-account against the loopback build.
// Only private fixtures are used. Never follow a real external navigation.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/google-account'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const button = (base, name) => base.getByRole('button', { name, exact: true })
const api = '/api/account/google/'
const code = '02735186'
const accountId = '1'.repeat(32)
const address = 'fixture@example.test'
const errors = []

async function fixture(signedIn, width) {
  const context = await browser.newContext({
    viewport: { width, height: 846 },
    isMobile: width < 500,
    hasTouch: width < 500,
    serviceWorkers: 'block',
    locale: 'en-GB',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(14000)
  page.on('pageerror', (err) => errors.push(err.message))
  const localPlan = await page.request.get(origin + '/api/billing')
  assert.ok(
    localPlan.ok() && !(await localPlan.json()).accountEnabled,
    'Use an isolated preview host with no account server.',
  )
  const calls = []
  let tier = 'free'
  const guest = 'private-guest-generation'
  const active = 'private-account-generation'
  const workspace = () => (signedIn ? active : guest)
  let linked = false,
    drive = false,
    pending = '',
    url = ''
  const status = () => ({
    accountEnabled: true,
    signedIn,
    configured: false,
    tier,
    deviceLimit: 3,
    ...(signedIn
      ? {
          accountId,
          email: address,
          devicesUsed: 1,
          workspace: {
            id: accountId,
            role: 'owner',
            actions: ['projects.read', 'projects.write', 'assets.read', 'assets.write'],
          },
        }
      : {}),
  })
  await context.route('**/*', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    if (u.origin !== origin) {
      if (url && u.href === url && req.isNavigationRequest()) {
        // The only external-looking URL is intercepted before any network I/O.
        return route.fulfill({
          contentType: 'text/html',
          body: '<title>Fixture</title><code>' + code + '</code>',
        })
      }
      errors.push('Unexpected external request')
      return route.abort()
    }
    const respond = (json, status = 200) =>
      route.fulfill({
        status,
        json,
        headers: { 'Cache-Control': 'no-store', 'X-Studio-Workspace': workspace() },
      })
    if (u.pathname === '/api/billing') return respond(status())
    if (u.pathname.startsWith('/api/drive')) {
      errors.push('Unexpected Drive file request')
      return route.abort()
    }
    if (!u.pathname.startsWith(api)) {
      // The fixture generation belongs only to the mocked account bridge.
      // Keep unrelated requests on the isolated offline preview server.
      const headers = req.headers()
      delete headers['x-studio-workspace']
      return route.continue({ headers })
    }
    try {
      assert.equal(req.headers()['x-studio-workspace'], workspace())
      assert.equal(req.headers().authorization, undefined, 'The webview never receives a bearer')
      assert.equal(u.search, '')
      const path = u.pathname.slice(api.length)
      if (path === 'status') {
        assert.equal(req.method(), 'GET')
        return respond({ enabled: true, linked, drive })
      }
      assert.equal(req.method(), 'POST')
      const body = req.postDataJSON()
      if (path === 'start') {
        const mode = !signedIn ? 'login' : !linked ? 'link' : 'drive'
        assert.deepEqual(body, { mode })
        assert.equal(pending, '')
        pending = mode
        calls.push(mode)
        const scopes =
          mode === 'drive' ? 'openid email https://www.googleapis.com/auth/drive.file' : 'openid email'
        url =
          'https://accounts.google.com/o/oauth2/v2/auth?' +
          new URLSearchParams({
            response_type: 'code',
            client_id: 'fixture.apps.googleusercontent.com',
            state: 'f'.repeat(64),
            redirect_uri: 'https://accounts.example.test/v1/google/callback',
            scope: scopes,
          })
        return respond({ url })
      }
      if (path === 'finish') {
        assert.ok(pending)
        if (body.code === '88888888' && pending !== 'login') {
          // A mismatched identity consumes the attempt. The browser flow
          // has to restart before the matching account can be chosen.
          const status = pending === 'drive' ? 403 : 409
          pending = url = ''
          return respond({ error: 'Choose the matching account.' }, status)
        }
        if (body.code === '99999999') {
          assert.deepEqual(body, { code: '99999999' })
          return respond({ error: 'Try again.' }, 401)
        }
        assert.deepEqual(body, { code }, 'Only the typed code may cross the UI boundary')
        const mode = pending
        pending = url = ''
        signedIn = linked = true
        drive = mode === 'drive'
        calls.push('finished-' + mode)
        return respond(mode === 'login' ? status() : { ok: true })
      }
      if (path === 'disconnect') {
        assert.ok(drive)
        assert.deepEqual(body, {})
        drive = false
        calls.push('disconnect')
        return respond({ ok: true })
      }
      assert.fail('Unexpected Google bridge route ' + path)
    } catch (error) {
      errors.push(error.message)
      return respond({ error: 'Unexpected request.' }, 400)
    }
  })
  const consent = async (mode, name) => {
    await button(page, name).click()
    const open = button(page, 'Open Google').or(page.getByRole('link', { name: 'Open Google', exact: true }))
    await open.waitFor()
    assert.equal(calls.at(-1), mode)
    assert.equal(drive, false)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    await page.screenshot({ path: out + '/' + mode + '.png' })
    const [popup] = await Promise.all([context.waitForEvent('page', { timeout: 8000 }), open.click()])
    await popup.locator('code').waitFor()
    assert.equal(await popup.locator('code').textContent(), code)
    assert.equal(await popup.evaluate(() => window.opener === null), true)
    await popup.close()
    const input = page.getByLabel('Google confirmation code', { exact: true })
    const finish = button(page, mode === 'login' ? 'Finish sign-in' : 'Confirm')
    await input.fill(code.slice(1))
    assert.equal(await finish.isDisabled(), true)
    if (mode === 'login') {
      await input.fill('99999999')
      await finish.click()
      await page.locator('.google-control [role=alert]').waitFor()
      assert.equal(calls.at(-1), 'login')
    }
    await input.fill(code)
    await finish.click()
    await input.waitFor({ state: 'hidden' })
    assert.equal(calls.at(-1), 'finished-' + mode)
    assert.equal(drive, mode === 'drive')
    assert.ok(
      !(await page.evaluate(
        (value) => JSON.stringify([localStorage, sessionStorage, location.href]).includes(value),
        code,
      )),
    )
  }
  async function changeTier(value) {
    tier = value
    await page.reload()
    await button(page.locator('.ws-settings'), 'Account').click()
    await page.locator('#active-plan').filter({ hasText: value === 'mini' ? 'Mini' : 'Free' }).waitFor()
  }
  return { context, page, calls, consent, changeTier }
}

try {
  const phone = await fixture(false, 360)
  await phone.page.goto(origin)
  await button(phone.page.locator('.launch-head'), 'Sign in').click()
  await button(phone.page, 'Sign in with Google').waitFor()
  assert.deepEqual(phone.calls, [])
  await phone.page.screenshot({ path: out + '/welcome.png' })
  await phone.consent('login', 'Sign in with Google')
  await phone.page.waitForURL(origin + '/#home')
  await phone.page.locator('.ss-home').waitFor()
  assert.deepEqual(phone.calls, ['login', 'finished-login'])
  await phone.context.close()

  const chosen = await fixture(false, 1366)
  await chosen.page.goto(origin + '/#landing/templates')
  await button(chosen.page,'Choose Coral Noir').click()
  await chosen.page.locator('.wel-choice').getByText('Coral Noir').waitFor()
  await button(chosen.page,'Sign in with Google').waitFor()
  await chosen.page.screenshot({ path: out + '/chosen.png' })
  await chosen.consent('login','Sign in with Google')
  await chosen.page.waitForURL(origin + '/#quick')
  await chosen.page.locator('.cg-card[aria-pressed=true]').filter({hasText:'Coral Noir'}).waitFor()
  assert.deepEqual(chosen.calls, ['login','finished-login'])
  await chosen.context.close()

  // Existing users start from an independent verified email session.
  const web = await fixture(true, 1366)
  await web.page.goto(origin + '/#settings')
  const settings = web.page.locator('.ws-settings')
  await button(settings, 'Account').click()
  await settings.getByText(address, { exact: true }).first().waitFor()
  assert.deepEqual(web.calls, [])
  const wrongAccount = async (action, expected) => {
    await button(web.page, action).click()
    await web.page.getByLabel('Google confirmation code').fill('88888888')
    await button(web.page, 'Confirm').click()
    await web.page.locator('.google-control [role=alert]').filter({ hasText: expected }).waitFor()
    await button(web.page, action).waitFor()
    assert.equal(await button(web.page, 'Open Google Drive').count(), 0)
  }
  await wrongAccount('Link Google account', /same verified email/)
  await web.consent('link', 'Link Google account')
  // Login and linking belong to Free. File access is a second permission,
  // requiring both the plan and Google consent.
  const connect = button(settings, 'Connect Google Drive')
  await connect.click()
  const lock = web.page.locator('dialog.sv-plan-lock[open]')
  await lock.getByText(/Mini, Max, Ultimate/).waitFor()
  assert.deepEqual(web.calls, ['link', 'link', 'finished-link'])
  await button(lock, 'Go back').click()
  await web.changeTier('mini')
  await wrongAccount('Connect Google Drive', /Google account linked to this Verso profile/)
  await web.consent('drive', 'Connect Google Drive')
  assert.deepEqual(web.calls, ['link', 'link', 'finished-link', 'drive', 'drive', 'finished-drive'])
  await button(web.page, 'Open Google Drive').waitFor()
  await web.page.screenshot({ path: out + '/connected.png' })
  // A Studio reload can still query a valid grant on the running account
  // service. Login and file consent must never start on their own.
  await web.page.reload()
  await button(settings, 'Account').click()
  await button(web.page, 'Open Google Drive').waitFor()
  assert.deepEqual(web.calls, ['link', 'link', 'finished-link', 'drive', 'drive', 'finished-drive'])
  // A downgrade leaves the user able to withdraw their previous consent.
  await web.changeTier('free')
  await button(settings, 'Disconnect Drive').waitFor()
  assert.equal(await button(settings, 'Sync now').count(), 0)
  await button(web.page, 'Disconnect Drive').click()
  await button(web.page, 'Confirm disconnect').click()
  await button(web.page, 'Connect Google Drive').waitFor()
  assert.equal(web.calls.at(-1), 'disconnect')
  await web.context.close()
  assert.deepEqual(errors, [])
  console.log(
    'Passed private Google onboarding, workspace handoff, separate link and Drive consent. No live calls.',
  )
} catch (error) {
  for (const context of browser.contexts()) {
    const page = context.pages()[0]
    if (!page) continue
    await page.screenshot({ path: out + '/failure.png' }).catch(() => {})
    console.log(
      (
        await page
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(-800),
    )
  }
  console.log(errors)
  throw error
} finally {
  await browser.close()
}
