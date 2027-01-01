import { execFileSync } from 'node:child_process'
import { addAudio } from '../helpers/audio-tracks.mjs'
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
    // Tap the output in parallel. A playing clock alone cannot prove audible playback.
    await page.addInitScript(() => {
      const connect = AudioNode.prototype.connect
      const paint = CanvasRenderingContext2D.prototype.fillText
      const previewTime = () => document.querySelector('.vm-playback input')?.valueAsNumber
      let lastCaption = -Infinity
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        const time = previewTime()
        if (time !== undefined && /Good light|Move closer/.test(args[0])) lastCaption = time
        return paint.apply(this, args)
      }
      AudioNode.prototype.connect = function (...args) {
        if (args[0] === this.context.destination && this.context instanceof AudioContext) {
          const meter = this.context.createAnalyser()
          connect.call(this, meter)
          const samples = new Float32Array(meter.fftSize)
          window.previewOutputPeak = () => {
            meter.getFloatTimeDomainData(samples)
            return Math.max(...samples.map(Math.abs))
          }
          const timer = setInterval(() => {
            const time = previewTime()
            if (!(time > 0 && Math.abs(time - lastCaption) < 0.25)) return
            meter.getFloatTimeDomainData(samples)
            if (samples.some((value) => Math.abs(value) > 0.0001)) {
              window.heardDuringCaption = true
              clearInterval(timer)
            }
          }, 25)
          setTimeout(() => clearInterval(timer), 6500)
        }
        return connect.apply(this, args)
      }
    })
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    const sound = out + '/test-' + theme + '.wav'
    execFileSync('ffmpeg', [
      '-loglevel', 'error', '-y', '-f', 'lavfi', '-i',
      'anoisesrc=amplitude=0.1:duration=4:seed=384:sample_rate=48000', sound,
    ])
    await button('Audio settings').click()
    await addAudio(page, 'Voiceover')
    await page.getByLabel('Import audio file', { exact: true }).setInputFiles(sound)
    await page.getByRole('checkbox', { name: /I own this recording/ }).check()
    await page.locator('.vm-modes [data-mode="edit"]').click()
    const selected = () => page.locator('.pm-clip[aria-pressed=true]').innerText()
    const before = await selected()
    const open = button('Edit captions')
    await open.click()
    const dialog = page.getByRole('dialog', { name: 'Timed captions' })
    const field = (name) => dialog.getByLabel(name, { exact: true })
    await button('Add caption', dialog).click()
    await field('Caption 1').fill('Good light starts with a window.')
    await button('Add caption', dialog).click()
    await field('Caption 2').fill('Move closer to the glass.')
    await field('Start 2').fill('1.8')
    assert.ok(await button('Save captions', dialog).isDisabled())
    await field('Start 2').fill('2.1')
    await button('Preview caption 2', dialog).click()
    const frame = dialog.locator('canvas[data-cue="2"]')
    await frame.waitFor()
    assert.equal(await dialog.getAttribute('data-docked'),'')
    await dialog.locator('.cc-navigator button').first().click()
    await page.waitForFunction(()=>document.activeElement?.matches('textarea[aria-label="Caption 1"]'))
    assert.equal(await field('Caption 1').evaluate(el=>el===document.activeElement),true)
    await dialog.locator('.cc-navigator button').nth(1).click()
    await frame.waitFor()
    await shot('video-captions-cue')
    const originalFrame = await frame.evaluate(el=>el.toDataURL())
    await button('Caption style', dialog).click()
    await field('Text colour').fill('#e1ff23')
    await field('Position').selectOption('top')
    await page.waitForFunction(before=>document.querySelector('.cc-monitor canvas')?.toDataURL()!==before,originalFrame)
    await button('Apply to all captions', dialog).click()
    assert.equal(await dialog.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'none',
      'Docked caption editing keeps the actual timeline visually readable')
    if(theme==='dark'){
      assert.equal(await dialog.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(35, 39, 39)')
      assert.equal(await dialog.locator('footer').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(35, 39, 39)')
    }
    await shot('video-captions')
    await button('Captions', dialog).click()
    await button('Preview caption 1', dialog).click()
    await dialog.locator('canvas[data-cue="1"]').waitFor()
    await button('Play captions', dialog).click()
    await frame.waitFor()
    await button('Save captions', dialog).click()
    assert.equal(await selected(), before)
    const preview = page.locator('.pe-preview-play')
    await preview.click()
    const scrub = page.getByRole('slider', { name: 'Playback position' })
    await scrub.waitFor({timeout:6000})
    await page.waitForFunction(() => Number(document.querySelector('.vm-playback input')?.value) > 0)
    await page.waitForFunction(() => window.heardDuringCaption, null, { timeout: 5500 })
    await scrub.fill('2.5')
    await button('Play',page.locator('.vm-playback')).waitFor()
    const playback = page.locator('.vm-playback')
    const captions = button('Show captions in preview', playback)
    const audio = button('Mute preview audio', playback)
    assert.equal(await captions.getAttribute('aria-pressed'), 'true')
    assert.equal(await audio.getAttribute('aria-pressed'), 'false')
    const full = button('Enter fullscreen', playback)
    await full.waitFor()
    if (await page.evaluate(() => document.fullscreenEnabled)) {
      await full.click()
      await page.waitForFunction(() => !!document.fullscreenElement)
      await button('Exit fullscreen', playback).click()
      await page.waitForFunction(() => !document.fullscreenElement)
    }
    const surface = page.locator('.pm-screen canvas')
    const withCaption = await surface.evaluate(el => el.toDataURL())
    await captions.click()
    assert.equal(await captions.getAttribute('aria-pressed'), 'false')
    await page.waitForFunction(before => document.querySelector('.pm-screen canvas')?.toDataURL() !== before, withCaption)
    await audio.click()
    assert.equal(await audio.getAttribute('aria-pressed'), 'true')
    await scrub.fill('0.5')
    await button('Play', playback).click()
    await page.waitForFunction(() => Number(document.querySelector('.vm-playback input')?.value) > 0.8)
    assert.ok(await page.evaluate(() => window.previewOutputPeak() < 0.00001))
    // Unmute while the same sources continue running.
    await audio.click()
    await page.waitForFunction(() => window.previewOutputPeak() > 0.0001)
    await scrub.fill('2.5')
    await audio.click()
    await shot('video-preview')
    // Keep the altered playback preferences when leaving; the MP4 and saved
    // caption settings below must remain unchanged.
    const stamp = await page.locator('.vm-playback time').first().innerText()
    await button('Back to editor').click()
    assert.ok((await page.locator('.pm-controls .pm-elapsed').innerText()).startsWith(stamp))
    assert.equal(await selected(), before)
    await preview.click()
    await scrub.focus()
    await page.keyboard.press('Escape')
    await scrub.waitFor({ state:'hidden' })
    await open.click()
    await field('Caption 1').fill('Discard this')
    await button('Cancel', dialog).click()
    await open.click()
    assert.equal(await field('Caption 1').inputValue(), 'Good light starts with a window.')
    await button('Caption style', dialog).click()
    assert.equal(await field('Text colour').inputValue(),'#e1ff23')
    assert.equal(await field('Position').inputValue(),'top')
    await button('Cancel', dialog).click()
    await saveLocal(page, false)
    const exportButton = page.getByTitle('Export', { exact: true }).first()
    await exportButton.click()
    const include = page.getByRole('checkbox', { name: 'Include captions in this MP4' })
    const original = await include.isChecked()
    await include.click()
    assert.equal(await include.isChecked(), !original)
    await page.getByTitle('Close export').click()
    await exportButton.click()
    assert.equal(await include.isChecked(), original)
    await page.getByTitle('Close export').click()
    const projects = await (await page.request.get(base + '/api/projects')).json()
    const saved = await (await page.request.get(base + '/api/projects/' + projects[0].id)).json()
    assert.equal(saved.captions.cues[1].start, 2100)
    assert.equal(saved.captions.cues.length, 2)
    assert.equal(saved.captions.burn, original)
    assert.equal(saved.captions.style.colour, '#e1ff23')
    assert.equal(saved.captions.style.position, 'top')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
