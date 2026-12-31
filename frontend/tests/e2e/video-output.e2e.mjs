import { execFileSync } from 'node:child_process'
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
    // Hold finalisation during screenshots so fast encoders cannot finish
    // before the background button is exercised. Still flush the real encoder.
    await page.addInitScript(() => {
      if (!window.VideoEncoder) return
      const flush = VideoEncoder.prototype.flush
      VideoEncoder.prototype.flush = async function () {
        await flush.call(this)
        if (document.querySelector('.vm-render progress')?.value > 0) await window.renderCapture
      }
    })
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    await saveLocal(page, false)
    await page.getByTitle('Export', { exact: true }).first().click()
    const dialog = page.locator('dialog.export-design')
    const field = (name) => dialog.getByLabel(name, { exact: true })
    const file = field('File name')
    await file.waitFor({ timeout: 6000 })
    const start = button('Save MP4', dialog)
    await file.fill('../unsafe')
    assert.equal(await start.isDisabled(), true)
    await file.fill('Film-' + theme)
    await field('Resolution').selectOption('0.5')
    await field('Frame rate').selectOption('24')
    await dialog.getByText(/H.264 · 24 fps/).waitFor()
    await shot('video-export')
    await start.click()
    const rendering = dialog.locator('.vm-render')
    const background = button('Run in background', dialog)
    await rendering.waitFor({ timeout: 5000 })
    const job = await rendering.getAttribute('data-job')
    assert.ok(job)
    await background.click()
    const chip = page.locator('.vm-job-chip')
    assert.equal(await chip.getAttribute('data-job'), job)
    await chip.click()
    assert.equal(await rendering.getAttribute('data-job'), job)
    await button('Cancel video export', dialog).click()
    await dialog.getByRole('alert').filter({ hasText: 'Export cancelled' }).waitFor()
    await page.evaluate(() => {
      window.renderCapture = new Promise(resolve => { window.finishCapture = resolve })
    })
    const pending = page.waitForEvent('download', { timeout: 90000 })
    pending.catch(() => {}) // Preserve the primary assertion error on browser teardown.
    await start.click()
    await rendering.waitFor()
    assert.notEqual(await rendering.getAttribute('data-job'), job)
    await page.waitForFunction(() => document.querySelector('.vm-render progress')?.value > 0)
    const still = await rendering.locator('.vm-render-info img').getAttribute('src')
    assert.match(still, /^data:image\/jpeg;base64,/)
    await shot('video-render')
    if (theme === 'dark') await background.click()
    await page.evaluate(() => window.finishCapture())
    const download = await pending
    assert.equal(download.suggestedFilename(), 'Film-' + theme + '.mp4')
    const path = out + '/' + download.suggestedFilename()
    await download.saveAs(path)
    const [stream] = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path]),
    ).streams
    assert.deepEqual(
      [stream.width, stream.height, stream.codec_name, stream.avg_frame_rate, stream.nb_frames],
      [540, 960, 'h264', '24/1', '120'],
    )
    if (theme === 'dark') await chip.click()
    const result = page.getByRole('dialog', { name: 'Video exported' })
    await result.waitFor()
    assert.ok((await result.innerText()).includes(download.suggestedFilename()))
    assert.equal(await result.locator('.vm-render-info img').getAttribute('src'), still)
    assert.ok(await button('Done', result).evaluate(el => el === document.activeElement))
    await shot('video-ready')
    await button('Play video', result).click()
    await page.waitForFunction(() => document.querySelector('.vm-result video')?.currentTime > 0)
    await button('Done', result).click()
    await result.waitFor({ state: 'hidden' })
    await page.reload()
    await page.locator('.pm-root').waitFor()
    await page.getByTitle('Export', { exact: true }).first().click()
    assert.equal(await field('Resolution').inputValue(), '1')
    assert.equal(await field('Frame rate').inputValue(), '0')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
