// Real project, editor and persistence. No gallery reference markup or live providers.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createProject } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(12000)
    const byTitle = (title) => page.getByTitle(title, { exact: true }).first()
    const button = (name) => page.getByRole('button', { name, exact: true }).first()
    const shot = (name) =>
      page.screenshot({ path: out + '/' + name + '-' + theme + '.png', animations: 'disabled' })
    const project = createProject()
    project.name = 'Page scope ' + theme
    project.pages.push(createProject().pages[0])
    project.contentType = 'carousel'
    const api = url + '/api/projects/' + project.id
    const read = async () => (await page.request.get(api)).json()
    const seed = await page.request.put(api, { data: project })
    assert.ok(seed.ok(), await seed.text())
    const initial = await read()
    await page.goto(url + '/#projects')
    await page.locator('.ws-open').filter({ hasText: project.name }).click()
    await page.locator('.pe-board canvas').first().waitFor()
    await page.keyboard.press('Escape')
    await page.locator('[data-setting=Background] .pe-summary').click()
    await shot('canvas')
    await button('Choose background').click()
    const colour = page.getByLabel('Page colour hex')
    await colour.fill('#A1BDCE')
    await colour.press('Enter')
    assert.ok(await page.locator('.pe-inspect').isVisible())
    await shot('background')
    await byTitle('Undo').click()
    assert.notEqual((await colour.inputValue()).toLowerCase(), '#a1bdce')
    await byTitle('Redo').click()
    assert.equal((await colour.inputValue()).toLowerCase(), '#a1bdce')
    await page.locator('.sv-tools [data-gallery=elements]').first().click()
    const element = page.locator('.pe-layers .ve-grid button').first()
    await element.waitFor()
    await shot('elements')
    const board = page.locator('.pe-board')
    const rect = await board.boundingBox()
    await element.dragTo(board, { targetPosition: { x: rect.width * 0.32, y: rect.height * 0.47 } })
    await page.locator('.hit.picked').first().waitFor()
    await page.locator('.pe-inspect.vf-inspect').waitFor()
    await saveLocal(page)
    const after = await read()
    assert.equal(after.pages[0].fill.toLowerCase(), '#a1bdce')
    assert.deepEqual(after.pages[1], initial.pages[1])
    const added = after.pages[0].layers.find((l) => l.kind === 'element')
    assert.ok(added?.id)
    assert.ok(Math.abs(added.x + added.w / 2 - 0.32) < 0.015)
    assert.ok(Math.abs(added.y + added.h / 2 - 0.47) < 0.015)
    const handle = page.locator('.sv-panel-handle[data-dock-role=outline]')
    const option = async (name) => {
      await handle.click()
      await button(name).click()
    }
    await option('Float panel')
    const corner = page.locator('.sv-panel-corner:visible')
    await corner.press('ArrowDown')
    await option('Maximise panel')
    await option('Restore panel')
    await option('Minimise panel')
    assert.equal(await page.locator('.pe-layers').isVisible(), false)
    await option('Restore panel')
    const toolbar = page.locator('.sv-stage:visible')
    for (const command of ['bottom', 'top', 'row', 'min', 'restore', 'max', 'restore', 'reset']) {
      await toolbar.locator('.sv-grab').click()
      await page.locator('[data-layout-command=' + command + ']').click()
      if (command === 'max') assert.equal(await toolbar.getAttribute('data-maximised'), 'true')
      if (command === 'min') assert.equal(await toolbar.getAttribute('data-reduced'), 'true')
      if (command === 'top' || command === 'bottom')
        assert.equal(await toolbar.getAttribute('data-edge'), command)
    }
    assert.equal(await handle.getAttribute('data-panel-slot'), 'left')
    assert.deepEqual((await read()).pages, after.pages)
    await page.reload()
    await page
      .locator('[data-layer="' + added.id + '"]')
      .first()
      .waitFor()
    assert.deepEqual((await read()).pages, after.pages)
    const enterDraw = () => page.locator('.sv-tools [title=Draw]').click()
    const brushes = page.locator('.canvas-brushes')
    const slider = (name) => brushes.getByRole('slider', { name, exact: true })
    const picked = page.locator('.hit.picked')
    await page
      .locator('.hit[data-layer="' + added.id + '"]')
      .first()
      .click()
    await picked.waitFor()
    await enterDraw()
    await brushes.getByRole('button', { name: 'Back to layers' }).click()
    assert.equal(await picked.getAttribute('data-layer'), added.id)
    await enterDraw()
    await shot('draw')
    await brushes.getByRole('button', { name: 'Marker' }).click()
    assert.equal(await slider('Size').inputValue(), '32')
    await slider('Size').press('ArrowLeft')
    await slider('Opacity').press('ArrowRight')
    await slider('Smoothing').press('End')
    await brushes.getByRole('button', { name: '#b63d1d' }).click()
    await brushes.getByText('Pressure', { exact: true }).click()
    await brushes.getByRole('checkbox').check()
    const surface = page.locator('.canvas-pen')
    const bounds = await surface.boundingBox()
    const stroke = async (cancel) => {
      await page.mouse.move(bounds.x + 45, bounds.y + 55)
      await page.mouse.down()
      await page.mouse.move(bounds.x + 145, bounds.y + 135, { steps: 8 })
      await page.mouse.move(bounds.x + 220, bounds.y + 65, { steps: 8 })
      if (cancel) await page.keyboard.press('Escape')
      await page.mouse.up()
    }
    await stroke(true)
    assert.ok(await surface.isVisible())
    await stroke(false)
    await surface.waitFor({ state: 'detached' })
    await page.locator('.hit.picked').waitFor()
    const strokeWidth = page.getByLabel('Stroke width', { exact: true })
    await strokeWidth.waitFor()
    assert.equal(Number(await strokeWidth.inputValue()), 31)
    await strokeWidth.fill('16')
    await strokeWidth.press('Enter')
    await shot('draw-selected')
    await byTitle('Undo').click()
    await page.waitForFunction(
      () => Number(document.querySelector('input[aria-label="Stroke width"]')?.value) === 31,
    )
    await saveLocal(page)
    const drawn = await read()
    assert.equal(drawn.pages[0].layers.length, after.pages[0].layers.length + 1)
    const line = drawn.pages[0].layers.at(-1)
    assert.equal(line.kind, 'line')
    assert.ok(line.pen.points.length >= 6)
    assert.equal(line.ink.toLowerCase(), '#b63d1d')
    assert.equal(line.opacity, 0.66)
    await enterDraw()
    assert.equal(await slider('Size').inputValue(), '31')
    assert.equal(await slider('Smoothing').inputValue(), '100')
    await page.keyboard.press('Escape')
    await brushes.waitFor({ state: 'hidden' })
    assert.equal(await picked.getAttribute('data-layer'), line.id)
    await byTitle('Undo').click()
    await page.locator('[data-layer="' + line.id + '"]').waitFor({ state: 'detached' })
    await byTitle('Redo').click()
    await saveLocal(page)
    await page.reload()
    await page
      .locator('[data-layer="' + line.id + '"]')
      .first()
      .waitFor()
    assert.deepEqual((await read()).pages, drawn.pages)
    // A replacement must be an edit, not a second insertion. Cancelled crop
    // must not consume the undo step belonging to the replacement.
    await byTitle('Media').click()
    const photoFile = (name) =>
      fileURLToPath(
        new URL('../../../assets/builtin/images/photographs/' + name + '.jpg', import.meta.url),
      )
    await page.locator('.object-panel input[type=file]').setInputFiles(photoFile('chair'))
    await page.locator('.hit.picked[aria-label="Image"]').waitFor()
    await saveLocal(page)
    const original = await read()
    const target = original.pages[0].layers.at(-1)
    assert.equal(target.kind, 'image')
    await byTitle('Image source').click()
    await byTitle('Replace image').click()
    await page.getByLabel('Upload images').setInputFiles(photoFile('facade'))
    await button('Preview facade').click()
    await shot('edmedia')
    await button('Choose image').click()
    await page.locator('.photo-source img').waitFor()
    await saveLocal(page)
    const replaced = await read()
    const updated = replaced.pages[0].layers.at(-1)
    assert.notEqual(updated.photo, target.photo)
    const expected = structuredClone(original.pages)
    expected[0].layers.at(-1).photo = updated.photo
    assert.deepEqual(replaced.pages, expected)
    await byTitle('Photo shape and fit').click()
    await byTitle('Live crop').click()
    const edge = await byTitle('Crop left').boundingBox()
    await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2)
    await page.mouse.down()
    await page.mouse.move(edge.x + 45, edge.y + edge.height / 2, { steps: 10 })
    await page.mouse.up()
    await shot('cropping')
    await byTitle('Cancel crop').click()
    await saveLocal(page)
    assert.deepEqual((await read()).pages, replaced.pages)
    await byTitle('Undo').click()
    await saveLocal(page)
    assert.deepEqual((await read()).pages, original.pages)
    await byTitle('Redo').click()
    await saveLocal(page)
    await page.reload()
    await page
      .locator('[data-layer="' + target.id + '"]')
      .first()
      .waitFor()
    assert.deepEqual((await read()).pages, replaced.pages)
    await page.setViewportSize({ width: 390, height: 844 })
    await enterDraw()
    await brushes.waitFor()
    await shot('draw-phone')
    assert.ok(await brushes.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await brushes.getByRole('button', { name: 'Fine pen' }).click()
    const collapse = brushes.getByRole('button', { name: 'Brush settings', exact: true })
    await collapse.click()
    assert.equal(await collapse.getAttribute('aria-expanded'), 'false')
    await shot('draw-phone-compact')
    const phoneBoard = await surface.boundingBox()
    assert.ok(phoneBoard.y + phoneBoard.height <= (await brushes.boundingBox()).y + 1)
    await collapse.click()
    assert.equal(
      await brushes.getByRole('button', { name: 'Fine pen' }).getAttribute('aria-pressed'),
      'true',
    )
    await brushes.getByRole('button', { name: 'Back to layers' }).click()
    await surface.waitFor({ state: 'detached' })
    assert.deepEqual((await read()).pages, replaced.pages)
    assert.deepEqual(errors, [])
    await page.close()
    console.log(
      theme,
      'page-only background, undo/redo, elements, docks, drawing, image replacement, crop cancel, save/reopen passed',
    )
  }
} finally {
  await browser.close()
}
