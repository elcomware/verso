import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(18000)
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, root = page) => root.getByRole('button', { name, exact: true }).first()
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    const clips = page.locator('.pm-clip')
    const add = button('Add scene')
    const dialog = page.getByRole('dialog', { name: 'Add scene', exact: true })
    await page.locator('.vm-modes').waitFor()
    assert.equal(await clips.count(), 1)
    await shot('video')
    await add.click()
    await button('Doodle', dialog).click()
    const seconds = dialog.getByLabel('Duration (seconds)')
    await seconds.fill('16')
    assert.ok(await button('Add scene', dialog).isDisabled())
    await seconds.fill('6')
    await dialog.getByLabel('Scene title').fill('First sketch')
    await shot('video-scene')
    await button('Cancel', dialog).click()
    assert.equal(await clips.count(), 1)
    await add.click()
    await button('Doodle', dialog).click()
    await seconds.fill('6')
    await dialog.getByLabel('Scene title').fill('First sketch')
    await button('Add scene', dialog).click()
    await page.locator('.pm-root[data-video-mode="doodle"]').waitFor()
    assert.equal(await clips.count(), 2)
    assert.equal(await clips.nth(1).getAttribute('aria-pressed'), 'true')
    await shot('video-doodle')
    await add.click()
    await dialog.getByLabel('Insert after').selectOption('0')
    await button('2D animation', dialog).click()
    await button('Add scene', dialog).click()
    await page.locator('.pm-root[data-video-mode="animate"]').waitFor()
    assert.equal(await clips.count(), 3)
    assert.equal(await clips.first().getAttribute('aria-pressed'), 'true')
    await shot('video-2d')
    await page.locator('.vm-modes [data-mode="3d"]').click()
    await page.locator('.pv-device:not([data-state="checking"])').waitFor()
    await shot('video-3d')
    assert.equal(await clips.count(), 3)
    await saveLocal(page, false)
    const projects = await (await page.request.get(base + '/api/projects')).json()
    const saved = await (await page.request.get(base + '/api/projects/' + projects[0].id)).json()
    assert.equal(saved.pages.length, 3)
    assert.equal(saved.pages[2].duration, 6)
    assert.equal(saved.pages[2].en.title, 'First sketch')
    assert.equal(saved.pages[0].timing.stage.setting, 'illustrated')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
