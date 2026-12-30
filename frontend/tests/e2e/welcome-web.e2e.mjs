import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const origin = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      locale: 'en-GB',
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(12000)
    let enabled = false,
      signed = false,
      starts = 0,
      release
    const gate = new Promise((resolve) => {
      release = resolve
    })
    const errors = []
    const unexpected = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', async (route) => {
      const r = route.request(),
        url = new URL(r.url())
      if (url.origin !== origin) {
        unexpected.push(url.origin)
        return route.abort()
      }
      const path = url.pathname
      if (!path.startsWith('/api/')) return route.continue()
      const reply = (json, status = 200) =>
        route.fulfill({
          status,
          json,
          headers: { 'X-Studio-Workspace': signed ? 'signed' : 'guest', 'Cache-Control': 'no-store' },
        })
      if (path === '/api/billing') {
        if (signed) await gate
        return reply({
          tier: 'free',
          configured: false,
          accountEnabled: enabled,
          signedIn: signed,
          ...(signed
            ? {
                accountId: 'b'.repeat(32),
                workspace: {
                  id: 'b'.repeat(32),
                  role: 'owner',
                  actions: ['projects.read', 'projects.write', 'assets.read'],
                },
              }
            : {}),
        })
      }
      if (path === '/api/account/google/status') return reply({ enabled, linked: signed, drive: false })
      if (path === '/api/account/google/start')
        return reply({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=fixture-' + ++starts })
      if (path === '/api/account/google/finish') {
        if (r.postDataJSON().code !== '10482037') return reply({}, 401)
        signed = true
        return reply({ signedIn: true })
      }
      if (path === '/api/kits') return reply({ brand: null, packs: [] })
      return reply([])
    })
    const btn = (name) => page.getByRole('button', { name, exact: true })
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(origin + '/#welcome')
    await page.locator('[data-welcome-state=guest]').waitFor()
    await shot('guest')
    await btn('Back to website').click()
    await page.locator('.launch-head').waitFor()
    enabled = true
    await page.goto(origin + '/?template#welcome/coral')
    await btn('Sign in with Google').waitFor()
    await page.locator('.wel-choice').getByText('Coral Noir').waitFor()
    await shot('web')
    await btn('Sign in with Google').click()
    await btn('Cancel').click()
    await page.locator('[data-welcome-state=web]').waitFor()
    await btn('Sign in with Google').click()
    assert.equal(starts, 2)
    const code = page.getByLabel('Google confirmation code')
    await code.fill('abc10')
    assert.ok(await btn('Finish sign-in').isDisabled())
    await code.fill('11111111')
    await btn('Finish sign-in').click()
    await page.locator('.google-code + [role=alert]').waitFor()
    assert.equal(await code.inputValue(), '')
    assert.equal(signed, false)
    await code.evaluate((input) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text', '1048 2037')
      input.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      )
    })
    await page.locator('.google-code + [role=alert]').waitFor({ state: 'hidden' })
    assert.equal(await code.inputValue(), '10482037')
    await shot('code')
    await btn('Finish sign-in').click()
    await page.locator('[data-welcome-state=signinbusy]').waitFor()
    await shot('signinbusy')
    release()
    await page.waitForURL(/#quick$/)
    await page.locator('.cg-card[aria-pressed=true]').first().waitFor()
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    await page.close()
  }
} finally {
  await browser.close()
}
