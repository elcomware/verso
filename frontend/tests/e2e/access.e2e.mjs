import {readVisual} from '../helpers/native.mjs'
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
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const pages = $('.pe-thumbs .pe-tile[aria-pressed]')
  const format = (title) => $('.types button').filter({ hasText: title }).click()
  const closePlan = () => tool('Close plan').click()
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
  await page.goto(url)
  await page.locator('.launch-copy .sb').click()
  await page.locator('.wel-guest').click()
  await page.getByRole('button', {name:'New content',exact:true}).first().click()
  await page.getByRole('dialog').getByRole('button',{name:'Browse templates',exact:true}).click()
  await click('Blank post')
  await page.locator('.sv-modes [data-stage=design]').click()
  await click('Save project')
  await page.getByText('Saved locally', { exact: true }).waitFor()
  for (let i = 0; i < 5; i++) await click('Duplicate page')
  await page.getByText(/Free designs support five pages/).waitFor()
  assert.equal(await pages.count(), 5)
  await click('Export')
  await format('MP4 motion')
  await page.locator('.sv-plan-lock').getByText(/Max, Ultimate/).waitFor()
  await click('View plans')
  await page.screenshot({ path: work + '/licence.png' })
  await $('.billing input[type=password]').fill('fixture')
  await click('Activate licence')
  await $('.plan-current strong').filter({ hasText: 'Ultimate' }).waitFor()
  await closePlan()
  await tool('Close export').click()
  await click('Duplicate page')
  assert.equal(await pages.count(), 6)
  for (let n = 6; n < 20; n++) await click('Duplicate page')
  assert.equal(await pages.count(), 20)
  await click('Duplicate page')
  await page.getByText('Each design supports up to 20 pages.').waitFor()
  assert.equal(await pages.count(), 20)
  // A plan change from workspace settings must retain the complete saved design.
  await click('Return to workspace')
  await page.locator('.ws-account-toggle').click()
  await page.getByRole('button',{name:'Account settings',exact:true}).click()
  await page.locator('.ws-settings').getByText('Current plan', { exact: true }).waitFor()
  await click('Plan details')
  await click('Deactivate this installation')
  await $('.plan-current strong').filter({ hasText: 'Free' }).waitFor()
  await closePlan()
  await page.locator('.ss-side').getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByRole('button',{name:'My projects',exact:true}).first().click()
  await page.locator('.ws-project .ws-open').first().click()
  await page
    .locator('.pe-pages')
    .getByText(/\d+ \/ 20$/)
    .waitFor()
  assert.equal(await pages.count(), 20)
  await click('Export')
  await format('PNG + JPEG carousel')
  await page.getByText(/Mini or higher exports longer carousels/).waitFor()
  await closePlan()
  await click('Export')
  await format('Portable backup')
  const download = page.waitForEvent('download')
  await click('Save backup')
  const backup = readVisual(await readFile(await (await download).path()))
  assert.equal(backup.pages.length, 20)
  assert.ok(!JSON.stringify(backup).includes('fixture'))
  assert.deepEqual(errors, [])
  console.log('Free limits, legacy Pro to Ultimate activation, downgrade and complete editable backup passed.')
} finally {
  await browser.close()
}
