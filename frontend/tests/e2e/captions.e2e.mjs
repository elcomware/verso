// The source has no light or dark pixels. Any white type and dark backing
// in the caption strip come from the compositor, both on screen and in MP4.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/captions'
await mkdir(out, { recursive: true })
const source = out + '/grey.webm'
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'color=c=gray:s=240x300:r=30:d=2',
  '-an',
  '-c:v',
  'libvpx',
  '-threads',
  '2',
  '-deadline',
  'realtime',
  source,
])
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const desktop = { width: 1366, height: 768 }
const page = await browser.newPage({ viewport: desktop, hasTouch: true, acceptDownloads: true })
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const label = (name) => page.getByLabel(name, { exact: true })
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const tap = (name) => button(name).tap()
const dialog = page.getByRole('dialog', { name: 'Timed captions' })
const burn = label('Burn captions into video')
const ruler = page.getByRole('slider', { name: 'Timeline playhead' })
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const upload = (name, text) =>
  label('Import subtitles').setInputFiles({
    name,
    mimeType: name.endsWith('.srt') ? 'application/x-subrip' : 'text/vtt',
    buffer: Buffer.from(text),
  })
async function blocked(pattern) {
  await dialog.getByRole('alert').filter({ hasText: pattern }).waitFor()
  for (const name of ['Save captions', 'Export SRT', 'Export VTT'])
    assert.equal(await button(name).isEnabled(), false, name)
}
async function sidecar(format, expected) {
  const pending = page.waitForEvent('download')
  await tap('Export ' + format)
  const download = await pending
  assert.ok(download.suggestedFilename().endsWith('.' + format.toLowerCase()))
  const path = out + '/' + download.suggestedFilename()
  await download.saveAs(path)
  assert.equal(await readFile(path, 'utf8'), expected)
  return path
}
async function monitor(visible) {
  await button('Play').waitFor()
  await page.waitForFunction((visible) => {
    const canvas = document.querySelector('.pm-screen canvas')
    const { width, height } = canvas
    if (!width || !height) return false
    const { data } = canvas.getContext('2d').getImageData(0, height * 0.65, width, height * 0.2)
    let light = 0,
      dark = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 230) light++
      if (data[i] < 60) dark++
    }
    return visible ? light > 80 && dark > 400 : light === 0 && dark === 0
  }, visible)
}
async function movie(burned) {
  await tap('Export')
  await page.locator('.types').getByRole('button', { name: 'MP4 motion' }).tap()
  const pending = page.waitForEvent('download', { timeout: 90000 })
  await tap('Save MP4')
  const path = out + (burned ? '/burned.mp4' : '/clean.mp4')
  await (await pending).saveAs(path)
  const pixels = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    path,
    '-an',
    '-vf',
    'scale=240:300,crop=240:60:0:194',
    '-pix_fmt',
    'gray',
    '-f',
    'rawvideo',
    '-',
  ])
  const size = 240 * 60
  assert.equal(pixels.length, 60 * size)
  // 30 fps, [0, 0.4) and [0.9, 1.6). Cue two spans the cut at frame 30.
  for (let i = 0; i < 60; i++) {
    const frame = pixels.subarray(i * size, (i + 1) * size)
    const expected = burned && (i < 12 || (i >= 27 && i < 48))
    assert.equal(
      frame.some((p) => p < 60),
      expected,
      'Backing at frame ' + i,
    )
    assert.equal(
      frame.some((p) => p > 210),
      expected,
      'Text at frame ' + i,
    )
  }
}
try {
  await page.goto(url + '/#motion')
  await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(source)
  await openVideoGroups(page, 'Clip timing')
  await label('Trim start').waitFor()
  assert.equal(await page.locator('.pm-clip').count(), 1, 'First import fills the empty scene')
  await ruler.press('Home')
  await ruler.press('PageUp')
  await tap('Split clip')
  await ruler.press('Home')
  assert.equal(await page.locator('.pm-clip').count(), 2)
  await monitor(false)
  await tap('Text')
  await openVideoGroups(page, 'Language & captions')
  await tap('Timed captions')
  await dialog.waitFor()
  await upload(
    'titles.srt',
    '\uFEFF1\r\n00:00:00,000 --> 00:00:00,600\r\n<i>Opening</i>\r\n\r\n2\r\n00:00:01,000 --> 00:00:01,600\r\nLomé &amp; Accra\r\n',
  )
  await label('Caption 2').waitFor()
  assert.equal(await label('Caption 1').inputValue(), 'Opening')
  assert.equal(await label('Caption 2').inputValue(), 'Lomé & Accra')
  await label('Start 2').fill('0.55')
  await blocked(/overlap/i)
  await label('Start 2').fill('0.9')
  await label('End 1').fill('0.4')
  await label('End 2').fill('2.1')
  await blocked(/past the end/i)
  await label('End 2').fill('1.6')
  await label('Caption 1').fill('Too\nmany\nlines')
  await blocked(/safe area/i)
  await label('Caption 1').fill('W'.repeat(45))
  await blocked(/safe area/i)
  await label('Caption 1').fill('Field notes\nDay one')
  await tap('Add caption')
  assert.equal(await label('Start 3').inputValue(), '1.6')
  await tap('Delete caption 3')
  const initialStart = Number(await label('Start 2').inputValue())
  await tap('Increase start 2')
  assert.equal(Number(await label('Start 2').inputValue()),Math.round((initialStart+.1)*1000)/1000)
  await tap('Decrease start 2')
  assert.equal(await dialog.locator('.cc-row').count(), 2)
  await burn.uncheck()
  await sidecar(
    'SRT',
    '1\n00:00:00,000 --> 00:00:00,400\nField notes\nDay one\n\n2\n00:00:00,900 --> 00:00:01,600\nLomé &amp; Accra\n',
  )
  const vtt = await sidecar(
    'VTT',
    'WEBVTT\n\n00:00:00.000 --> 00:00:00.400\nField notes\nDay one\n\n00:00:00.900 --> 00:00:01.600\nLomé &amp; Accra\n',
  )
  await upload('broken.vtt', 'WEBVTT\n\ninvalid timing\nBad caption')
  await dialog
    .getByRole('status')
    .filter({ hasText: /timing/i })
    .waitFor()
  assert.equal(await label('Caption 2').inputValue(), 'Lomé & Accra')
  await label('Caption 1').fill('Unsaved change')
  await label('Import subtitles').setInputFiles(vtt)
  await tap('Keep current')
  assert.equal(await label('Caption 1').inputValue(), 'Unsaved change')
  await label('Import subtitles').setInputFiles(vtt)
  await tap('Replace captions')
  assert.equal(await label('Caption 1').inputValue(), 'Field notes\nDay one')
  for (const [width, height] of [
    [320, 640],
    [360, 806],
    [806, 360],
    [768, 1024],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await label('Caption 2').scrollIntoViewIfNeeded()
    for (const target of [dialog, dialog.locator('.cc-list'), dialog.locator('.cc-row').last()])
      assert.ok(await target.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), String(width))
    if (width <= 360) {
      const text = await label('Caption 2').boundingBox()
      const end = await label('End 2').boundingBox()
      assert.ok(
        text.y >= end.y + end.height && text.width > end.width,
        'Phone text field needs its own line',
      )
      await label('Caption 2').tap()
      await label('Caption 2').fill('Lomé & Accra')
      await label('Caption 2').blur()
    }
    await shot('captions-' + width)
    await button('Save captions').tap({ trial: true })
  }
  await tap('Save captions')
  await dialog.waitFor({ state: 'hidden' })
  await monitor(false)
  // Reproduce a slow first decode without using wall-clock sleeps. The media
  // element has already emitted seeked but cannot paint its first sample yet.
  await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype
    const original = proto.drawImage
    const attempts = new WeakMap()
    window.skippedVideoPaints = 0
    window.restoreDraw = () => { proto.drawImage = original }
    proto.drawImage = function (source, ...rest) {
      if (source instanceof HTMLVideoElement && source.currentTime === 0) {
        const count = attempts.get(source) || 0
        if (count < 2) {
          attempts.set(source, count + 1)
          window.skippedVideoPaints++
          return
        }
      }
      return original.call(this, source, ...rest)
    }
  })
  await movie(false)
  assert.ok(await page.evaluate(() => { window.restoreDraw(); return window.skippedVideoPaints >= 2 }))
  if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape')
  await tap('Timed captions')
  assert.equal(await burn.isChecked(), false)
  await page.setViewportSize({ width: 320, height: 640 })
  await burn.check()
  await tap('Save captions')
  await dialog.waitFor({ state: 'hidden' })
  await page.setViewportSize(desktop)
  await monitor(true)
  await shot('burned')
  await tap('Undo')
  await monitor(false)
  await tap('Redo')
  await monitor(true)
  await ruler.press('End')
  await monitor(false)
  await ruler.press('PageDown')
  await monitor(true)
  await saveLocal(page, false)
  const [project] = await (await page.request.get(url + '/api/projects')).json()
  const saved = await (await page.request.get(url + '/api/projects/' + project.id)).json()
  assert.deepEqual(saved.captions, {
    burn: true,
    cues: [
      { start: 0, end: 400, text: 'Field notes\nDay one' },
      { start: 900, end: 1600, text: 'Lomé & Accra' },
    ],
  })
  await page.reload()
  await ruler.press('Home')
  await monitor(true)
  await movie(true)
  if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape')
  await tap('Text')
  await openVideoGroups(page, 'Language & captions')
  await label('Video language').selectOption('fr')
  await tap('Sous-titres synchronisés')
  const french=page.getByRole('dialog',{name:'Sous-titres synchronisés',exact:true})
  await french.waitFor()
  assert.equal(await french.locator('.cc-row').count(),0)
  await tap('Ajouter un sous-titre')
  await label('Sous-titre 1').fill('Sur le terrain')
  await tap('Enregistrer les sous-titres')
  await label('Langue de la vidéo').selectOption('en')
  await tap('Timed captions')
  assert.equal(await label('Caption 2').inputValue(),'Lomé & Accra')
  await tap('Cancel')
  await saveLocal(page,false)
  const bilingual=await (await page.request.get(url+'/api/projects/'+project.id)).json()
  assert.deepEqual(bilingual.captions,saved.captions)
  assert.equal(bilingual.captionsFr.cues[0].text,'Sur le terrain')
  assert.deepEqual(errors, [])
  console.log(
    'Timed captions passed SRT/VTT import, editing, validation, responsive controls, save, paused preview and all 60 frames of both MP4 exports.',
  )
} catch (err) {
  await shot('failure')
  console.error(errors, (await page.locator('body').innerText()).slice(-750))
  throw err
} finally {
  await browser.close()
}
