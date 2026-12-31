import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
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
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    await page.addInitScript(() => sessionStorage.setItem('social-studio.preview-plan', 'free'))
    await page.goto(root + '/#projects')
    await page.locator('#active-plan').filter({ hasText: 'Free' }).waitFor()
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const gallery = page.locator('.official.starter-gallery')
    const filter = page.locator('dialog:has(.facet-sheet)')
    const preview = page.locator('dialog:has(.starter-expanded)')
    const plans = page.locator('dialog.vp-billing[open]')
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await btn('Starters', page.locator('.ws-project')).click()
    await btn('Filters', gallery).click()
    await filter.getByLabel('Format', { exact: true }).selectOption('whiteboard')
    await btn('Show starters', filter).click()
    await gallery.locator('.sh-open').first().click()
    await btn('Compare plans', preview).waitFor()
    await shot('planlocked')
    await btn('Compare plans', preview).click()
    await plans.locator('.vp-grid').waitFor()
    await shot('upgrades')
    await plans.locator('.vp-compare').click()
    await plans.locator('table').waitFor()
    assert.equal(await plans.locator('thead th').count(), 5)
    await page.keyboard.press('Escape')
    await plans.waitFor({ state: 'hidden' })
    await btn('Browse included starters', preview).click()
    await preview.waitFor({ state: 'hidden' })
    await gallery.locator('.sh-open').first().click()
    await btn('Use starter', preview).waitFor()
    assert.equal(await btn('Use starter', preview).isDisabled(), false)
    await page.keyboard.press('Escape')
    assert.deepEqual(await (await page.request.get(root + '/api/projects')).json(), [])
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
