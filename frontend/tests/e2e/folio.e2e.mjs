// Run through packaging/checks/acceptance.sh with a fresh local workspace.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/'
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const [width, height] of [
    [1480, 960],
    [1366, 768],
    [390, 844],
    [320, 680],
  ]) {
    for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width, height },
        colorScheme,
        serviceWorkers: 'block',
      })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.addInitScript(
        (lang) => localStorage.setItem('social-studio.account-language', lang),
        width === 320 ? 'fr' : 'en',
      )
      await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
      for (const [route, selector] of [
        ['welcome', '.wel-form'],
        ['home', '.folio-home'],
      ]) {
        await page.goto(url + '#' + route)
        if (route === 'home') await page.reload()
        await page.locator(selector).waitFor()
        if (route === 'home') {
          await page.locator('.ag-start').waitFor()
          assert.equal(await page.locator('.home-tile img').count(), 4)
        }
        await page.evaluate(async () => {
          await document.fonts.ready
          await Promise.all([...document.images].map((i) => i.decode()))
        })
        assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
        assert.ok(await page.locator(selector).evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
        await page.screenshot({ path: out + '/' + route + '-' + colorScheme + width + '.png' })
        if (route === 'welcome') {
          await page.locator('.wel-local-start').click()
          await page.locator('.wel-local input').waitFor()
          await page.screenshot({ path: out + '/profile-' + colorScheme + width + '.png' })
        }
      }
      assert.deepEqual(errors, [])
      await page.close()
    }
  }
  const page = await browser.newPage({ serviceWorkers: 'block' })
  await page.goto(url + '#home')
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && r.url().includes('/api/projects/'),
  )
  await page.locator('.home-tile').first().click()
  const response = await saved
  assert.ok(response.ok(), await response.text())
  await page.locator('.pe-board canvas').first().waitFor()
  await page.goto(url + '#home')
  await page.reload()
  await page.locator('.home-record').first().waitFor()
  await page.locator('.home-record .home-tile').first().click()
  await page.locator('.pe-board canvas').first().waitFor()
  console.log('Login, local profile, Home, poster copy and reopen passed')
} finally {
  await browser.close()
}
