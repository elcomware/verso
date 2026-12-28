import {designFolds} from '../helpers/design-folds.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'
// Shared selection styles on the real canvas, motion inspector and exported art.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PDFDocument, PDFName } from 'pdf-lib'
import { saveLocal } from '../helpers/save-local.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/lettering'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, hasTouch: true })
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.setDefaultTimeout(11000)
const area = (s) => page.locator(s)
const label = (text, root = page) => root.getByLabel(text, { exact: true })
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const shot = name => page.screenshot({ path: out + '/' + name + '.png' })
const inspect = area('.pe-inspect .letter-tools')
const editor = area('.direct-copy')
const press = key => page.keyboard.press(key)
async function download(ext, index) {
  await button('Export').click()
  await area('.types button').nth(index).click()
  const pending = page.waitForEvent('download')
  await button('Save ' + ext).click()
  return readFile(await (await pending).path())
}
async function proof(image) {
  // Count the warm yellow highlight in an otherwise monochrome scene.
  return page.evaluate(async data => {
    const png = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]))
    const c = new OffscreenCanvas(png.width, png.height).getContext('2d')
    c.drawImage(png, 0, 0)
    const bytes = c.getImageData(0, 0, png.width, png.height).data
    let n = 0
    for (let i = 0; i < bytes.length; i += 4)
      if (bytes[i] > 237 && bytes[i+1] > 200 && bytes[i+2] < 160) n++
    return n
  }, image.toString('base64'))
}
async function savedTitle() {
  await saveLocal(page)
  const api = async (path = '') => (await page.request.get(base + '/api/projects' + path)).json()
  const [project] = await api()
  const doc = await api('/' + project.id)
  return doc.pages[0].layers.find(l => l.id === 'title')
}
try {
  await page.goto(base + '/#canvas')
  const title = area('[data-layer="title"]')
  await title.dblclick()
  await editor.waitFor()
  await press('Control+a')
  await page.keyboard.insertText('A field guide')
  await press('End')
  for (let i = 0; i < 5; i++) await press('Shift+ArrowLeft')
  assert.equal(await page.evaluate(() => getSelection().toString()), 'guide')
  await page.locator('.ss-tabs').getByRole('button',{name:'Type',exact:true}).click()
  await designFolds(page,'Letter styling')
  await button('Title case', inspect).click()
  await inspect.getByText('Custom text and highlight colours').click()
  await label('Word highlight hex', inspect).fill('#aabbcc')
  await label('Word highlight hex', inspect).press('Enter')
  await label('Character colour hex', inspect).fill('#303132')
  await label('Character colour hex', inspect).press('Enter')
  assert.equal(await label('Highlight colour', inspect).inputValue(), '#aabbcc')
  assert.equal(await label('Word colour', inspect).inputValue(), '#303132')
  await label('Highlight colour', inspect).fill('#ffe485')
  await label('Word colour', inspect).fill('#202226')
  await label('Relative type size', inspect).selectOption('125')
  await button('Strikethrough', inspect).click()
  const span = editor.locator('span').last()
  assert.equal(await span.innerText(), 'Guide')
  assert.equal(await span.evaluate(el => el.style.textDecoration), 'line-through')
  await button('Strikethrough', inspect).click()
  await button('Finish editing').click()
  const saved = await savedTitle()
  const [run] = saved.runs.en
  assert.deepEqual([run.from, run.to, run.ink, run.highlight, run.scale], [8, 13, '#202226', '#ffe485', 125])
  assert.equal(run.strike, false)
  assert.equal(saved.runs.fr, undefined)
  await page.reload()
  await title.click()
  await page.locator('.ss-tabs').getByRole('button',{name:'Type',exact:true}).click()
  await designFolds(page,'Letter styling')
  await inspect.scrollIntoViewIfNeeded()
  await shot('canvas')
  const yellow = await proof(await download('PNG', 0))
  assert.ok(yellow > 3000)
  const pdf = await PDFDocument.load(await download('PDF', 3))
  const resources = pdf.getPage(0).node.Resources().lookup(PDFName.of('XObject'))
  const pixels = await proof(Buffer.from(resources.lookup(resources.keys()[0]).getContents()))
  assert.ok(Math.abs(pixels - yellow) < yellow * 0.12)
  await page.setViewportSize({ width: 360, height: 806 })
  await title.dblclick()
  await button('More typography settings').tap()
  const dialog = page.getByRole('dialog', { name: 'Text settings' })
  const controls = dialog.locator('.letter-tools')
  await button('Superscript', controls).tap()
  assert.equal(await button('Superscript', controls).getAttribute('aria-pressed'), 'true')
  await button('Superscript', controls).tap()
  assert.ok(await controls.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await shot('mobile')
  await button('Close', dialog).tap()
  await button('Finish editing').tap()
  await page.setViewportSize({ width: 1440, height: 910 })
  await button('Video editor').click()
  await button('Text settings').click()
  await openVideoGroups(page, 'Text content', 'Typography', 'Letter styling')
  const field = label('Scene text')
  await field.fill('The chemistry of H2O')
  await press('End')
  await press('ArrowLeft')
  await press('Shift+ArrowLeft')
  const motion = area('.pm-text .letter-tools')
  await label('Scene font').selectOption('Fraunces')
  await button('Subscript', motion).click()
  await shot('film')
  const layer = await savedTitle()
  const selected = layer.runs.en.find(r => r.from === 18 && r.to === 19)
  assert.equal(selected?.script, 'sub')
  assert.equal(selected.typeface, 'Fraunces')
  assert.notEqual(layer.face, 'Fraunces')
  assert.equal(layer.runs.fr, undefined)
  await button('Back to canvas').click()
  await title.dblclick()
  const numeral = editor.locator('span').filter({ hasText: '2' })
  assert.equal(await numeral.innerText(), '2')
  assert.equal(await numeral.evaluate(el => el.style.fontFamily), 'Fraunces')
  assert.deepEqual(errors, [])
  console.log('Rich selection, letter case, highlights, relative sizing, scripts, mobile controls, motion and PNG/PDF checks passed.')
} catch (error) {
  await shot('failure')
  throw error
} finally {
  await browser.close()
}
