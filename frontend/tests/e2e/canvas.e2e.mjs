import { designFolds } from '../helpers/design-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
import { createProject } from '../../src/features/projects/model.ts'
// Use a separate local server and an empty data directory for this test.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const work = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(work, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--disable-gpu'],
})
try {
  const context = await browser.newContext({ viewport: { width: 1410, height: 870 } })
  const api = async (path) => (await context.request.get(url + '/api/' + path)).json()
  assert.equal((await api('projects')).length, 0, 'Use a fresh data directory')
  assert.equal(
    (await api('channels')).some((c) => c.connected),
    false,
    'Run in manual mode only',
  )
  const page = await context.newPage()
  page.setDefaultTimeout(9500)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const $ = (selector) => page.locator(selector)
  const tool = (title) => page.getByTitle(title, { exact: true })
  const rail = page.getByRole('navigation', { name: 'Editor tools' })
  const save = async () => {
    await saveLocal(page)
  }
  // The library drawer lists collections. Load the built-in bilingual
  // Announcement through Projects to exercise the original editable copy.
  const announcement = createProject()
  const seeded = await page.request.put(url + '/api/projects/' + announcement.id, { data: announcement })
  assert.ok(seeded.ok())
  await page.goto(url + '/#projects')
  await page.locator('.ws-project .ws-designs .ws-open').first().click()
  const canvas = $('.pe-board canvas[width="1080"]')
  await canvas.waitFor()
  await tool('Save project').click()
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const project = 'projects/' + (await api('projects'))[0].id
  const firstPage = async () => (await api(project)).pages[0]
  const originalFrench = (await firstPage()).fr.title
  assert.ok(originalFrench, 'The template must have a French headline to preserve')

  const title = $('[data-layer="title"]')
  const editor = $('.direct-copy')
  await title.dblclick()
  await editor.waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('Headline')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('Second line')
  assert.equal(await editor.textContent(), 'Headline\nSecond line')
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('From Lomé')
  await page.keyboard.press('End')
  for (let i = 0; i < 'Lomé'.length; i++) await page.keyboard.press('Shift+ArrowLeft')
  assert.equal(await page.evaluate(() => getSelection().toString()), 'Lomé')
  await tool('Italic').click()
  await tool('Apply #85878B').click()
  const verifyText = async () => {
    assert.deepEqual(await editor.locator('span').allTextContents(), ['From ', 'Lomé'])
    const styles = await editor
      .locator('span')
      .evaluateAll((nodes) => nodes.map((node) => [node.style.fontStyle, node.style.color]))
    assert.equal(styles[0][0], 'normal')
    assert.deepEqual(styles[1], ['italic', 'rgb(133, 135, 139)'])
  }
  await verifyText()
  await page.screenshot({ path: work + '/canvas-inline.png' })
  await tool('Finish editing').click()
  await save()
  const edited = await firstPage()
  assert.equal(edited.en.title, 'From Lomé')
  assert.equal(edited.fr.title, originalFrench)
  const runs = edited.layers.find((layer) => layer.id === 'title').runs
  assert.deepEqual(runs.en, [{ from: 5, to: 9, ink: '#85878B', italic: true }])
  assert.deepEqual(runs.fr ?? [], [])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await canvas.waitFor()
  await title.dblclick()
  await editor.waitFor()
  await verifyText()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  // During live text editing the backing bitmap is scaled to the device.
  const mobile = await $('.pe-board .artboard > canvas').boundingBox()
  assert.ok(mobile.x >= 0 && mobile.x + mobile.width <= 390, 'Canvas fits the mobile viewport')
  await page.screenshot({ path: work + '/canvas-mobile.png' })
  await tool('Finish editing').click()
  await canvas.waitFor()
  await page.setViewportSize({ width: 1410, height: 870 })

  await rail.getByRole('button', { name: 'Shapes', exact: true }).click()
  await tool('Add rectangle').click()
  const shape = $('.hit.picked[aria-label="Rectangle"]')
  await shape.waitFor()
  const id = await shape.getAttribute('data-layer')
  const field = (name) => $('.pe-inspect').getByLabel(name, { exact: true })
  const bounds = async () =>
    Promise.all(['X', 'Y', 'Width', 'Height'].map(async (name) => Number(await field(name).inputValue())))
  await designFolds(page, 'Position', 'Dimensions')
  const [x, y, width, height] = await bounds()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('ArrowDown')
  const moved = [x + 10, y + 1, width, height]
  assert.deepEqual(await bounds(), moved)
  const handle = await tool('Resize layer').boundingBox()
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + 30, handle.y + 24, { steps: 5 })
  await page.mouse.up()
  const resized = await bounds()
  assert.deepEqual(resized.slice(0, 2), moved.slice(0, 2))
  assert.ok(resized[2] > width && resized[3] > height, 'Drag should enlarge the rectangle')
  await tool('Undo').click()
  assert.deepEqual(await bounds(), moved)
  await tool('Redo').click()
  assert.deepEqual(await bounds(), resized)
  await tool('Lock').click()
  assert.ok(await field('X').isDisabled())
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Delete')
  assert.deepEqual(await bounds(), resized)
  await save()
  const locked = (await firstPage()).layers.find((layer) => layer.id === id)
  assert.equal(locked.locked, true)

  await page.reload()
  await $('.hit.frozen[aria-label="Rectangle"]').waitFor()
  assert.deepEqual(errors, [])
  console.log('Inline formatting, persistence, shape controls and mobile canvas passed.')
} finally {
  await browser.close()
}
