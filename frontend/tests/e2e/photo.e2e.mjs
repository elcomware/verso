import { cleanDesign } from '../helpers/clean-design.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/photo'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true })
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const tool = (label) => page.getByTitle(label, { exact: true })
const button = (name) => page.getByRole('button', { name, exact: true })
const field = (label) => page.getByLabel(label, { exact: true })
const layer = page.locator('.hit.picked')
const frame = () =>
  layer.evaluate((n) => ['left', 'top', 'width', 'height'].map((key) => parseFloat(n.style[key])))
const board = page.locator('.pe-board canvas[width="1080"]')
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const settle = () => page.evaluate(() => new Promise((resolve) =>
  requestAnimationFrame(() => requestAnimationFrame(resolve))))
const pixels = async () => {
  await settle()
  return board.evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    const at = (x) => [...ctx.getImageData(x, Math.round(canvas.height * 0.46), 1, 1).data]
    return [at(370), at(460), at(560), at(705)]
  })
}
const drag = async (node, startX, endX, touch = false) => {
  // Docking the tool changes the available canvas size. Wait for the
  // ResizeObserver to apply the new scale before taking pointer coordinates.
  await node.waitFor()
  await settle()
  await page.waitForFunction(() => {
    const surface = document.querySelector('.layer-surface')
    const board = document.querySelector('.artboard')
    return Math.abs(surface.getBoundingClientRect().width - board.getBoundingClientRect().width) < 1
  })
  const r = await node.boundingBox()
  assert.ok(r)
  const y = r.y + r.height / 2
  const x = r.x + r.width * startX
  const to = r.x + r.width * endX
  if (!touch) {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(to, y, { steps: 8 })
    await page.mouse.up()
  } else {
    const cdp = await page.context().newCDPSession(page)
    const send = (type, x) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: x === undefined ? [] : [{ x, y }],
    })
    await send('touchStart', x)
    for (let i = 1; i <= 8; i++) await send('touchMove', x + (to - x) * i / 8)
    // Hold at the target before lifting. An immediate release from CDP's
    // rapid moves can register a fling and swallow the next button's click.
    await page.waitForTimeout(150)
    await send('touchEnd')
    await cdp.detach()
  }
}
try {
  await cleanDesign(page, url)
  await page.goto(url + '/#canvas')
  await page.evaluate(() => document.fonts.ready)
  await board.waitFor()
  await tool('Insert').click()
  const background = await pixels()
  await page.locator('.object-panel input[type=file]').setInputFiles(
    fileURLToPath(new URL('../../src/features/media/photographs/chair.jpg', import.meta.url)))
  await page.locator('.hit.picked[aria-label="Image"]').waitFor()
  const before = await frame()
  const source = await pixels()
  assert.notDeepEqual(source[0], background[0])
  await tool('Fit image').click()
  const fit = await pixels()
  assert.deepEqual(fit[0], background[0])
  assert.notDeepEqual(fit[2], background[2])
  await tool('Fill frame').click()
  assert.deepEqual(await pixels(), source)
  await tool('Flip horizontally').click()
  const flipped = await pixels()
  assert.notDeepEqual(flipped, source)
  await tool('Flip vertically').click()
  assert.notDeepEqual(await pixels(), flipped)
  await field('Image mask').selectOption('diamond')
  const clipped = await board.evaluate(async (c) => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const x = c.getContext('2d')
    return [...x.getImageData(375, c.height * 0.38, 1, 1).data]
  })
  await tool('Reset image').click()
  assert.deepEqual(await pixels(), source)
  assert.equal(await field('Image mask').inputValue(), '')
  assert.notDeepEqual(clipped, await board.evaluate((c) =>
    [...c.getContext('2d').getImageData(375, c.height * 0.38, 1, 1).data]))
  await field('Zoom').fill('300')
  await field('Zoom').blur()
  await page.getByText(/Low resolution/).waitFor()
  await page.getByText('Focal point', { exact: true }).click()
  const centred = await pixels()
  await drag(tool('Set focal point'), 0.5, 0.28)
  assert.notDeepEqual(await pixels(), centred)
  assert.ok(Math.abs(+await field('Horizontal').inputValue() - 28) <= 1)
  await shot('focus')
  await tool('Undo').click()
  assert.deepEqual(await pixels(), centred)
  await tool('Reset image').click()
  assert.deepEqual(await pixels(), source)
  assert.equal(await page.getByText(/Low resolution/).count(), 0)
  await page.getByText('Focal point', { exact: true }).click()
  await tool('Live crop').click()
  for (const side of ['top', 'right', 'bottom', 'left']) await tool('Crop ' + side).waitFor()
  await drag(tool('Crop left'), 0.5, 1.2)
  const after = await frame()
  assert.ok(after[0] > before[0] + 15 && after[2] < before[2] - 15)
  assert.ok(Math.abs(after[0] + after[2] - before[0] - before[2]) < 0.01)
  assert.equal(after[1], before[1])
  assert.equal(after[3], before[3])
  const cropped = await pixels()
  assert.deepEqual(cropped[0], background[0])
  assert.deepEqual(cropped.slice(1), source.slice(1), 'cropping must not rescale visible artwork')
  await shot('crop')
  await tool('Apply crop').click()
  await tool('Undo').click()
  assert.deepEqual(await frame(), before)
  await tool('Redo').click()
  assert.deepEqual(await frame(), after)
  await tool('Crop on canvas').click()
  await tool('Reset crop').click()
  assert.deepEqual(await frame(), before)
  await tool('Cancel crop').click()
  assert.deepEqual(await frame(), after)
  await page.getByText('Crop by edge', { exact: true }).click()
  await button('Increase crop bottom percent').click()
  assert.equal(await field('Crop bottom percent').inputValue(), '0.1')
  await tool('Undo').click()
  await field('Crop bottom percent').fill('12')
  await field('Crop bottom percent').blur()
  assert.ok(Math.abs((await frame())[3] / before[3] - 0.88) < 0.0001)
  await tool('Undo').click()
  await tool('Feather image').click()
  await field('Feather strength').waitFor()
  await drag(layer, 0.27, 0.72)
  const faded = await pixels()
  assert.deepEqual(faded[1], background[1])
  assert.notDeepEqual(faded[2], background[2])
  assert.notDeepEqual(faded[2], source[2])
  assert.deepEqual(faded[3], source[3])
  await shot('feather')
  await tool('Reverse feather').click()
  const reversed = await pixels()
  assert.deepEqual(reversed[1], source[1])
  assert.deepEqual(reversed[3], background[3])
  const end = page.locator('.fade-line [data-endpoint=end]')
  const previous = await end.boundingBox()
  await drag(end, 0.5, 1.25)
  assert.ok((await end.boundingBox()).x > previous.x + 10)
  await tool('Reset feather').click()
  assert.deepEqual(await pixels(), cropped)
  await tool('Cancel feather').click()
  assert.deepEqual(await pixels(), cropped)
  for (const [width, height] of [[320, 640], [800, 360], [768, 1024], [360, 800]]) {
    await page.setViewportSize({ width, height })
    await settle()
    const toolbar = field('Image actions')
    assert.ok(await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await tool('Crop on canvas').tap()
    await tool('Crop right').waitFor()
    await settle()
    const apply = await tool('Apply crop').boundingBox()
    assert.ok(apply && apply.y >= 0 && apply.y + apply.height <= height)
    await shot('crop-' + width)
    if (width === 320) {
      await field('Crop zoom').focus()
      await page.keyboard.press('End')
      await page.getByText(/Low resolution/).waitFor()
      await shot('low-resolution-touch')
    }
    if (width === 360) {
      await drag(tool('Crop right'), 0.5, 0, true)
      assert.ok((await frame())[2] < after[2])
    }
    await tool('Cancel crop').tap()
    assert.deepEqual(await frame(), after)
  }
  await shot('image-touch')
  await tool('Open inspector').tap()
  await page.getByText('Focal point', { exact: true }).tap()
  await tool('Set focal point').scrollIntoViewIfNeeded()
  await drag(tool('Set focal point'), 0.5, 0.72, true)
  assert.ok(Math.abs(+await field('Horizontal').inputValue() - 72) <= 2)
  await shot('focus-touch')
  await tool('Close inspector').tap()
  await tool('Close inspector').waitFor({ state: 'hidden' })
  await tool('Undo').tap()
  assert.deepEqual(await pixels(), cropped)
  await tool('Feather on canvas').tap()
  await settle()
  await drag(layer, 0.15, 0.85, true)
  await page.locator('.fade-line').waitFor()
  await field('Feather strength').focus()
  await page.keyboard.press('PageDown')
  await shot('feather-touch')
  await tool('Apply feather').tap()
  const applied = await pixels()
  assert.notDeepEqual(applied[1], source[1])
  await tool('Undo').tap()
  assert.deepEqual(await pixels(), cropped)
  await tool('Redo').tap()
  assert.deepEqual(await pixels(), applied)
  await page.setViewportSize({ width: 1440, height: 900 })
  await field('Image mask').selectOption('ellipse')
  await tool('Flip horizontally').click()
  await tool('Flip vertically').click()
  await field('Vertical').fill('25')
  await field('Vertical').blur()
  const finished = await pixels()
  assert.notDeepEqual(finished, applied)
  await saveLocal(page, false)
  const api = async (path) => (await page.request.get(url + '/api/' + path)).json()
  const doc = await api('projects/' + (await api('projects'))[0].id)
  const image = doc.pages[0].layers.findLast((l) => l.kind === 'image')
  assert.ok(image.trim.left > 0 && image.feather.strength === 0.9)
  assert.ok(image.feather.toX > image.feather.x + 0.4)
  assert.equal(image.mask, 'ellipse')
  assert.ok(image.flipX && image.flipY && image.cropY === 0.25)
  await page.reload()
  await board.waitFor()
  assert.deepEqual(await pixels(), finished)
  const download = async (option, ext) => {
    await button('Export').click()
    await page.getByRole('button', { name: option }).click()
    const ready = page.waitForEvent('download')
    await button('Save ' + ext).click()
    return readFile(await (await ready).path())
  }
  for (const [name, ext, mime] of [
    [/^PNG Current page/, 'PNG', 'image/png'],
    [/^JPEG Current page/, 'JPG', 'image/jpeg'],
    [/^WebP Current page/, 'WEBP', 'image/webp'],
  ]) {
    const preview = await board.evaluate((c, type) => c.toDataURL(type, 0.93).split(',')[1], mime)
    const data = await download(name, ext)
    assert.ok(Buffer.from(preview, 'base64').equals(data), ext + ' export must match the edited canvas')
  }
  const portable = JSON.parse(await download(/^Editable project/, 'JSON'))
  const saved = portable.pages[0].layers.find((l) => l.id === image.id)
  assert.deepEqual(saved.trim, image.trim)
  assert.deepEqual(saved.feather, image.feather)
  assert.ok(saved.flipX && saved.flipY && saved.mask === 'ellipse' && saved.cropY === 0.25)
  await page.locator('[data-layer="' + image.id + '"]').click()
  await tool('Reset image').click()
  assert.deepEqual(await frame(), before)
  assert.deepEqual(await pixels(), source)
  await tool('Undo').click()
  assert.deepEqual(await pixels(), finished)
  assert.deepEqual(errors, [])
  console.log('Fit/fill, flips, mask, focal point, low-resolution warning, original reset, live side crop, feather direction and strength, touch, cancel, history, reload, portable JSON and PNG/JPEG/WebP parity passed.')
} catch (error) {
  await shot('failure')
  console.error(errors)
  throw error
} finally {
  await browser.close()
}
