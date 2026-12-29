// Use an isolated, unconfigured private test server. No live billing or provider calls.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const [width, height] of [[320, 650], [360, 806], [768, 1024], [806, 360], [1024, 768]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.setDefaultTimeout(12000)
    const get = (name) => page.getByRole('button', { name, exact: true })
    const plans = page.locator('dialog.billing')
    const tier = async (name) => {
      await plans.getByRole('button', { name: 'Preview ' + name, exact: true }).tap()
      await plans.getByRole('button', { name: 'Testing ' + name, exact: true }).waitFor()
      await page.getByTitle('Close plan').tap()
    }
    const section = async (target) => {
      await page.goto(url + '/#' + target)
      await page.locator('.ss-' + target).first().waitFor()
      await page.evaluate(() => document.fonts.ready)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), target)
    }
    await section('home')
    await page.locator('.show-plans').tap()
    assert.deepEqual(await plans.locator('article h3').allTextContents(), ['Free', 'Mini', 'Max', 'Ultimate'])
    await tier('Free')
    await section('packs')
    const search = page.getByLabel('Search packs', { exact: true })
    assert.ok((await search.boundingBox()).width > 210, 'Search must remain usable at ' + width)
    await search.tap()
    await page.getByLabel('Plan', { exact: true }).selectOption('Mini')
    await search.fill('Product pulse')
    const paid = get('Preview Product pulse')
    await paid.tap()
    // Built-in packs are included on Free. pack-offers covers locked ones.
    await get('Open a copy').tap()
    await page.locator('.pe-board').waitFor()
    await section('quick')
    await get('Build from text').tap()
    const tabs = page.locator('.new-modes')
    assert.ok(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Clipped guided tabs at ' + width)
    await page.locator('.g-quick-preview').tap()
    await page.locator('.ss dialog[open]').waitFor()
    await page.keyboard.press('Escape')
    for (const name of ['Mini', 'Max', 'Ultimate']) {
      await page.locator('.show-plans').tap()
      await tier(name)
    }
    await section('diagrams')
    await page.locator('.cg-library button').first().waitFor()
    assert.deepEqual(errors, [])
    await page.close()
    console.log(width, height, 'passed')
  }
} finally {
  await browser.close()
}
