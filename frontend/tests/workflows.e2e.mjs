// Linux workflow proofs against the locally packaged server.
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { unzipSync } from 'fflate'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 950 },
    hasTouch: true,
    acceptDownloads: true,
  })
  page.setDefaultTimeout(15000)
  const $ = (s) => page.locator(s)
  const tool = (name) => page.getByTitle(name, { exact: true })
  const label = (name) => page.getByLabel(name, { exact: true })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const api = async (path = '') => (await page.request.get(url + '/api/projects' + path)).json()
  const stored = async () => api('/' + (await api())[0].id)
  const save = async () => {
    await page.keyboard.press('Control+s')
    await tool('Saved locally · Ctrl+S').waitFor()
  }
  const exportFile = async (stem, ext) => {
    await $('.top .gold').click()
    await $('.types button').nth(['png', 'jpg', 'webp', 'pdf', 'zip', 'mp4', 'json'].indexOf(ext)).click()
    const event = page.waitForEvent('download', { timeout: 100000 })
    await $('.dialog .gold').click()
    const file = out + '/' + stem + '.' + ext
    await (await event).saveAs(file)
    const data = await readFile(file)
    return { file, data }
  }
  const compare = async (w, h) => {
    await $('canvas[aria-label][width="' + w + '"][height="' + h + '"]').waitFor()
    const { data } = await exportFile('proof-' + w, 'png')
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [w, h])
    const preview = await $('canvas[aria-label]')
      .first()
      .evaluate((c) => c.toDataURL().split(',')[1])
    assert.ok(Buffer.from(preview, 'base64').equals(data), 'preview and exported PNG must be identical')
  }
  assert.deepEqual(await api(), [])
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(url + '/')
      ? r.continue()
      : r.abort(),
  )
  await page.goto(url + '/#advanced')
  if (process.env.STUDIO_EXAMPLE) {
    await page.getByLabel('Import project').setInputFiles(process.env.STUDIO_EXAMPLE)
    await tool('Saved locally · Ctrl+S').waitFor()
    const base = await stored()
    const prior = base.pages[0]
    assert.equal(prior.logo, 'full')
    await tool('Change copy language').tap()
    for (const [field, copy] of [
      ['Headline', 'À votre service'],
      ['Supporting text', 'Une solution pour votre équipe.'],
      ['Footer', 'Réservez un appel'],
    ]) {
      const editor = $('.right').getByLabel(field, { exact: true })
      await editor.tap()
      await page.keyboard.press('Control+a')
      await page.keyboard.insertText(copy)
    }
    await tool('Backgrounds').tap()
    await button('Photo backgrounds').tap()
    await page.getByLabel('Add a photo', { exact: true }).setInputFiles('src/photographs/facade.jpg')
    await $('img.photoPreview').waitFor()
    await tool('Undo').tap()
    assert.equal(await $('img.photoPreview').count(), 0)
    await tool('Redo').tap()
    await $('img.photoPreview').waitFor()
    await save()
    const changed = await stored()
    await page.reload()
    await tool('Saved locally · Ctrl+S').waitFor()
    const restored = await stored()
    const pg = restored.pages[0]
    assert.equal(restored.locale, 'fr')
    assert.deepEqual(restored, changed)
    assert.equal(restored.format, base.format)
    for (const prop of ['id', 'x', 'y', 'align', 'size', 'en', 'logo'])
      assert.deepEqual(pg[prop], prior[prop])
    assert.deepEqual(
      pg.layers.map((l) => l.id),
      prior.layers.map((l) => l.id),
    )
    assert.deepEqual(
      [pg.fr.title, pg.fr.body, pg.fr.footer],
      ['À votre service', 'Une solution pour votre équipe.', 'Réservez un appel'],
    )
    assert.match(pg.picture, /^data:image\/jpeg;/)
    console.log('EW-009 branded example, French CTA, touch, keyboard, image undo and restart passed.')
    await button('Open projects').click()
  }
  await button('Courtyard stay').tap()
  await button('Use template').tap()
  await save()
  const original = await stored()
  await $('[data-layer="photograph"]').tap({ position: { x: 60, y: 80 } })
  await label('Replace image').setInputFiles('src/photographs/facade.jpg')
  await page.waitForFunction(() => document.querySelector('.state')?.title.startsWith('Unsaved'))
  await label('Vertical %').fill('32')
  await label('Vertical %').blur()
  await label('Image zoom').press('ArrowRight')
  await save()
  const cropped = (await stored()).pages[0]
  assert.equal(cropped.layers[0].cropY, 0.32)
  assert.equal(cropped.layers[0].zoom, 1.01)
  assert.ok(cropped.layers[0].photo !== original.pages[0].layers[0].photo)
  const text = (p) => p.layers.filter((l) => l.kind === 'text')
  assert.deepEqual(text(cropped), text(original.pages[0]))
  await $('[data-layer="panel"]').click({ position: { x: 6, y: 6 } })
  await label('Opacity %').fill('80')
  await label('Opacity %').blur()
  await save()
  assert.equal((await stored()).pages[0].layers[1].opacity, 0.8)
  await tool('Undo').tap()
  await save()
  assert.deepEqual((await stored()).pages[0], cropped)
  await tool('Redo').tap()
  await save()
  await page.reload()
  await tool('Saved locally · Ctrl+S').waitFor()
  await compare(1080, 1350)
  await tool('Resize').click()
  await $('.format').nth(3).click()
  await save()
  await page.reload()
  await tool('Saved locally · Ctrl+S').waitFor()
  await compare(1200, 630)
  console.log(
    'Offline portrait and wide photo replacement, crop, focus, overlay, undo and exported pixels passed.',
  )
  await button('Open projects').click()
  await button('Website checklist').waitFor()
  let start = performance.now()
  await button('Website checklist').click()
  await button('Use template').click()
  await tool('Saved locally · Ctrl+S').waitFor()
  const field = (key) => $('.right').getByLabel(key, { exact: true })
  await field('Headline').fill('Check the links')
  await field('Supporting text').fill('Open every menu link on a phone before launch.')
  await field('Footer').fill('Save this checklist')
  await save()
  const tip = await exportFile('tip', 'png')
  console.log('Tip', Math.round(performance.now() - start), 'ms', tip.data.length, 'bytes')
  start = performance.now()
  for (const title of ['Open the menu', 'Follow each link', 'Try the form', 'Fix broken links']) {
    await tool('Duplicate page').click()
    await field('Headline').fill(title)
  }
  await save()
  const carousel = await exportFile('carousel', 'zip')
  assert.equal(Object.keys(unzipSync(carousel.data)).length, 16)
  console.log(
    'Carousel from tip',
    Math.round(performance.now() - start),
    'ms',
    carousel.data.length,
    'bytes',
  )
  await button('Open projects').click()
  start = performance.now()
  await button('Clay workshop').click()
  await button('Use template').click()
  await tool('Saved locally · Ctrl+S').waitFor()
  const clip = await exportFile('clip', 'mp4')
  console.log('Clip', Math.round(performance.now() - start), 'ms', clip.data.length, 'bytes')
  const info = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', clip.file]),
  )
  const stream = info.streams[0]
  assert.deepEqual(
    [stream.width, stream.height, stream.codec_name, Number(stream.nb_frames)],
    [1080, 1350, 'h264', 150],
  )
  assert.equal(info.streams.length, 1)
  console.log('Silent clip', stream.avg_frame_rate, stream.duration, stream.nb_frames)
} finally {
  await browser.close()
}
