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
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(15000)
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const gallery = page.locator('.starter-gallery.official')
    const dialog = page.getByRole('dialog')
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const tile = gallery.locator('[data-starter="official:showcase-coastal-forms"] .sh-open')
    const shot = async (id) => {
      // decode() can reject before lazy loading starts after navigation.
      // Wait for real pixels on the current tiles, then require valid decoding.
      await page.waitForFunction(() => {
        const covers = [...document.querySelectorAll('.official .sh-cover img')]
        return covers.length > 0 && covers.every(i => i.complete && i.naturalWidth > 0)
      })
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.querySelectorAll('.official .sh-cover img')].map((i) => i.decode()),
        )
      })
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(root + '/#projects')
    await btn('Starters', page.locator('.ws-project')).click()
    await tile.waitFor()
    await shot('projectStarters')
    await tile.click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    await shot('starterpreview')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await page.goto(root + '/#create')
    await btn('Official projects').click()
    await tile.waitFor()
    await shot('templates')
    const filters = btn('Filters', gallery)
    await filters.click()
    const format = dialog.getByLabel('Format', { exact: true })
    await format.selectOption('carousels')
    await shot('templatefilter')
    await btn('Cancel', dialog).click()
    await tile.waitFor()
    await filters.click()
    await format.selectOption('carousels')
    await btn('Show starters', dialog).click()
    assert.equal(await tile.count(), 0)
    await filters.click()
    await btn('Reset', dialog).click()
    assert.equal(await format.inputValue(), '')
    await btn('Show starters', dialog).click()
    await tile.waitFor()
    await gallery.getByRole('searchbox').fill('Coastal Forms')
    assert.equal(await gallery.locator('.sh-tile').count(), 1)
    await gallery.getByRole('searchbox').clear()
    await page.goto(root + '/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format="posters"]').click()
    await tile.waitFor()
    await shot('create')
    await tile.click()
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().includes('/api/projects/'),
    )
    await btn('Use starter', dialog).click()
    const response = await saved
    assert.ok(response.ok())
    const { id } = await response.json()
    const project = await (await page.request.get(root + '/api/projects/' + id)).json()
    assert.ok(project.pages[0].layers?.length)
    await page.locator('.pe-board canvas').first().waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
