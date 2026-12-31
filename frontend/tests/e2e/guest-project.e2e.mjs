// A disposable loopback workspace with real project persistence and no identity provider.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/'
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({ colorScheme, serviceWorkers: 'block' })
    page.setDefaultTimeout(9000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', r => r.request().url().startsWith(root) ? r.continue() : r.abort())
    const click = name => page.getByRole('button', { name, exact: true }).click()
    const recent = page.locator('.home-record .home-tile').first()
    const layers = page.locator('.hit')
    await page.goto(root + '#welcome')
    await page.locator('.wel-guest').click()
    const method = colorScheme === 'light' ? 'PUT' : 'GET'
    const first = page.waitForResponse(r => r.request().method() === method && /\/api\/projects\/[^/]+$/.test(r.url()))
    await page.locator('.home-tile').first().click()
    const saved = await first
    assert.ok(saved.ok())
    await layers.first().waitFor({state:'attached'})
    const count = await layers.count()
    const update = page.waitForResponse(r => r.request().method() === 'PUT' && r.url() === saved.url())
    await page.locator('.hit:not(.frozen)').last().click()
    await page.keyboard.press('Delete')
    await page.waitForFunction(n => document.querySelectorAll('.hit').length === n - 1, count)
    assert.ok((await update).ok())
    await page.goto(root + '#home')
    await page.reload()
    await recent.waitFor()
    await click('Account menu')
    await click('Back to start')
    await click('Return to workspace')
    await recent.waitFor()
    await click('Account menu')
    await click('Back to start')
    await click('Leave without naming')
    await page.waitForURL(/#(landing|welcome)$/)
    await page.goto(root + '#welcome')
    await page.locator('.wel-guest').click()
    await recent.waitFor()
    await click('Account menu')
    await click('Save to a profile')
    await page.getByRole('dialog').getByRole('button', {name:'Save to a profile'}).click()
    await page.getByLabel('Display name', {exact:true}).fill('Studio')
    await click('Save and continue')
    await page.getByRole('dialog').waitFor({state:'hidden'})
    await page.goto(root + '#welcome')
    await page.reload()
    await click('Continue with local profile · Studio')
    const read = page.waitForResponse(r => r.request().method() === 'GET' && r.url() === saved.url())
    await recent.click()
    assert.ok((await read).ok())
    await page.waitForFunction(n => document.querySelectorAll('.hit').length === n - 1, count)
    assert.deepEqual(errors, [])
    console.log(colorScheme, 'retained edited project', count - 1, 'layers')
    await page.close()
  }
} finally {
  await browser.close()
}
