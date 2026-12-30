import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/'
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme,
    })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const open = async () => {
      await page.goto(url + '#home')
      await page.locator('.home-primary').click()
      await page.locator('.format-chooser').waitFor()
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('.format-cards img')].map((i) => i.decode()))
      })
    }
    const choose = (id) => page.locator('[data-format="' + id + '"]').click()
    const shot = (id) => page.screenshot({ path: out + '/' + id + '-' + colorScheme + '.png' })
    await open()
    const themeGroup = page.getByRole('group', { name: 'App appearance' })
    for (const mode of ['Dark', 'Light', 'System']) {
      const toggle = themeGroup.getByRole('button', { name: mode, exact: true })
      await toggle.click()
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
      assert.equal(
        await page.locator('html').getAttribute('data-theme'),
        mode === 'System' ? colorScheme : mode.toLowerCase(),
      )
    }
    const graph = await page.locator('[data-format=diagrams] svg').boundingBox()
    assert.ok(graph.width > 90 && graph.height > 60)
    await shot('quicknew')
    await choose('videos')
    await page.locator('[data-format=whiteboard]').waitFor()
    await shot('video-choices')
    await themeGroup.getByRole('button', { name: 'System' }).focus()
    await page.keyboard.press('Escape')
    await page.locator('[data-format=posters]').waitFor()
    await choose('videos')
    await page.getByRole('button', { name: 'All formats' }).click()
    await choose('posters')
    await page.locator('.new-title').getByRole('button', { name: 'Blank poster' }).waitFor()
    for (const kind of ['video', 'whiteboard', 'animation-2d', 'animation-3d']) {
      await open()
      await choose('videos')
      await choose(kind)
      await page.locator('.official .starter-proof').waitFor()
      assert.equal(await page.getByLabel('Format', { exact: true }).first().inputValue(), kind)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await open()
    await shot('new-mobile')
    assert.ok(await page.locator('.format-chooser').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    await page.keyboard.press('Escape')
    await page.locator('.format-chooser').waitFor({ state: 'detached' })
    assert.deepEqual(await (await page.request.get(url + 'api/projects')).json(), [])
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log(
    'Chooser, poster gallery, four video starting points and mobile cancel passed in both themes',
  )
} finally {
  await browser.close()
}
