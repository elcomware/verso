import { openProjectFileAction } from '../helpers/project-file-menu.mjs'
import { openExportFormats } from '../helpers/poster-export.mjs'
import {projectInput} from '../helpers/native.mjs'
import {designFolds} from '../helpers/design-folds.mjs'
import { cleanDesign } from '../helpers/clean-design.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
// Linux workflow proofs against the locally packaged server.
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { unzipSync } from 'fflate'
import { build } from 'esbuild'
import { createProject, makePage, templates } from '../../src/features/projects/model.ts'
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
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const board = $('.pe-board canvas')
  const save = async () => {
    await board.waitFor()
    await saveLocal(page, false)
  }
  // The page picker now lists carousel slides. Import the original photo and
  // checklist designs so the crop, copy and export checks use identical layers.
  const fixtures = await build({
    entryPoints: ['src/features/catalog/editions.ts'], bundle: true, write: false,
    format: 'esm', loader: { '.jpg': 'dataurl' },
  })
  const { editions } = await import('data:text/javascript;base64,' +
    Buffer.from(fixtures.outputFiles[0].contents).toString('base64'))
  const newDesign = async (name) => {
    if (!await $('.ss-projects').isVisible()) await $('.pe-head').getByRole('button', { name: /^(My projects|Mes projets)$/ }).click()
    const project = createProject()
    project.name = name
    project.pages = [editions.find(e => e.name === name)?.page ??
      makePage(templates.findIndex(t => t.name === name))]
    await $('.ss-projects input[accept*=".verso,"]').setInputFiles(projectInput(project))
    await save()
  }
  async function copyField(id, value) {
    // Imported copies and duplicated slides get new layer IDs.
    const name = { title: 'Headline', body: 'Supporting text', footer: 'Footer' }[id]
    const layer = $('.pe-board [data-layer][aria-label="' + name + '"]')
    if (await layer.isVisible()) await layer.tap()
    else await tool('Select ' + name).tap()
    const editor = label('Selected text')
    if (!(await editor.isVisible())) {
      const content = page.locator('.pe-inspect .ss-tabs').getByRole('button', { name:/^(Content|Contenu)$/ })
      await content.tap()
      await designFolds(page, await content.textContent())
    }
    await editor.tap()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(value)
    assert.equal(await editor.inputValue(), value)
  }
  async function setNumber(name, value) {
    await label(name).fill(String(value))
    await label(name).blur()
  }
  const exportFile = async (stem, ext) => {
    await button('Export').click()
    const formats = await openExportFormats(page)
    const options = { png: 'PNG Current page', zip: 'PNG + JPEG carousel', mp4: 'MP4 motion' }
    await formats.getByRole('button', { name: options[ext] }).click()
    const event = page.waitForEvent('download', { timeout: 100000 })
    await button('Save ' + ext.toUpperCase()).click()
    const file = out + '/' + stem + '.' + ext
    const download = await Promise.race([
      event,
      $('.dialog [role=alert]')
        .waitFor({ timeout: 100000 })
        .then(async () => {
          throw Error(await $('.dialog [role=alert]').innerText())
        }),
    ])
    await download.saveAs(file)
    const data = await readFile(file)
    return { file, data }
  }
  const compare = async (w, h) => {
    await $('.pe-board canvas[width="' + w + '"][height="' + h + '"]').waitFor()
    const { data } = await exportFile('proof-' + w, 'png')
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [w, h])
    const preview = await board.evaluate((c) => c.toDataURL().split(',')[1])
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
  await cleanDesign(page, url)
  await page.goto(url + '/#projects')
  if (process.env.STUDIO_EXAMPLE) {
    await button('Shared with me').click()
    const picker = page.waitForEvent('filechooser')
    await openProjectFileAction(page,'Import project')
    await (await picker).setFiles(process.env.STUDIO_EXAMPLE)
    await save()
    const base = await stored()
    const prior = base.pages[0]
    assert.equal(prior.logo, 'full')
    await label('Language').selectOption('fr')
    await copyField('title', 'À votre service')
    await copyField('body', 'Une solution pour votre équipe.')
    await copyField('footer', 'Réservez un appel')
    const photos = async () => {
      await button('Backgrounds').tap()
      await button('Photo backgrounds').tap()
    }
    await photos()
    await page.getByLabel('Add a photo', { exact: true }).setInputFiles('../assets/builtin/images/photographs/facade.jpg')
    await $('img.photoPreview').waitFor()
    await button('Close tools').tap()
    await tool('Annuler').tap()
    await photos()
    assert.equal(await $('img.photoPreview').count(), 0)
    await button('Close tools').tap()
    await tool('Rétablir').tap()
    await photos()
    await $('img.photoPreview').waitFor()
    await button('Close tools').tap()
    await save()
    const changed = await stored()
    await page.reload()
    await board.waitFor()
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
  }
  await newDesign('Courtyard stay')
  const original = await stored()
  await $('.pe-board [data-layer][aria-label="Photograph"]').tap({ position: { x: 60, y: 80 } })
  await page.locator('.pe-inspect .ss-tabs').getByText('Content', {exact:true}).tap()
  await designFolds(page,'Content')
  await button('Replace image').tap()
  await label('Upload images').setInputFiles('../assets/builtin/images/photographs/facade.jpg')
  await button('Preview facade').tap()
  await button('Choose image').tap()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.locator('.pe-inspect .ss-tabs').getByText('Photo', {exact:true}).tap()
  await designFolds(page,'Framing')
  await setNumber('Vertical', 32)
  await setNumber('Zoom', 101)
  await save()
  const cropped = (await stored()).pages[0]
  assert.equal(cropped.layers[0].cropY, 0.32)
  assert.equal(cropped.layers[0].zoom, 1.01)
  assert.ok(cropped.layers[0].photo !== original.pages[0].layers[0].photo)
  const text = (p) => p.layers.filter((l) => l.kind === 'text')
  assert.deepEqual(text(cropped), text(original.pages[0]))
  await $('.pe-board [data-layer][aria-label="Panel"]').click({ position: { x: 6, y: 6 } })
  await page.locator('.pe-inspect .ss-tabs').getByText('Layout', {exact:true}).tap()
  await designFolds(page,'Position')
  await setNumber('Opacity', 80)
  await save()
  assert.equal((await stored()).pages[0].layers[1].opacity, 0.8)
  await tool('Undo').tap()
  await save()
  assert.deepEqual((await stored()).pages[0], cropped)
  await tool('Redo').tap()
  await save()
  await page.reload()
  await board.waitFor()
  await compare(1080, 1350)
  await page.locator('.platform-trigger').tap()
  await $('.format').filter({ hasText: '1200' }).tap()
  await page.locator('.platform-settings footer button').click()
  await save()
  await page.reload()
  await board.waitFor()
  await compare(1200, 630)
  console.log(
    'Offline portrait and wide photo replacement, crop, focus, overlay, undo and exported pixels passed.',
  )
  let start = performance.now()
  await newDesign('Website checklist')
  await copyField('title', 'Check the links')
  await copyField('body', 'Open every menu link on a phone before launch.')
  await copyField('footer', 'Save this checklist')
  await save()
  const tip = await exportFile('tip', 'png')
  console.log('Tip', Math.round(performance.now() - start), 'ms', tip.data.length, 'bytes')
  start = performance.now()
  for (const title of ['Open the menu', 'Follow each link', 'Try the form', 'Fix broken links']) {
    await tool('Duplicate page').click()
    await copyField('title', title)
  }
  await save()
  const carousel = await exportFile('carousel', 'zip')
  const files = unzipSync(carousel.data)
  assert.equal(Object.keys(files).length, 16)
  console.log(
    'Carousel from tip',
    Math.round(performance.now() - start),
    'ms',
    carousel.data.length,
    'bytes',
  )
  const campaign = await stored()
  assert.deepEqual(
    campaign.pages.map((pg) => pg.en.title),
    ['Check the links', 'Open the menu', 'Follow each link', 'Try the form', 'Fix broken links'],
  )
  assert.ok(campaign.pages.every((pg) => pg.en.footer === 'Save this checklist'))
  assert.deepEqual(
    JSON.parse(Buffer.from(files['manifest.json'])).pages.map((pg) => pg.id),
    campaign.pages.map((pg) => pg.id),
  )
  start = performance.now()
  await newDesign('Clay workshop')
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
  assert.equal(stream.avg_frame_rate, '30/1')
  assert.equal(Number(stream.duration), 5)
  assert.deepEqual(errors, [])
  console.log('Silent clip', stream.avg_frame_rate, stream.duration, stream.nb_frames)
} finally {
  await browser.close()
}
