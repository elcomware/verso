import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { addAudio } from '../helpers/audio-tracks.mjs'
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
      if(theme==='dark'){
        const panel=page.locator('dialog:is(.export-design.export-video,.vm-result)[open]').last()
        assert.equal(await panel.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(35, 39, 39)','Video output uses the neutral editor theme')
      }
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    // Hold finalisation during screenshots so fast encoders cannot finish
    // before the background button is exercised. Still flush the real encoder.
    await page.addInitScript(() => {
      if (!window.VideoEncoder) return
      // Simulate a slow device for the cancellation pass. Deliver the first
      // encoded frame immediately so the single-frame capability probe stays real.
      const HardwareEncoder = window.VideoEncoder
      window.VideoEncoder = class extends HardwareEncoder {
        constructor(init) {
          const delay = window.cancelPass
          super({ ...init, output(chunk, meta) {
            if (delay && chunk.timestamp > 0) delay.then(() => init.output(chunk, meta))
            else init.output(chunk, meta)
          } })
        }
        encode(frame, options) {
          if (frame.timestamp > 0) this.barrier = window.cancelPass ?? window.renderCapture
          super.encode(frame, options)
        }
        async flush() {
          await super.flush()
          await this.barrier
        }
      }
    })
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    await button('Edit captions').click()
    const captions = page.getByRole('dialog', { name: 'Timed captions' })
    await button('Add caption', captions).click()
    await captions.getByLabel('Caption 1', { exact: true }).fill('A quiet morning')
    if(theme==='dark'){
      await button('Caption style', captions).click()
      await captions.getByLabel('Text colour',{exact:true}).fill('#e1ff23')
      await captions.getByLabel('Inset (%)',{exact:true}).fill('20')
      await button('Apply to all captions', captions).click()
    }
    await button('Save captions', captions).click()
    await button('Audio settings').click()
    await addAudio(page, 'Music')
    const buffer = execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i',
      'anoisesrc=amplitude=0.1:sample_rate=48000:duration=1:seed=61','-f','wav','-'])
    await page.getByLabel('Import audio file', {exact: true}).setInputFiles({
      name: 'test-noise.wav', mimeType: 'audio/wav', buffer,
    })
    await page.getByRole('checkbox', { name: /I own this recording/ }).check()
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
    await field('Include audio').setChecked(theme === 'light')
    await field('Include captions in this MP4').setChecked(theme === 'dark')
    await dialog.getByText(theme === 'light' ? /24 fps · (Opus|AAC)/ : /24 fps · No audio/).waitFor()
    const quality = field('Quality')
    assert.equal(await quality.inputValue(), 'high')
    await quality.selectOption('standard')
    await dialog.getByText(/≈1\.26 Mb\/s/).waitFor()
    await quality.selectOption('compact')
    await dialog.getByText(/≈0\.72 Mb\/s/).waitFor()
    await shot('video-export')
    await page.evaluate(() => {
      window.cancelPass = new Promise(resolve => { window.releaseCancellation = resolve })
    })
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
      window.releaseCancellation()
      window.cancelPass = undefined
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
    let secondProject
    if (theme === 'dark') {
      await button('Minimise', dialog).click()
      const owner = await chip.getAttribute('data-project')
      assert.ok(owner)
      await page.goto(base + '/#videos')
      await button('Blank video', page.locator('.new-title')).click()
      await page.locator('.sv-modes [data-stage="video"]').click()
      const monitor = page.locator('.pm-screen canvas[data-project]')
      await monitor.waitFor()
      secondProject = await monitor.getAttribute('data-project')
      assert.ok(secondProject && secondProject !== owner)
      assert.equal(await chip.getAttribute('data-project'), owner)
      await saveLocal(page, false)
    }
    await page.evaluate(() => window.finishCapture())
    const download = await pending
    assert.equal(download.suggestedFilename(), 'Film-' + theme + '.mp4')
    const path = out + '/' + download.suggestedFilename()
    await download.saveAs(path)
    const streams = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path]),
    ).streams
    const stream = streams.find(s => s.codec_type === 'video')
    assert.equal(streams.some(s => s.codec_type === 'audio'), theme === 'light')
    // Inspect the subtitle band of the blank canvas inside and after the cue.
    const ink = at => execFileSync('ffmpeg', ['-v','error','-ss',String(at),'-i',path,
      '-frames:v','1','-vf','crop=360:120:90:660,format=gray','-f','rawvideo','-'])
      .filter(value => value < 100).length
    assert.equal(ink(0.5) > 500, theme === 'dark')
    assert.equal(ink(3.5), 0)
    if(theme==='dark'){
      const pixels = execFileSync('ffmpeg',['-v','error','-ss','0.5','-i',path,'-frames:v','1','-vf','crop=360:120:90:660,format=rgb24','-f','rawvideo','-'])
      let yellow=0
      for(let i=0;i<pixels.length;i+=3) if(pixels[i]>140 && pixels[i+1]>170 && pixels[i+2]<100)yellow++
      assert.ok(yellow>20,'Styled caption text colour is present in actual encoded MP4')
    }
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
    await page.keyboard.press('Escape')
    await result.waitFor({ state: 'hidden' })
    await chip.click()
    await button('Play video', result).click()
    await page.waitForFunction(() => document.querySelector('.vm-result video')?.currentTime > 0)
    await button('Done', result).click()
    await result.waitFor({ state: 'hidden' })
    if (secondProject)
      assert.equal(await page.locator('.pm-screen canvas[data-project]').getAttribute('data-project'), secondProject)
    await page.reload()
    await page.locator('.pm-root').waitFor()
    await page.getByTitle('Export', { exact: true }).first().click()
    assert.equal(await quality.inputValue(), 'high')
    assert.equal(await field('Resolution').inputValue(), '1')
    assert.equal(await field('Frame rate').inputValue(), '0')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
