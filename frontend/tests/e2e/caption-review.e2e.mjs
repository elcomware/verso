import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'

const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
      permissions: ['clipboard-write', 'clipboard-read'],
    })
    page.setDefaultTimeout(14000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    await page.goto(base + '/?start=post#canvas')
    await page.locator('.pe-board canvas').first().waitFor()
    await saveLocal(page, false)
    await page.locator('.sv-modes button[data-stage=publish]').click()
    await page.getByLabel('Preview network', { exact: true }).selectOption('linkedin')
    await page.locator('.sv-publish [data-access="action.editor.caption"]').click()
    const studio = page.locator('.wr-caption-studio')
    const post = studio.getByLabel('Post caption', { exact: true })
    const text =
      'Our workshop opens this Saturday. Join the printmakers for a morning of colour.\n\n#Studio #Printmaking'
    await post.fill(text)
    await btn('Add media', studio).click()
    const picker = page.getByRole('dialog', { name: 'Choose an image', exact: true })
    await picker.locator('.ml-card .ml-thumb').first().click()
    await btn('Choose image', picker).first().click()
    await picker.waitFor({ state: 'hidden' })
    await btn('Instagram', studio).click()
    assert.notEqual(await post.inputValue(), text)
    await post.fill('Saturday at the workshop')
    await btn('LinkedIn', studio).click()
    assert.equal(await post.inputValue(), text)
    await btn('Copy caption', studio).click()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text)
    await studio
      .locator('.sv-social')
      .getByText(/Our workshop/)
      .first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: out + '/wrCaption-' + theme + '.png', animations: 'disabled' })
    await page.setViewportSize({ width: 390, height: 780 })
    assert.ok(await studio.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await page.setViewportSize({ width: 1480, height: 960 })
    await btn('Continue to Publish', studio).click()
    const planner = page.locator('dialog.ew-planner')
    await planner.locator('.ep-poster img').waitFor()
    assert.equal(await planner.locator('.sv-social-copy').innerText(), text)
    await page.keyboard.press('Escape')
    await planner.waitFor({ state: 'hidden' })
    assert.equal(await post.inputValue(), text)
    assert.deepEqual(errors, [])
    await page.close()
    console.log(theme, 'wrCaption')
  }
} finally {
  await browser.close()
}
