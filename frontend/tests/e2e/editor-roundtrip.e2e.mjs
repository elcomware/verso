// A fresh loopback profile. No catalogue images, account or network services are required.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createProject, blankPage } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/editor-roundtrip'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, hasTouch: true })
const errors = []
context.on('page', p => p.on('pageerror', e => errors.push(e.message)))
context.setDefaultTimeout(14000)
const project = { ...createProject(), name: 'Workshop · Lomé', pages: [{ ...blankPage(), duration: 2 }] }
const api = base + '/api/projects/' + project.id
let page = await context.newPage()
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const field = (name, root = page) => root.getByLabel(name, { exact: true })
const tool = (name, root = page) => root.getByTitle(name, { exact: true })
const area = selector => page.locator(selector)
const press = key => page.keyboard.press(key)
const shot = name => page.screenshot({ path: out + '/' + name + '.png' })
const pagePicker=async()=>{
  await area('.pe-pages > button').first().click()
  const modal=page.getByRole('dialog',{name:'Studio board',exact:true})
  await modal.waitFor()
  return modal
}
const choosePage=async n=>{
  const modal=await pagePicker()
  await modal.locator('button[data-board-page][title="Page '+n+'"]').click()
  await button('Open in Focus',modal).click()
  await modal.waitFor({state:'hidden'})
}
const open = async () => {
  await page.goto(base + '/#canvas')
  await area('.pe-board canvas[width="1080"]').waitFor()
}
const save = async () => {
  await saveLocal(page)
  const response = await page.request.get(api)
  assert.ok(response.ok())
  return response.json()
}

async function insert() {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const c = canvas.getContext('2d')
    c.fillStyle = '#126d71'
    c.fillRect(0, 0, 640, 480)
    c.fillStyle = '#ffb050'
    c.beginPath()
    c.arc(425, 177, 97, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#f9edd2'
    c.beginPath()
    c.moveTo(0, 445)
    c.lineTo(214, 124)
    c.lineTo(436, 445)
    c.fill()
    return canvas.toDataURL().split(',')[1]
  })
  await tool('Layouts').click()
  await button('Photo & list').click()
  await button('My uploads').click()
  await field('Upload images').setInputFiles({
    name: 'workshop.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  })
  await area('.ml-full img[alt="workshop"]').waitFor()
  await button('Choose image').click()
  await tool('Select group Photo & list').click()
  const group = area('.pe-group-inspector')
  // Property groups start closed.
  await group.getByRole('button', { name: /^Position & size/ }).click()
  for (const [label, value] of [['Width', 864], ['X', 108], ['Y', 316]]) {
    const input = field(label, group)
    await input.fill(String(value))
    await input.press('Enter')
    assert.equal(+await input.inputValue(), value)
  }
  await shot('position')
}

async function edit(lang, before, text, word) {
  await button(before, area('.pe-tree .pe-layer')).click()
  await button('Edit on canvas').click()
  const editor = area('.direct-copy')
  await editor.waitFor()
  assert.equal(await editor.textContent(), before)
  await press('Control+a')
  await page.keyboard.insertText(text)
  await press('Home')
  for (let i = 0; i < word.length; i++) await press('Shift+ArrowRight')
  assert.equal(await page.evaluate(() => getSelection().toString()), word)
  await press('Control+i')
  const span = editor.locator('span').first()
  assert.equal(await span.textContent(), word)
  assert.equal(await span.evaluate(el => el.style.fontStyle), 'italic')
  await shot('range-' + lang)
  await button('Finish editing').click()
  await editor.waitFor({ state: 'detached' })
}

async function copiedPage(heading) {
  await button('Back to canvas').click()
  await tool('Lock Meet the team').click()
  await tool('Select group Photo & list').click()
  assert.ok(await field('Width', area('.pe-group-inspector')).isDisabled())
  assert.ok(await tool('Delete group Photo & list').isDisabled())
  await tool('Copy group').click()
  const pagesPicker=await pagePicker()
  const firstCard=pagesPicker.locator('[data-board-page][aria-pressed=true]')
  const beforePage=await firstCard.getAttribute('data-board-page')
  await tool('Add page',pagesPicker).click()
  await pagesPicker.locator('[data-board-page]').nth(1).waitFor()
  await pagesPicker.locator('[data-board-page]').nth(1).and(pagesPicker.locator('[aria-pressed=true]')).waitFor()
  const newCard=pagesPicker.locator('[data-board-page][aria-pressed=true]')
  assert.equal(await pagesPicker.locator('[data-board-page]').count(),2)
  assert.notEqual(await newCard.getAttribute('data-board-page'),beforePage)
  const selectedId=await newCard.getAttribute('data-board-page')
  assert.equal(await pagesPicker.locator('[data-board-page]').nth(1).getAttribute('data-board-page'),selectedId)
  await tool('Close',pagesPicker).click()
  await pagesPicker.waitFor({state:'hidden'})
  await tool('Paste layers').click()
  await tool('Select group Photo & list copy').waitFor()
  assert.ok(await tool('Delete group Photo & list copy').isDisabled())
  await tool('Unlock Meet the team copy').click()
  await tool('Delete group Photo & list copy').click()
  await tool('Select group Photo & list copy').waitFor({ state: 'detached' })
  await tool('Undo').click()
  await tool('Select group Photo & list copy').waitFor()
  const { pages } = await save()
  assert.equal(pages.length, 2)
  const [first, second] = pages.map(pg => pg.layers.filter(l => l.folderId))
  assert.equal(first.length, 14)
  assert.equal(second.length, first.length)
  assert.equal(first.find(l => l.en === 'Meet the team').locked, true)
  assert.ok(!second.find(l => l.en === 'Meet the team').locked)
  const duplicated = second.find(l => l.en === heading.en)
  assert.notEqual(duplicated.folderId, heading.folderId)
  assert.notEqual(duplicated.ancestors[0].id, heading.ancestors[0].id)
  for (const [i, a] of first.entries()) {
    const b = second[i]
    assert.notEqual(a.id, b.id)
    for (const key of ['kind', 'en', 'fr', 'runs', 'photo', 'window', 'size', 'x', 'y', 'w', 'h'])
      if (typeof a[key] === 'number') assert.ok(Math.abs(a[key] - b[key]) < 1e-9, a.name + ' ' + key)
      else assert.deepEqual(b[key], a[key], a.name + ' ' + key)
  }
  await choosePage(1)
}

async function offlineCopy() {
  await button('Project options').click()
  await button('Offline drafts').click()
  await button('Save and open offline copy').click()
  const bookmark = base + '/offline/studio.html#canvas'
  await page.waitForURL(bookmark, { timeout: 25000 })
  await button('Continue editing').click()
  await page.close()
  await context.setOffline(true)
  page = await context.newPage()
  const response = await page.goto(bookmark)
  assert.ok(response.fromServiceWorker())
  await button('Continue editing').click()
  await tool('Unlock Meet the team').waitFor()
  await choosePage(2)
  await tool('Select Fresh starts copy').click()
  await field('Language').selectOption('fr')
  await button('Écrire demain copy', area('.pe-tree .pe-layer')).click()
  await shot('offline-copy')
  await page.close()
  await context.setOffline(false)
  page = await context.newPage()
  await open()
  await choosePage(2)
  await tool('Delete current page').click()
  await button('Delete page').click()
  assert.equal((await save()).pages.length, 1)
  await page.close()
  page = await context.newPage()
  await open()
}

const width = 1080, height = 1350, frameSize = width * height * 3
const frames = [14, 15, 44, 45]

async function download(lang, kind) {
  await button(lang === 'fr' ? 'Exporter' : 'Export').click()
  const formats = area('.types')
  await formats.getByRole('button', { name: kind === 'png' ? /^PNG Current page/ : /^MP4 motion/ }).click()
  const pending = page.waitForEvent('download', { timeout: 90000 })
  await button(lang === 'fr' && kind === 'mp4' ? 'Enregistrer le MP4' : 'Save ' + kind.toUpperCase()).click()
  const path = out + '/' + lang + '.' + kind
  await (await pending).saveAs(path)
  const { streams } = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path]),
  )
  assert.equal(streams.length, 1)
  const [stream] = streams
  assert.deepEqual([stream.width, stream.height], [width, height])
  if (kind === 'mp4') {
    const result = area('dialog.vm-result')
    await result.getByRole('button', { name: lang === 'fr' ? 'Terminé' : 'Done' }).click()
    await result.waitFor({ state: 'hidden' })
    assert.equal(stream.codec_name, 'h264')
    assert.deepEqual([Number(stream.nb_frames), Number(stream.duration)], [60, 2])
  } else assert.equal(stream.codec_name, 'png')
  const select = kind === 'png' ? [] : ['-vf', "select='" + frames.map(n => 'eq(n,' + n + ')').join('+') + "'"]
  const rgb = execFileSync('ffmpeg', [
    '-v', 'error', '-threads', '2', '-i', path, ...select, '-vsync', '0',
    '-pix_fmt', 'rgb24', '-threads', '1', '-f', 'rawvideo', '-',
  ], { maxBuffer: frameSize * (frames.length + 1) })
  assert.equal(rgb.length, frameSize * (kind === 'png' ? 1 : frames.length))
  return rgb
}

function box(layer, rows) {
  return [Math.round(layer.x * width), Math.round(layer.y * height), Math.round(layer.w * width), rows]
}
function count(rgb, [x, y, w, h], test) {
  let n = 0
  for (let row = y; row < y + h; row++)
    for (let col = x; col < x + w; col++) {
      const i = 3 * (row * width + col)
      if (test(rgb, i)) n++
    }
  return n
}

// Wait for the scaled monitor's asynchronous paint, checking actual ink at the
// half-open window's end and one frame earlier.
async function checkMonitor(heading, visible) {
  await page.waitForFunction(({ x, y, w, visible }) => {
    const canvas = document.querySelector('.pm-monitor canvas')
    if (!canvas || canvas.width < 360) return false
    const ctx = canvas.getContext('2d')
    const bytes = ctx.getImageData(x * canvas.width, y * canvas.height,
      w * canvas.width, 88 * canvas.height / 1350).data
    let ink = 0
    for (let i = 0; i < bytes.length; i += 4)
      if (bytes[i] < 128 && bytes[i + 1] < 128 && bytes[i + 2] < 128 && bytes[i + 3]) ink++
    return visible ? ink > 200 : ink === 0
  }, { x: heading.x, y: heading.y, w: heading.w, visible })
  await shot(visible ? 'visibility' : 'visibility-end')
}

async function prove(lang, layers) {
  const find = name => layers.find(l => l.folderId && l.name === name)
  const title = box(find('Headline'), 88)
  const photo = box(find('Photo'), Math.round(find('Photo').h * height))
  const point = box(find('Point'), 65)
  assert.equal(find('Point').folderName, 'Key points')
  assert.equal(find('Point').ancestors[0].id, find('Headline').ancestors[0].id)
  assert.equal(find('Photo').folderId, find('Headline').folderId)
  assert.ok(photo[0] < point[0] && photo[1] < title[1])
  const ink = (p, i) => p[i] < 128 && p[i + 1] < 128 && p[i + 2] < 128
  const teal = (p, i) => p[i] < 48 && p[i + 1] > 90 && p[i + 2] > 90
  await field('Language').selectOption(lang)
  await button(find('Headline')[lang], area('.pe-tree .pe-layer')).click()
  await shot('reopened-' + lang)
  const png = await download(lang, 'png')
  const preview = await area('.pe-board canvas[width="1080"]').evaluate(canvas => canvas.toDataURL().split(',')[1])
  const pixels = execFileSync('ffmpeg', [
    '-v', 'error', '-i', 'pipe:0', '-pix_fmt', 'rgb24', '-threads', '1', '-f', 'rawvideo', '-',
  ], { input: Buffer.from(preview, 'base64'), maxBuffer: frameSize + 1024 })
  // The default export includes a Studio mark below the design. Check the
  // entire card and both side margins at native resolution.
  const card = find('Paper')
  const start = Math.floor(card.y * height) * width * 3
  const end = Math.ceil((card.y + card.h) * height) * width * 3
  assert.ok(png.subarray(start, end).equals(pixels.subarray(start, end)),
    lang + ' Canvas pixels differ from decoded PNG')
  const reference = count(png, title, ink)
  assert.ok(reference > 1000)
  assert.ok(count(png, point, ink) > 300)
  assert.ok(count(png, photo, teal) > photo[2] * photo[3] * 0.5)
  const film = await download(lang, 'mp4')
  const coverage = frames.map((n, index) => {
    const frame = film.subarray(index * frameSize, (index + 1) * frameSize)
    const active = n >= 15 && n < 45
    const pixels = count(frame, title, ink)
    // H.264 introduces small changes at edges. Compare masks for each region
    // independently so a missing or misplaced word cannot hide in the margins.
    for (const [bounds, test] of [[title, ink], [point, ink], [photo, teal]]) {
      if (!active && bounds === title) {
        assert.equal(pixels, 0, lang + ' headline still visible at frame ' + n)
        continue
      }
      const delta = count(frame, bounds, (p, i) => test(p, i) !== test(png, i))
      assert.ok(delta < 0.08 * count(png, bounds, test), lang + ' mismatch at frame ' + n + ', box ' + bounds)
    }
    return pixels
  })
  console.log(lang, '1080×1350 PNG / silent 60-frame H.264 at 2 s. Headline ink pixels:', reference,
    'PNG,', coverage, 'at MP4 frames', frames)
  return reference
}

try {
  assert.ok((await page.request.put(api, { data: project })).ok())
  await open()
  await insert()
  await edit('en', 'A new chapter', 'Fresh starts', 'Fresh')
  await field('Language').selectOption('fr')
  await edit('fr', 'Un nouveau départ', 'Écrire demain', 'Écrire')
  await field('Language').selectOption('en')
  await tool('Select Fresh starts').click()
  await button('Video editor').click()
  const videoLayers=area('.pm-bin .ss-layers-bar .ss-outline-title')
  await videoLayers.waitFor()
  if(await videoLayers.getAttribute('aria-expanded')==='false')await videoLayers.click()
  const active = area('.pm-bin .pe-layer.chosen')
  await tool('Select Fresh starts', active).click()
  await button('Set visibility window').click()
  await field('Show at').fill('0.5')
  await field('Hide at').fill('1.5')
  const target = await page.getByRole('combobox', { name: 'Artwork visibility' }).inputValue()
  const doc = await save()
  const heading = doc.pages[0].layers.find(l => l.id === target)
  assert.deepEqual(heading.window, { start: 0.25, end: 0.75 })
  assert.deepEqual([heading.en, heading.fr], ['Fresh starts', 'Écrire demain'])
  assert.equal(heading.folderName, 'Photo & text')
  assert.equal(heading.ancestors[0].name, 'Photo & list')
  for (const [lang, end] of [['en', 5], ['fr', 6]]) {
    const [span] = heading.runs[lang]
    assert.equal(heading.runs[lang].length, 1)
    assert.deepEqual([span.from, span.to, span.italic], [0, end, true])
  }
  await checkMonitor(heading, false)
  await button('Previous frame').click()
  await checkMonitor(heading, true)
  await copiedPage(heading)
  await offlineCopy()
  const restored = await save()
  const { layers } = restored.pages[0]
  assert.deepEqual(layers.find(l => l.id === target), heading)
  const en = await prove('en', layers)
  const fr = await prove('fr', layers)
  assert.notEqual(en, fr)
  assert.deepEqual(errors, [])
} catch (e) {
  await shot('failed')
  console.error((await area('body').innerText()).slice(-920), errors)
  throw e
} finally {
  await browser.close()
}
