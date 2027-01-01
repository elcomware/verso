import { designFolds } from '../helpers/design-folds.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/geometry'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true })
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const tool = (label) => page.getByTitle(label, { exact: true })
const field = (label) => page.getByLabel(label, { exact: true })
const layer = page.locator('.hit.picked')
const frame = () =>
  layer.evaluate((n) => ['left', 'top', 'width', 'height'].map((key) => parseFloat(n.style[key])))
const drag = async (node, dx, dy) => {
  const r = await node.boundingBox()
  assert.ok(r)
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}
const board = page.locator('.pe-board canvas[width="1080"]')
const pixel = () =>
  board.evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    return [...ctx.getImageData(493, 540, 10, 10).data].join(',')
  })
try {
  await page.goto(url + '/#canvas')
  await board.waitFor()
  await tool('Text').click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('Lomé')
  await tool('Finish editing').click()
  assert.equal(await page.locator('[data-grip]').count(), 8)
  const automatic=await frame()
  assert.ok(automatic[2]<250,'New short text starts with a tight measured frame')
  const font = Number(await field('Font size').inputValue())
  await drag(page.locator('[data-grip=e]'),100,0)
  const before=await frame()
  assert.ok(before[2]>automatic[2]*2)
  assert.equal(Number(await field('Font size').inputValue()),font,'A side grip reflows without scaling type')
  await drag(page.locator('[data-grip=nw]'), -14, -6)
  const resized = await frame()
  assert.ok(resized[0] < before[0] && resized[1] < before[1])
  assert.ok(resized[2] > before[2] && resized[3] > before[3])
  assert.ok(Number(await field('Font size').inputValue()) > font)
  await tool('Undo').click()
  assert.deepEqual(await frame(), before)
  await page.locator('.ss-tabs').getByRole('button',{name:'Type',exact:true}).click()
  const textBox=page.locator('[data-setting="Text box"]')
  assert.equal(await textBox.locator('.pe-summary').getAttribute('aria-expanded'),'false')
  await designFolds(page, 'Text box')
  assert.equal(await textBox.locator('.pe-summary').getAttribute('aria-expanded'),'true')
  await tool('Auto width').click()
  assert.ok((await frame())[2] < before[2] / 2)
  await field('Text alignment').selectOption('center')
  const centred = await frame()
  assert.ok(Math.abs(centred[0] + centred[2] / 2 - 540) < 1)
  await tool('Fixed width').click()
  assert.deepEqual(await frame(), centred)
  if (!(await page.locator('.object-panel').isVisible())) await tool('Media').click()
  await page
    .locator('.object-panel input[type=file]')
    .setInputFiles(fileURLToPath(new URL('../../../assets/builtin/images/photographs/chair.jpg', import.meta.url)))
  await page.locator('.hit.picked[aria-label="Image"]').waitFor()
  const photo = await frame()
  await layer.dblclick()
  await field('Crop zoom').waitFor()
  await field('Crop zoom').focus()
  await page.keyboard.press('End')
  await page.waitForFunction(
    () => document.querySelector('.crop-controls output')?.textContent === '400%',
  )
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  const pixels = await pixel()
  await drag(layer, 40, -29)
  assert.deepEqual(await frame(), photo)
  await page.waitForFunction((prev) => {
    const c = document.querySelector('.pe-board canvas')
    return [...c.getContext('2d').getImageData(493, 540, 10, 10).data].join(',') !== prev
  }, pixels)
  await tool('Cancel crop').click()
  await designFolds(page, 'Framing')
  assert.equal(await field('Zoom').inputValue(), '100')
  await page.setViewportSize({ width: 360, height: 800 })
  await layer.tap()
  // A phone tap opens the selected layer's sheet. Crop is an explicit mode.
  await page.locator('.photo-preview-source').getByRole('button',{name:'Crop',exact:true}).tap()
  await field('Crop zoom').waitFor()
  const phoneCrop=page.locator('.crop-controls')
  const exit=phoneCrop.getByRole('button',{name:'Cancel crop',exact:true})
  const apply=phoneCrop.getByRole('button',{name:'Apply crop',exact:true})
  assert.equal(await exit.innerText(),'Cancel')
  assert.equal(await apply.innerText(),'Apply crop')
  for(const action of [exit,apply]){
    assert.ok(await action.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.width>39&&r.height>=34&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }),'Phone crop actions should be labelled and reachable without hidden overflow')
  }
  await field('Crop zoom').focus()
  await page.keyboard.press('PageUp')
  await tool('Apply crop').tap()
  assert.equal(await page.locator('.crop-controls').count(), 0)
  await tool('Save project').tap()
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const list = await (await page.request.get(url + '/api/projects')).json()
  const doc = await (await page.request.get(url + '/api/projects/' + list[0].id)).json()
  const image = doc.pages[0].layers.findLast((l) => l.kind === 'image')
  assert.ok(image.zoom > 1 && image.cropX === undefined && image.cropY === undefined)
  assert.deepEqual(errors, [])
  console.log(
    'Eight grips, proportional text scaling, auto-width alignment, live pan, cancellation and mobile crop save passed.',
  )
} catch (error) {
  await page.screenshot({ path: out + '/geometry-failure.png' })
  throw error
} finally {
  await browser.close()
}
