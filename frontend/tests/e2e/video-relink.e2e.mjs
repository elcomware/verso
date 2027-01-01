import { removeTestOriginals } from '../helpers/missing-originals.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const file = out + '/trim.webm'
const wrong=out+'/different.webm'
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=320x240:r=30:d=4',
  '-c:v',
  'libvpx',
  '-threads',
  '2',
  '-deadline',
  'realtime',
  file,
])
execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color=c=red:s=320x240:r=30:d=4','-c:v','libvpx','-threads','2','-deadline','realtime',wrong])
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
    await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(file)
    await openVideoGroups(page, 'Clip timing')
    await page.getByLabel('Trim start', { exact: true }).waitFor({ state: 'attached' })
    await saveLocal(page, false)
    const strip = clips.first().locator('.vm-filmstrip[data-ready]')
    await strip.waitFor()
    assert.ok(await strip.evaluate(canvas => {
      const ctx = canvas.getContext('2d')
      const sample = x => ctx.getImageData(x, 0, 120, canvas.height).data
      const first = sample(0), last = sample(canvas.width - 120)
      return first.some((value, index) => Math.abs(value - last[index]) > 30)
    }), 'Filmstrip samples distinct source times rather than repeating the cover')
    const before = await clips.first().innerText()
    await removeTestOriginals(page)
    await page.reload()
    const absent = page.getByText('Original video missing', { exact: false })
    await absent.waitFor()
    const open = () => page.getByTitle('Export', { exact: true }).first().click()
    await open()
    const warning = page.getByRole('dialog', { name: 'Missing media' })
    await warning.waitFor({ timeout: 6000 })
    assert.equal(await strip.count(), 0, 'Missing media cannot display stale frames')
    await warning.getByText('trim.webm',{exact:true}).waitFor()
    await warning.getByText('Saved checksum available',{exact:true}).waitFor()
    await shot('video-error')
    await button('Back to editor', warning).click()
    await absent.waitFor()
    assert.equal(await clips.first().innerText(), before)
    await open()
    const locate = async () => {
      const chooser = page.waitForEvent('filechooser')
      await button('Locate file', warning).click()
      return await chooser
    }
    await (
      await locate()
    ).setFiles({ name: 'bad.webm', mimeType: 'video/webm', buffer: Buffer.from('broken') })
    await warning.getByRole('alert').waitFor()
    await (await locate()).setFiles(wrong)
    await warning.getByRole('alert').filter({hasText:/saved original video checksum/}).waitFor()
    assert.equal(await warning.locator('video').count(),0,'Same-duration different bytes never become a candidate')
    await (await locate()).setFiles(file)
    const review = page.getByRole('dialog', { name: 'Locate missing media' })
    await review.locator('video').waitFor()
    await review.getByText(/matches the saved checksum/).waitFor()
    await shot('video-relink')
    const apply = button('Relink file', review)
    assert.ok(await apply.isDisabled())
    await button('Cancel', review).click()
    await warning.waitFor()
    await (await locate()).setFiles(file)
    await review.getByRole('checkbox').check()
    await apply.click()
    const panel = page.locator('dialog.export-design')
    await panel.getByRole('button', { name: 'Save MP4' }).waitFor()
    await page.waitForFunction(
      () => document.querySelector('dialog.export-design .vm-export-footer .vm-primary:enabled') !== null,
    )
    await panel.getByTitle('Close export').click()
    await absent.waitFor({ state: 'hidden' })
    await strip.waitFor()
    await page.reload()
    await clips.first().waitFor()
    await button('Play', page.locator('.pm-controls')).click()
    await button('Pause', page.locator('.pm-controls')).click()
    assert.equal(await absent.count(), 0)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
