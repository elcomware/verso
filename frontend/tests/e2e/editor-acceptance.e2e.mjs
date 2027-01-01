import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
import { openProjectFileAction } from '../helpers/project-file-menu.mjs'
import { envelope, readVisual } from '../helpers/native.mjs'
import { projectMime } from '../../src/ports/nativeFiles.ts'
import { importProject } from '../../src/features/projects/model.ts'
import { unzipSync } from 'fflate'
import { designFolds } from '../helpers/design-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
// EW-093–098. Use the production editor on a new local profile.
// Only the plan response is simulated. No account, purchase or network provider is needed.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { PDFDocument, PDFName } from 'pdf-lib'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const work = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(work, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--disable-gpu'],
})
const page = await browser.newPage({
  viewport: { width: 1410, height: 900 },
  hasTouch: true,
  acceptDownloads: true,
})
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const $ = (s) => page.locator(s)
const tool = (t) => page.getByTitle(t, { exact: true })
const board = $('.pe-board canvas[width="1080"]')
const save = async () => {
  await $('.pe-board canvas').first().waitFor()
  await saveLocal(page)
}
const api = async (path = '') => (await page.request.get(url + '/api/projects' + path)).json()
const current = async () => await api('/' + (await api())[0].id)
const first = async () => (await current()).pages[0]
const field = (name) => $('.pe-inspect').getByLabel(name, { exact: true })
const hit = (id) => $('[data-layer="' + id + '"]')
const editor = $('.direct-copy')
const press = (k) => page.keyboard.press(k)
const output = async (ext) => {
  await tool('Export').click()
  await $('.types button').nth(['png', 'jpg', 'webp', 'pdf', 'zip', 'mp4', 'verso'].indexOf(ext)).click()
  const pending = page.waitForEvent('download', { timeout: 90000 })
  await page.getByRole('button', { name: ext==='verso'?'Save backup':'Save ' + ext.toUpperCase(), exact: true }).click()
  const d = await pending
  if(ext==='mp4'){
    const result=page.locator('dialog.vm-result')
    await result.getByRole('button',{name:'Done',exact:true}).click()
    await result.waitFor({state:'hidden'})
  }
  assert.ok(d.suggestedFilename().endsWith('.' + ext))
  const f = work + '/formatted.' + ext
  await d.saveAs(f)
  return readFile(f)
}
const importFile = async (buffer) => {
  const choose = page.waitForEvent('filechooser')
  await openProjectFileAction(page,'Import project')
  await (await choose).setFiles({ name: 'project.verso', mimeType: projectMime, buffer })
}
function checkCopy(copy, original) {
  assert.notEqual(copy.id, original.id)
  const used = new Set(original.pages.flatMap((p) => [p.id, ...(p.layers || []).map((l) => l.id)]))
  const checkId = (id) => {
    assert.ok(id && !used.has(id), 'Imported pages and layers need unique new IDs')
    used.add(id)
  }
  const content = (pages) => pages.map(({ id, layers, ...rest }) => ({
    ...rest, layers: layers?.map(({ id, ...layer }) => layer),
  }))
  for (const p of copy.pages) {
    checkId(p.id)
    for (const layer of p.layers || []) checkId(layer.id)
  }
  assert.deepEqual(content(copy.pages), content(original.pages))
}
try {
  assert.deepEqual(await api(), [], 'Start with an empty data directory')
  await page.route('**/api/billing', (route) =>
    route.fulfill({ json: { tier: 'pro', configured: true, sandbox: true, activated: true } }),
  )
  await page.goto(url + '/#canvas')
  await board.waitFor()
  // Save an explicit edit on the new canvas. The templates drawer now lists library designs.
  await hit('title').dblclick()
  await editor.waitFor()
  await page.keyboard.insertText('Project announcement')
  await tool('Finish editing').click()
  await page.locator('[data-outline-path="item-body"]').click()
  await designFolds(page, 'Content')
  await field('Selected text').fill('A short update')
  await save()
  const initial = await first()
  await hit('title').dblclick()
  await editor.waitFor()
  await page.keyboard.insertText('Départ')
  await press('Enter')
  await page.keyboard.insertText('Lomé')
  assert.equal(await editor.textContent(), 'Départ\nLomé')
  await save()
  await press('Escape')
  await editor.waitFor({ state: 'detached' })
  await save()
  assert.deepEqual(await first(), initial, 'Cancel must undo even an autosaved inline edit')
  assert.ok(await tool('Redo').isDisabled())
  await hit('title').focus()
  await press('Enter')
  await editor.waitFor()
  await page.keyboard.insertText('Départ')
  await press('Enter')
  await page.keyboard.insertText('Lomé')
  await press('Control+Enter')
  await save()
  assert.equal((await first()).en.title, 'Départ\nLomé')
  assert.deepEqual((await first()).fr, initial.fr)
  await tool('Undo').click()
  await save()
  assert.deepEqual(await first(), initial, 'One undo must restore the entire edit')
  await page.setViewportSize({ width: 390, height: 844 })
  await hit('title').tap()
  await hit('title').tap()
  await editor.waitFor()
  await page.keyboard.insertText('Lomé')
  await tool('Cancel edits').tap()
  await save()
  assert.deepEqual(await first(), initial)
  await page.setViewportSize({ width: 1410, height: 900 })
  console.log(
    'EW-094 passed: mouse, keyboard, touch, accents, line breaks, cancel after save, grouped undo, French intact',
  )

  // The actual paste handler receives competing plain and rich clipboard formats.
  await hit('body').dblclick()
  await editor.waitFor()
  await editor.evaluate((el) => {
    const data = new DataTransfer()
    data.setData('text/plain', 'Visit Lomé')
    data.setData('text/html', '<b>Visit</b> <a href="https://invalid.example">Lomé</a>')
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    )
  })
  assert.equal(await editor.textContent(), 'Visit Lomé')
  assert.equal(await editor.locator('a,b').count(), 0)
  await press('End')
  for (let i = 0; i < 4; i++) await press('Shift+ArrowLeft')
  const range = async () => assert.equal(await page.evaluate(() => getSelection().toString()), 'Lomé')
  await range()
  await chooseFont(page.getByLabel('Font family'),'Montserrat')
  await range()
  const change = async (target, value) => {
    await target.fill(String(value))
    await target.press('Enter')
    assert.equal(await target.inputValue(), String(value))
  }
  await change(page.getByLabel('Font size', { exact: true }), 62)
  await range()
  await page.locator('.ss-tabs').getByRole('button',{name:'Type',exact:true}).click()
  await designFolds(page, 'Typography')
  await change(field('Line height'), 120)
  await change(field('Tracking'), 1)
  await page.getByLabel('Text alignment', { exact: true }).selectOption('center')
  await range()
  for (const name of ['Bold', 'Italic', 'Underline']) {
    await tool(name).click()
    await range()
  }
  await page.getByLabel('Text colour').fill('#ff1744')
  await range()
  await tool('Finish editing').click()
  await save()
  const styled = await first()
  const body = styled.layers.find((l) => l.id === 'body')
  assert.deepEqual(body.runs.en, [
    { from: 6, to: 10, typeface: 'Montserrat', bold: true, italic: true, underline: true, ink: '#ff1744' },
  ])
  assert.equal(body.align, 'center')
  assert.equal(body.face, initial.layers?.find(l => l.id === 'body')?.face, 'The unselected words keep their face')
  assert.equal(body.runs.fr, undefined)
  assert.equal(body.leading, 1.2)
  assert.equal(body.tracking, 1)
  assert.equal(body.size, 62)
  assert.deepEqual(styled.fr, initial.fr)
  await page.reload()
  await board.waitFor()
  await hit('body').dblclick()
  const baseInk = await editor.evaluate((n) => n.style.color)
  assert.notEqual(baseInk, 'rgb(255, 23, 68)')
  assert.deepEqual(
    await editor
      .locator('span')
      .evaluateAll((nodes) =>
        nodes.map((n) => [
          n.textContent,
          n.style.fontWeight,
          n.style.fontStyle,
          n.style.textDecoration,
          n.style.color,
        ]),
      ),
    [
      ['Visit ', '400', 'normal', 'none', baseInk],
      ['Lomé', '700', 'italic', 'underline', 'rgb(255, 23, 68)'],
    ],
  )
  await tool('Finish editing').click()
  console.log(
    'EW-095 text range retained through font, size, spacing, alignment, emphasis and colour changes',
  )
  await page.screenshot({ path: work + '/screen.png' })
  const png = await output('png')
  const pdf = await PDFDocument.load(await output('pdf'))
  const resources = pdf.getPage(0).node.Resources().lookup(PDFName.of('XObject'))
  const jpg = Buffer.from(resources.lookup(resources.keys()[0]).getContents())
  await output('mp4')
  // Compare the coloured glyphs AND the underline across the actual exported files.
  // Allow lossy compression and antialiasing around the boundaries.
  const mask = (buf) => {
    const rgb = execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        buf ? 'pipe:0' : work + '/formatted.mp4',
        '-frames:v',
        '1',
        '-threads',
        '1',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgb24',
        'pipe:1',
      ],
      { input: buf, maxBuffer: 6 * 1024 * 1024 },
    )
    assert.equal(rgb.length, 1080 * 1350 * 3)
    const pixels = new Set(),
      rows = new Map()
    for (let i = 0; i < rgb.length; i += 3) {
      if (rgb[i] - rgb[i + 1] < 105 || rgb[i] - rgb[i + 2] < 75) continue
      pixels.add(i)
      const y = Math.floor(i / (3 * 1080))
      rows.set(y, 1 + (rows.get(y) || 0))
    }
    assert.ok(pixels.size > 1100, 'Coloured glyphs must be present')
    assert.ok(Math.max(...rows.values()) > 135, 'Continuous underline must be present')
    return pixels
  }
  const reference = mask(png)
  for (const [kind, data] of [
    ['PDF', jpg],
    ['MP4', undefined],
  ]) {
    const actual = mask(data)
    const overlap =
      [...reference].filter((i) => actual.has(i)).length / Math.max(reference.size, actual.size)
    console.log(kind, 'glyph overlap', overlap.toFixed(3))
    assert.ok(overlap > 0.85)
  }
  console.log(
    'EW-096 passed: plain paste, isolated styling, reload and PNG / PDF image / MP4 first frame parity',
  )
  const dimensions = async (id) =>
    hit(id).evaluate((n) => ['left', 'top', 'width', 'height'].map((k) => parseFloat(n.style[k])))
  const ids = {}
  for (const name of ['text', 'rectangle', 'ellipse', 'line', 'image']) {
    await tool(name==='text'?'Text':name==='image'?'Media':'Shapes').click()
    if (name === 'image') {
      await $('.object-panel input[type=file]').setInputFiles(
        fileURLToPath(new URL('../../../assets/builtin/images/photographs/chair.jpg', import.meta.url)),
      )
    } else if(name!=='text') await tool('Add ' + name).click()
    await $(
      '.hit.picked[aria-label="' +
        (name === 'image' ? 'Image' : name.charAt(0).toUpperCase() + name.slice(1)) +
        '"]',
    ).waitFor()
    if (name === 'text') await tool('Finish editing').click()
    else {
      assert.equal(await page.getByLabel('Font family').count(), 0)
      assert.equal(await tool('Bold').count(), 0)
      assert.equal(await field('Tracking').count(), 0)
    }
    const id = await $('.hit.picked').getAttribute('data-layer')
    ids[name] = id
    const before = await dimensions(id)
    await hit(id).focus()
    await press('Shift+ArrowRight')
    const moved = await dimensions(id)
    assert.ok(moved[0] > before[0])
    await tool('Resize layer').focus()
    await press('ArrowRight')
    const resized = await dimensions(id)
    assert.ok(resized[2] > moved[2])
    await tool('Undo').click()
    assert.deepEqual(await dimensions(id), moved)
    await tool('Undo').click()
    assert.deepEqual(await dimensions(id), before)
    await tool('Redo').click()
    await tool('Redo').click()
    assert.deepEqual(await dimensions(id), resized)
    await tool('Duplicate object').click()
    const duplicate = await $('.hit.picked').getAttribute('data-layer')
    assert.notEqual(duplicate, id)
    const duplicated = await dimensions(duplicate)
    await tool('Delete object').click()
    assert.equal(await hit(duplicate).count(), 0)
    assert.deepEqual(await dimensions(id), resized)
    await tool('Undo').click()
    assert.deepEqual(await dimensions(duplicate), duplicated)
    await tool('Redo').click()
    assert.equal(await hit(duplicate).count(), 0)
  }
  console.log(
    'EW-095 + EW-097 passed: no text tools on non-text objects, all five object transforms, duplicate/delete and undo/redo',
  )
  if (!(await $('.pe-tree').isVisible())) await tool('Layers').click()
  await tool('Select Rectangle').click()
  assert.equal(await $('.hit.picked').getAttribute('data-layer'), ids.rectangle)
  await designFolds(page, 'Layer order')
  await tool('Bring forward').click()
  await tool('Hide Rectangle').click()
  await tool('Lock Rectangle').click()
  await save()
  await page.reload()
  await board.waitFor()
  if (!(await $('.pe-tree').isVisible())) await tool('Layers').click()
  assert.equal(await hit(ids.rectangle).count(), 0)
  await tool('Show Rectangle').click()
  await tool('Select Rectangle').click()
  await designFolds(page, 'Position')
  assert.ok(await field('X').isDisabled())
  const locked = await dimensions(ids.rectangle)
  await press('ArrowLeft')
  await press('Delete')
  assert.deepEqual(await dimensions(ids.rectangle), locked)
  const order = await $('.pe-layer button[title^="Select "]').evaluateAll((nodes) =>
    nodes.map((n) => n.title),
  )
  assert.ok(order.indexOf('Select Rectangle') < order.indexOf('Select Ellipse'))
  await tool('Unlock Rectangle').click()
  await save()
  await page.reload()
  await board.waitFor()
  if (!(await $('.pe-tree').isVisible())) await tool('Layers').click()
  await tool('Select Rectangle').click()
  await designFolds(page, 'Position')
  assert.ok(await field('X').isEnabled())
  assert.deepEqual(await dimensions(ids.rectangle), locked)
  console.log(
    'EW-098 passed: select covered shape, raise, hide, lock, reload, show, protected edits and unlock',
  )
  const doc = await current()
  const buffer = await output('verso')
  const backup = readVisual(buffer)
  const manifest = JSON.parse(Buffer.from(unzipSync(buffer)['manifest.json']))
  delete manifest.files // Recalculate file sizes and hashes for modified test documents.
  // Keep the real export's font inventory, including fonts from inline runs.
  const edited = (doc) => envelope(
    { ...manifest, projectId: doc.id, name: doc.name },
    { 'project.json': Buffer.from(JSON.stringify(doc)) },
  )
  await tool('My projects').click()
  const invalid = structuredClone(backup)
  invalid.pages[0].layers[1].id = invalid.pages[0].layers[0].id
  await importFile(edited(invalid))
  await page.getByText('Invalid text formatting or layer geometry.').waitFor()
  assert.deepEqual(await current(), doc)
  assert.equal((await api()).length, 1)
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click()
  await importFile(buffer)
  await save()
  await page.reload()
  await board.waitFor()
  const restored = await current()
  checkCopy(restored, doc)
  assert.deepEqual((await api('/' + doc.id)).pages, doc.pages)
  // Migrate the original schema 1 data before placing it in a schema 2 .verso file.
  const legacy = { ...backup, schema: 1, pages: [{ ...initial, style: 5, logo: 'full' }] }
  delete legacy.pages[0].brand
  await tool('My projects').click()
  const converted = importProject(JSON.stringify(legacy))
  assert.equal(converted.schema, 2)
  assert.deepEqual(converted.pages, legacy.pages)
  await importFile(edited(converted))
  await save()
  await page.reload()
  await board.waitFor()
  const migrated = await current()
  assert.equal(migrated.schema, 2)
  checkCopy(migrated, legacy)
  console.log(
    'EW-093 passed: SQLite + JSON round trip, English, French, ordered IDs, rich text, invalid import and legacy schema conversion',
  )

  // A correct data URL prefix does not guarantee a decodable image. Rejection
  // must leave the workspace and all previously saved projects untouched.
  const beforeDamage = await api()
  await tool('My projects').click()
  const damaged = structuredClone(backup)
  damaged.pages[0].layers.find((l) => l.kind === 'image').photo = 'data:image/jpeg;base64,AA=='
  await importFile(edited(damaged))
  const rejected = page.getByText('The project contains a damaged image.', { exact: true })
  await rejected.or($('.pe-root')).first().waitFor()
  assert.ok(await rejected.isVisible(), 'Do not open a project that contains a damaged JPEG')
  assert.deepEqual(await api(), beforeDamage)
  assert.deepEqual(await api('/' + doc.id), doc)
  assert.deepEqual(errors, [])
} catch (e) {
  console.log('Page errors', errors)
  await page.screenshot({ path: work + '/failure.png' })
  throw e
} finally {
  await browser.close()
}
