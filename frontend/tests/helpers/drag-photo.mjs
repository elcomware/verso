// EW-041. A large imported JPEG can exceed the shared image cache budget.
// Count decodes and restored pixels during movement, excluding committed renders.
import assert from 'node:assert/strict'
import { blankPage, createProject } from '../../src/features/projects/model.ts'

export async function dragPhoto(page, base) {
  await page.goto(base + '/#projects')
  const photo = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 2560
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#e82d29'
    ctx.fillRect(0, 0, c.width, c.height)
    const src = c.toDataURL('image/jpeg')
    c.width = 0
    return src
  })
  const project = createProject()
  project.format = 'custom-4096x4096'
  project.pages = [{ ...blankPage(), layers: [
    { id: 'paper', kind: 'box', x: 0, y: 0, w: 1, h: 1, ink: '#175486' },
    { id: 'photo', kind: 'image', x: .14, y: .26, w: .16, h: .1, angle: 23, photo,
      mask: 'ellipse', feather: { x: 0, y: 0, toX: .4, toY: 0, strength: 1 } },
  ] }]
  await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype
    const blit = proto.drawImage, decode = HTMLImageElement.prototype.decode
    let editor, preview, decodes = 0, retained, copies = 0, peak = 0, hold = false
    proto.drawImage = function (...args) {
      blit.apply(this, args)
      if (!this.canvas.matches('.pe-board canvas') || !(args[0] instanceof HTMLCanvasElement)) return
      if (this.canvas.width === 4096) editor = args[0]
      else if (args[0].width === this.canvas.width && args[0].height === this.canvas.height) {
        // Ignore the small compositing scratch used for the feathered mask.
        if (!preview) {
          preview = args[0]
          retained = editor?.width * editor?.height * 4
        } else {
          copies++
          peak = Math.max(peak, args.length === 9 ? args[3]*args[4]/(preview.width*preview.height) : 1)
        }
      }
    }
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this)
      if (this.src.startsWith('data:image/jpeg;')) {
        decodes++
        if (hold && decodes === 1) await new Promise(resolve => { window.resumePhoto = resolve })
      }
    }
    window.startProbe = () => { decodes = 0; hold = true }
    window.copies = () => copies
    window.stopProbe = () => {
      proto.drawImage = blit
      HTMLImageElement.prototype.decode = decode
      window.released = () => preview.width === 0
      return { copies, peak, decodes, retained }
    }
  })
  await page.locator('.ss-projects input[accept*=".json"]').setInputFiles({
    name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
  })
  const layer = page.locator('.pe-board [data-layer="photo"]')
  const canvas = page.locator('.pe-board canvas').first()
  const full = () => page.locator('.pe-board canvas[width="4096"][height="4096"]').first().waitFor()
  const sample = async () => canvas.evaluate(c => [.22, .54].map(x => {
    const [r,,b] = c.getContext('2d').getImageData(Math.round(c.width*x), Math.round(c.height*.31), 1, 1).data
    return r > b ? 'photo' : 'paper'
  }))
  const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await full()
  await settle()
  assert.deepEqual(await sample(), ['photo','paper'])
  const original = await layer.boundingBox()
  const x = original.x + original.width / 2, y = original.y + original.height / 2
  const dx = (await canvas.boundingBox()).width * .32
  await page.mouse.move(x, y)
  await page.mouse.down()
  await settle()
  await page.evaluate(() => window.startProbe())
  // Simulate a slow decode while the user continues moving. The very first
  // preview must use the last pointer position, without a catch-up frame.
  await page.mouse.move(x + dx*.2, y)
  await page.waitForFunction(() => !!window.resumePhoto)
  await page.mouse.move(x + dx, y, {steps: 10})
  await page.evaluate(() => window.resumePhoto())
  await settle()
  assert.equal(await page.evaluate(() => window.copies()), 0, 'Replayed a stale pose')
  assert.deepEqual(await sample(), ['paper','photo'])
  const preview = await canvas.evaluate(c => c.toDataURL())
  await page.mouse.move(x + dx*.4, y + 12, {steps: 6})
  await settle()
  await page.mouse.move(x + dx, y, {steps: 6})
  await settle()
  assert.equal(await canvas.evaluate((c, prev) => c.toDataURL() === prev, preview), true, 'Photo left stale pixels')
  const result = await page.evaluate(() => window.stopProbe())
  console.log('Large photo drag', result)
  assert.equal(result.decodes, 1, 'Decode the oversized photo once per gesture')
  assert.equal(result.retained, 0, 'Release the full-size editor scratch before preview')
  assert.ok(result.copies >= 2 && result.peak > 0 && result.peak < .1, 'Restore only the previous photo bounds')
  await page.mouse.up()
  await full()
  assert.deepEqual(await sample(), ['paper','photo'])
  assert.ok(await page.evaluate(() => window.released()), 'Preview pixels retained after drop')
}
