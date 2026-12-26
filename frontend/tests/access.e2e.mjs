// Local UI contract. No credential or network call reaches a payment provider.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const work = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(work, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 834 }, acceptDownloads: true })
  page.setDefaultTimeout(15000)
  const $ = (selector) => page.locator(selector)
  const tool = (title) => page.getByTitle(title, { exact: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const projects = await page.request.get(url + '/api/projects')
  assert.deepEqual(await projects.json(), [], 'Use a fresh local data directory')
  let enabled = false
  await page.route('**/api/billing**', async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname
    if (path.endsWith('/activate')) {
      assert.deepEqual(request.postDataJSON(), { key: 'fixture' })
      enabled = true
    }
    if (path.endsWith('/deactivate')) enabled = false
    await route.fulfill({
      json: { tier: enabled ? 'pro' : 'free', configured: true, sandbox: true, activated: enabled },
    })
  })
  await page.goto(url + '/#advanced')
  await page.getByRole('button', { name: 'Announcement', exact: true }).click()
  await page.getByRole('button', { name: 'Use template', exact: true }).click()
  await tool('Saved locally · Ctrl+S').waitFor()
  for (let i = 0; i < 5; i++) await tool('Duplicate page').click()
  await page.getByText(/Free supports five pages/).waitFor()
  assert.equal(await $('.pages canvas').count(), 5)
  await tool('Close plan').click()
  await $('.top .gold').click()
  await $('.types button').nth(5).click()
  await page.getByText(/Motion export requires Pro/).waitFor()
  await page.screenshot({ path: work + '/licence.png' })
  await $('.billing input[type=password]').fill('fixture')
  await $('.billing .gold').click()
  await $('.plan-current strong').filter({ hasText: 'Pro' }).waitFor()
  await tool('Close plan').click()
  await tool('Duplicate page').click()
  assert.equal(await $('.pages canvas').count(), 6)
  for (let n = 6; n < 20; n++) await tool('Duplicate page').click()
  assert.equal(await $('.pages canvas').count(), 20)
  await tool('Duplicate page').click()
  await page.getByText('A project can hold up to 20 pages.').waitFor()
  assert.equal(await $('.pages canvas').count(), 20)
  await tool('Studio plan').click()
  await page.getByText('Deactivate this installation').click()
  await $('.plan-current strong').filter({ hasText: 'Free' }).waitFor()
  await tool('Close plan').click()
  await $('.top .gold').click()
  await $('.types button').nth(6).click()
  const download = page.waitForEvent('download')
  await $('.dialog .gold').click()
  const backup = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.equal(backup.pages.length, 20)
  assert.ok(!JSON.stringify(backup).includes('fixture'))
  assert.deepEqual(errors, [])
  console.log('Free limits, simulated Pro activation, downgrade and complete editable backup passed.')
} finally {
  await browser.close()
}
