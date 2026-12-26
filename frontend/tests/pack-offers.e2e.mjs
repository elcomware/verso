import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true })
page.setDefaultTimeout(6000)
const clicks = []
try {
  await page.goto(app + '/#packs')
  await page.locator('.pack-store').waitFor()
  assert.deepEqual(await (await page.request.get(app + '/api/pack-catalog')).json(), [])
  assert.equal(await page.locator('.pk-offers').count(), 0)
  // An isolated catalogue fixture. Replace window.open before the app runs.
  const offer = {
    name: 'Illustration sample',
    version: '1',
    price: 'USD 35',
    uses: 'Use in posts',
    ownership: 'Single licence',
    contents: 'Ten illustrations',
    delivery: 'Example fulfilment',
    refund: 'Example refund terms',
    url: 'https://checkout.freemius.com/product/12/plan/14/',
  }
  await page.exposeFunction('captureOpen', (url) => clicks.push(url))
  await page.addInitScript(() => {
    window.open = (url) => window.captureOpen(url)
  })
  await page.route('**/api/pack-catalog', (route) =>
    route.fulfill({
      json: [
        { ...offer, name: 'Missing terms', refund: '' },
        { ...offer, name: 'Invalid checkout', url: 'https://example.org/' },
        offer,
      ],
    }),
  )
  await page.reload()
  await page.locator('.pk-offers summary').tap()
  assert.equal(await page.locator('.pk-offers details button').count(), 1)
  await page.locator('.pk-offers details button').tap()
  const terms = page.locator('dialog[open]')
  await terms.waitFor()
  for (const [k, v] of Object.entries(offer))
    if (k !== 'url') assert.ok((await terms.innerText()).includes(v), k)
  assert.deepEqual(clicks, [])
  assert.ok(await terms.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await page.getByRole('button', { name: 'Continue to Freemius' }).tap()
  await page.waitForTimeout(100)
  assert.deepEqual(clicks, [offer.url])
  assert.equal(await terms.getByText(/installed|purchased/i).count(), 0)
  console.log(
    'Preview builds hide sales. Synthetic listing requires terms, valid address and deliberate exit.',
  )
} finally {
  await browser.close()
}
