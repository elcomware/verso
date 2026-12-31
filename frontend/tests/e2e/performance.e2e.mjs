import {projectInput} from '../helpers/native.mjs'
// EW-041. Time actual inputs and downloads on one editable bilingual campaign.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { measure, p95, phone, rounded, url, waitFrames, write } from '../helpers/bench-profile.mjs'
import { saveLocal } from '../helpers/save-local.mjs'

const photo = 'data:image/jpeg;base64,' + await readFile('../assets/builtin/images/photographs/clay.jpg', 'base64')
const campaign = createProject()
campaign.pages = Array.from({ length: 10 }, (_, i) => {
  const p = blankPage()
  Object.assign(p.en, { label: 'Lomé', title: 'Studio ' + (i + 1), body: 'Learn pottery' })
  Object.assign(p.fr, { label: 'Lomé', title: 'Atelier ' + (i + 1), body: 'Apprendre la poterie' })
  p.layers = [
    { id: 'clay', kind: 'image', photo, x: .05, y: .05, w: .9, h: .34 },
    ...['label', 'title', 'body'].map((field, j) => ({
      id: field, name: 'Benchmark ' + field, kind: 'text', field, x: .09, y: .43 + j * .1, w: .8, size: j === 1 ? 80 : 38,
    })),
    ...Array.from({ length: 25 }, (_, j) => ({
      id: 'stripe-' + j, kind: 'box', x: .09 + .032 * j, y: .75, w: .022, h: .032,
      ink: j % 2 ? '#995827' : '#6d524a',
    })),
    { id: 'drag', name: 'Benchmark drag', kind: 'ellipse', x: .15, y: .83, w: .12, h: .096, ink: '#9c4d2d' },
  ]
  return p
})

async function edits(page) {
  await page.getByRole('group', { name: 'Benchmark title', exact: true }).focus()
  await page.keyboard.press('Enter')
  const editor = page.locator('.direct-copy')
  await editor.waitFor()
  const delays = []
  for (let i = 1; i <= 100; i++) {
    await page.keyboard.press('Control+a')
    // Observe the actual stage blit and two animation frames after beforeinput.
    // Stable-size frames deliberately leave the canvas dimensions unchanged.
    await editor.evaluate((el) => {
      const canvas = document.querySelector('.pe-board canvas')
      window.inputDelay = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('No canvas update after input')), 10000)
        el.addEventListener('beforeinput', () => {
          const start = performance.now()
          const context = canvas.getContext('2d')
          const copy = context.drawImage
          context.drawImage = function(...args) {
            copy.apply(this, args)
            delete context.drawImage
            requestAnimationFrame(() => requestAnimationFrame(() => {
              clearTimeout(timeout)
              resolve(performance.now() - start)
            }))
          }
        }, { once: true })
      })
    })
    await page.keyboard.insertText('Design ' + i)
    delays.push(rounded(await page.evaluate(() => window.inputDelay)))
    assert.equal(await editor.textContent(), 'Design ' + i)
  }
  await page.keyboard.press('Control+Enter')
  await editor.waitFor({ state: 'detached' })
  return delays
}

// Count distinct animation frames with updates to the rendered canvas, not input events.
async function drag(page, direction) {
  const layer = page.getByRole('group', { name: 'Benchmark drag', exact: true })
  const before = await layer.boundingBox()
  const x = before.x + before.width / 2, y = before.y + before.height / 2
  const dx = direction * before.width * 4
  const cdp = phone ? await page.context().newCDPSession(page) : null
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: x === undefined ? [] : [{ x, y }],
  })
  if (phone) await touch('touchStart', x)
  else {
    await page.mouse.move(x, y)
    await page.mouse.down()
  }
  await waitFrames(page)
  await page.evaluate(() => {
    // Record only successful copies on the visible stage, including the
    // reduced rectangle during top-layer moves. Ignore scratch canvases.
    const context = document.querySelector('.pe-board canvas').getContext('2d')
    const copy = context.drawImage
    const stamps = new Set()
    context.drawImage = function(...args) {
      copy.apply(this, args)
      requestAnimationFrame(t => stamps.add(t))
    }
    window.finishDrag = () => {
      delete context.drawImage
      return Array.from(stamps)
    }
  })
  for (let j = 1; j <= 24; j++) {
    const next = x + dx * j / 24
    if (phone) await touch('touchMove', next)
    else await page.mouse.move(next, y)
  }
  if (phone) {
    await touch('touchEnd')
    await cdp.detach()
  } else await page.mouse.up()
  await waitFrames(page)
  const frames = await page.evaluate(() => window.finishDrag())
  assert.ok(frames.length >= 2, 'No drag frames')
  assert.ok(Math.abs((await layer.boundingBox()).x - before.x - dx) < 4, 'Wrong drag endpoint')
  return rounded(1000 * (frames.length - 1) / (frames.at(-1) - frames[0]))
}

await measure(async (page, browser) => {
  const api = async (path = '') => (await page.request.get(url + '/api/projects' + path)).json()
  assert.deepEqual(await api(), [], 'Use a disposable host')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const activate = (item) => phone ? item.tap() : item.click()
  // Compare all PNG bytes with the unmarked editor canvas. Use the preview
  // workspace's actual optional watermark control, never a billing override.
  await page.goto(url + '/#settings')
  await activate(button('Preferences'))
  await activate(button('Edit watermarks'))
  const mark = page.getByLabel('Show Verso', { exact: true })
  assert.ok(await mark.isEnabled(), 'The benchmark needs an optional watermark in the local preview')
  await mark.uncheck()
  await activate(button('Save watermarks'))
  await page.locator('dialog.wm-panel').waitFor({ state: 'detached' })
  await page.goto(url + '/#projects')
  await page.locator('.ss-projects input[accept*=".verso,"]').setInputFiles(projectInput(campaign))
  const canvas = page.locator('.pe-board canvas[width="1080"][height="1350"]')
  await canvas.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await waitFrames(page)
  assert.equal(await page.locator('.artboard [data-layer]').count(), 30)
  const editsMs = await edits(page)
  console.log('Edit p95', p95(editsMs))
  const dragFps = []
  for (let i = 0; i < 10; i++) dragFps.push(await drag(page, i % 2 ? -1 : 1))
  console.log('Drag fps', dragFps)
  await saveLocal(page)
  const saved = await api('/' + (await api())[0].id)
  assert.equal(saved.pages[0].en.title, 'Design 100')
  assert.equal(saved.pages[0].fr.title, 'Atelier 1')
  const exports = {}
  for (const [extension, option] of [['png', /^PNG Current page/], ['pdf', /^PDF document/]]) {
    await activate(button('Export'))
    const modal = page.getByRole('dialog', { name: 'Export design' })
    await activate(modal.getByRole('button', { name: option }))
    const save = button('Save ' + extension.toUpperCase())
    await save.waitFor()
    const start = performance.now()
    const [download] = await Promise.all([page.waitForEvent('download'), activate(save)])
    const file = await download.path()
    const data = await readFile(file)
    const downloadMs = rounded(performance.now() - start)
    if (extension === 'png') {
      assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [1080, 1350])
      const bytes = await canvas.evaluate((c) => c.toDataURL().split(',')[1])
      assert.ok(Buffer.from(bytes, 'base64').equals(data), 'PNG differs from canvas')
    } else {
      const pdf = await PDFDocument.load(data)
      assert.equal(pdf.getPageCount(), 10)
      for (const p of pdf.getPages()) assert.deepEqual(p.getSize(), { width: 1080, height: 1350 })
      const raster = execFileSync('pdftoppm', ['-scale-to', '135', '-gray', file])
      const header = Buffer.from('P5\n108 135\n255\n')
      const stride = header.length + 108 * 135
      assert.equal(raster.length, stride * 10)
      for (let i = 0; i < 10; i++) {
        const bytes = raster.subarray(i * stride, (i + 1) * stride)
        assert.ok(bytes.subarray(0, header.length).equals(header))
        assert.ok(new Set(bytes.subarray(header.length)).size > 100, 'Empty PDF page')
      }
    }
    exports[extension] = { downloadMs, verifiedMs: rounded(performance.now() - start), bytes: data.length }
    console.log(extension, exports[extension])
  }
  await write('editor', {
    browser: browser.version(), editsMs, editP95Ms: p95(editsMs), dragFps,
    minDragFps: Math.min(...dragFps), exports,
  })
})
