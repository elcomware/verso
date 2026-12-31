import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/export-queue'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  acceptDownloads: true,
  hasTouch: true,
})
page.setDefaultTimeout(8000)
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (name) => button(name).tap()
const batch = page.locator('dialog[open] .eq')
const state = (size, state) =>
  batch.locator('[data-size="' + size + '"][data-state="' + state + '"]').waitFor()
const errors = []
const downloads = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('download', (d) => downloads.push(d))
try {
  // Delay only the first WebP canvas and fail the square encoder once.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob
    window.attempts = []
    HTMLCanvasElement.prototype.toBlob = function (callback, mime, quality) {
      if (mime === 'image/webp') {
        const key = this.width + 'x' + this.height
        window.attempts.push(key)
        if (window.attempts.length === 1) {
          window.resumeQueue = () => original.call(this, callback, mime, quality)
          return
        }
        if (key === '1080x1080' && window.attempts.filter((k) => k === key).length === 1)
          return callback(null)
      }
      return original.call(this, callback, mime, quality)
    }
  })
  await page.goto(url + '/#canvas')
  await button('Export').focus()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('dialog', { name: 'Export design' })
  await panel.waitFor()
  assert.ok(await panel.locator('.chosen').evaluate((b) => b === document.activeElement))
  for (const [width, height] of [
    [320, 640],
    [806, 360],
    [820, 530],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await panel.locator('.types').evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    const reachable = await panel.evaluate((el) => {
      const grid = el.querySelector('.types').getBoundingClientRect()
      const save = el.querySelector('button.gold').getBoundingClientRect()
      const close = el.querySelector('.section button').getBoundingClientRect()
      return (
        el.matches(':modal') &&
        el.scrollWidth <= el.clientWidth + 1 &&
        close.top >= 0 &&
        close.bottom <= grid.top &&
        grid.height > 44 &&
        save.top >= grid.bottom &&
        save.bottom <= innerHeight &&
        save.height >= 42
      )
    })
    assert.ok(reachable, 'Save or close unreachable at ' + width)
    await page.screenshot({ path: out + '/formats-' + width + '.png' })
  }
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  assert.ok(await button('Export').evaluate((b) => b === document.activeElement))
  await tap('Export')
  await tap(/^WebP Current page/)
  await page
    .locator('.eq-hint')
    .filter({ hasText: /JPEG for Instagram/ })
    .waitFor()
  await tap(/^Multiple sizes/)
  await batch.locator('canvas[data-rendered]').first().waitFor()
  assert.equal(await batch.locator('[aria-pressed=true]').count(), 3)
  const fit = async (name) => {
    for (const [width, height] of [
      [320, 640],
      [806, 360],
      [768, 1024],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height })
      const bounds = await batch.evaluate((el) => {
        const d = el.closest('dialog')
        const r = d.getBoundingClientRect()
        return [
          d.scrollWidth - d.clientWidth,
          el.scrollWidth - el.clientWidth,
          r.right - innerWidth,
          r.bottom - innerHeight,
        ]
      })
      assert.ok(
        bounds.every((n) => n <= 1),
        name + ' ' + width + ' ' + bounds,
      )
      await page.screenshot({ path: out + '/' + name + '-' + width + '.png' })
    }
  }
  await fit('sizes')
  await tap('Prepare (3)')
  await state('portrait', 'rendering')
  await tap('Cancel Story')
  await page.waitForFunction(() => !!window.resumeQueue)
  await page.evaluate(() => window.resumeQueue())
  await state('portrait', 'ready')
  await state('square', 'failed')
  await state('story', 'cancelled')
  await fit('retry')
  await tap('Retry Square')
  await state('square', 'ready')
  assert.deepEqual(await page.evaluate(() => window.attempts), ['1080x1350', '1080x1080', '1080x1080'])
  const download = page.waitForEvent('download')
  await tap('Save ZIP (2)')
  const archive = unzipSync(await readFile(await (await download).path()))
  assert.equal(Object.keys(archive).length, 2)
  for (const [name, data] of Object.entries(archive)) {
    assert.match(name, /-(portrait|square)-01\.webp$/)
    assert.equal(Buffer.from(data).toString('ascii', 8, 12), 'WEBP')
    const dimensions = await page.evaluate(async (raw) => {
      const bitmap = await createImageBitmap(
        new Blob([Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))], { type: 'image/webp' }),
      )
      return [bitmap.width, bitmap.height]
    }, Buffer.from(data).toString('base64'))
    assert.deepEqual(dimensions, [1080, name.includes('square') ? 1080 : 1350])
  }
  await state('portrait', 'saved')
  await state('square', 'saved')
  assert.equal(downloads.length, 1)
  await page.keyboard.press('Escape')
  await batch.waitFor({ state: 'detached' })
  await page.getByRole('dialog', { name: 'Export design' }).waitFor()
  await page.getByTitle('Close export').click()
  await page.locator('.pe-lang select').selectOption('fr')
  await tap('Exporter')
  await tap(/^Plusieurs tailles/)
  await batch
    .locator('.eq-hint')
    .filter({ hasText: /JPEG pour Instagram/ })
    .waitFor()
  await tap('Préparer (3)')
  await state('portrait', 'ready')
  await tap('Enregistrer Portrait')
  await state('portrait', 'saved')
  assert.equal(downloads.length, 2)
  await page.keyboard.press('Escape')
  await page.getByTitle('Close export').click()
  // Finish saving French before the policy checks reload the editor.
  await saveLocal(page, false)
  const noResize = {
    tier: 'free',
    configured: true,
    matrix: {
      free: { pages: 5, 'export.pages': 5, 'control.size': 0, 'export.png': 1, 'export.webp': 1 },
    },
  }
  await page.route('**/api/billing', (r) => r.fulfill({ json: noResize }))
  await page.goto(url + '/?policy=locked#canvas')
  await tap('Exporter')
  await page.locator('.types').waitFor()
  assert.equal(await page.locator('.eq-trigger').count(), 0)
  noResize.matrix.free['control.size'] = 1
  noResize.matrix.free['export.zip'] = 0
  await page.goto(url + '/?policy=no-zip#canvas')
  await tap('Exporter')
  await page.locator('.eq-trigger').click()
  await batch.locator('.eq-actions button').click()
  await state('portrait', 'ready')
  await state('square', 'ready')
  await state('story', 'ready')
  assert.equal(await batch.locator('.eq-actions .dark').count(), 0)
  assert.equal(await batch.locator('.eq-job button').count(), 3)
  assert.equal(downloads.length, 2)
  assert.deepEqual(errors, [])
  console.log(
    'Three-size WebP queue, cancellation, isolated retry, ZIP bytes, French save, four viewport checks and disabled resize or ZIP passed.',
  )
} catch (error) {
  console.error((await page.locator('body').innerText()).slice(-820))
  await page.screenshot({ path: out + '/failure.png' })
  throw error
} finally {
  await browser.close()
}
