// EW-082. Touch Chromium, system picker fixtures, real local IndexedDB and
// the isolated loopback project host. No device camera or external account.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { imageIssue, ImageProblem } from '../../src/features/media/mediaFiles.ts'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/phone-image'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 320, height: 690 }, isMobile: true, hasTouch: true })
page.setDefaultTimeout(20000)
const errors = []
const writes = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (req) => {
  const target = new URL(req.url())
  if (target.origin !== url && ['http:', 'https:'].includes(target.protocol))
    errors.push('Unexpected external request')
  if (req.method() === 'PUT' || req.method() === 'POST') writes.push(req.postData() || '')
})
const button = (name) => page.getByRole('button', { name, exact: true })
const tool = (title) => page.getByTitle(title, { exact: true })
const upload = async (files) => {
  await page.getByLabel('Upload images', { exact: true }).setInputFiles(files)
  if (Array.isArray(files)) {
    await page.getByRole('dialog').getByRole('checkbox').check()
    await button('Import '+files.length+' files').tap()
  }
}
const selected = page.locator('.ml-selected')
const alert = (text) => page.getByRole('alert').filter({ hasText: text }).waitFor()
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const projects = async () => (await page.request.get(url + '/api/projects')).json()
const saved = async (id) => (await page.request.get(url + '/api/projects/' + id)).json()

// Real little-endian EXIF IFDs, with orientation plus a synthetic GPS fix.
function fixture(jpeg, orientation) {
  const tiff = Buffer.alloc(152)
  const u16 = (n, offset) => tiff.writeUInt16LE(n, offset)
  const u32 = (n, offset) => tiff.writeUInt32LE(n, offset)
  function tag(offset, key, type, count, value) {
    u16(key, offset)
    u16(type, offset + 2)
    u32(count, offset + 4)
    u32(value, offset + 8)
  }
  tiff.write('II')
  u16(42, 2)
  u32(8, 4)
  u16(2, 8)
  tag(10, 0x0112, 3, 1, orientation)
  tag(22, 0x8825, 4, 1, 38)
  u16(5, 38)
  tag(40, 0, 1, 4, 0x0302)
  tag(52, 1, 2, 2, 78)
  tag(64, 2, 5, 3, 104)
  tag(76, 3, 2, 2, 87)
  tag(88, 4, 5, 3, 128)
  for (const [index, value] of [12, 34, 56, 123, 45, 56].entries()) {
    u32(value, 104 + index * 8)
    u32(1, 108 + index * 8)
  }
  const exif = Buffer.from('Exif\0\0')
  const head = Buffer.from([255, 216, 255, 225, 0, 0])
  head.writeUInt16BE(2 + exif.length + tiff.length, 4)
  // Also carry a private label in a distinct XMP segment. Rotating the
  // pixels and only deleting the EXIF marker must not leak the other label.
  const xmp = Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/">private-location</x:xmpmeta>')
  const meta = Buffer.from([255, 225, 0, 0])
  meta.writeUInt16BE(xmp.length + 2, 2)
  return {
    name: 'private-location-' + orientation + '.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([head, exif, tiff, meta, xmp, jpeg.subarray(2)]),
  }
}

async function library() {
  return page.evaluate(async () => {
    const name = (await indexedDB.databases()).find((x) => x.name.startsWith('studio-media-')).name
    const run = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    const db = await run(indexedDB.open(name))
    const rows = await run(db.transaction('media').objectStore('media').getAll())
    db.close()
    return Promise.all(
      rows.map(async (row) => {
        const original = new Uint8Array(await row.original.arrayBuffer())
        const img = new Image()
        img.src = row.src
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.naturalWidth
        c.height = img.naturalHeight
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const at = (x, y) => {
          const [r, g, b] = ctx.getImageData(c.width * x, c.height * y, 1, 1).data
          return r > 140 ? (g > 140 ? 'Y' : 'R') : b > 140 ? 'B' : 'G'
        }
        return {
          name: row.name,
          original: [...original],
          src: row.src,
          size: [c.width, c.height],
          corners: at(0.25, 0.25) + at(0.75, 0.25) + at(0.25, 0.75) + at(0.75, 0.75),
        }
      }),
    )
  })
}

try {
  await page.goto(url + '/#media')
  await button('My uploads').tap()
  const jpeg = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 320
      c.height = 192
      const ctx = c.getContext('2d')
      for (const [i, colour] of ['#f00', '#0f0', '#00f', '#ff0'].entries()) {
        ctx.fillStyle = colour
        ctx.fillRect((i % 2) * 160, Math.floor(i / 2) * 96, 160, 96)
      }
      return c.toDataURL('image/jpeg', 0.98).split(',')[1]
    }),
    'base64',
  )
  const camera = page.getByLabel('Camera photo', { exact: true })
  assert.equal(await camera.getAttribute('capture'), 'environment')
  assert.equal(await camera.getAttribute('accept'), 'image/*')
  for (const name of ['Take photo', 'Import assets', 'New collection']) {
    const bounds = await button(name).boundingBox()
    assert.ok(
      bounds && bounds.width >= 44 && bounds.height >= 44 && bounds.x >= 0 && bounds.x + bounds.width <= 320,
      name,
    )
  }
  await shot('picker')
  await camera.dispatchEvent('cancel')
  await page.getByText(/No photo taken/).waitFor()
  // System refusal and an unreadable file are separate cases. Neither
  // exception should expose a private filename to a notice or a project.
  await page.evaluate(() => {
    const click = HTMLInputElement.prototype.click
    HTMLInputElement.prototype.click = function () {
      HTMLInputElement.prototype.click = click
      throw new DOMException('private-location-6.jpg', 'NotAllowedError')
    }
  })
  await button('Take photo').tap()
  await alert(/Photo access denied/)
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = function () {
      File.prototype.arrayBuffer = read
      return Promise.reject(new DOMException('private-location-6.jpg', 'NotReadableError'))
    }
  })
  await upload(fixture(jpeg, 6))
  await alert(/Photo access denied/)
  assert.ok(!(await page.locator('body').innerText()).includes('private-location'))
  assert.deepEqual(await library(), [])
  await shot('denied')
  // Some pickers reject with a plain Error carrying a private path.
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = function () {
      File.prototype.arrayBuffer = read
      return Promise.reject(Error('private-location-6.jpg'))
    }
  })
  await upload(fixture(jpeg, 6))
  await alert(/Unable to load this image/)
  assert.doesNotMatch(await page.locator('body').innerText(), /private-location/)
  assert.equal(imageIssue(Error('private-location'), true), 'Impossible de charger cette image.')
  assert.match(imageIssue(new ImageProblem('quota'), true), /Espace insuffisant/)
  assert.deepEqual(await library(), [])
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), button('Take photo').tap()])
  assert.ok(!picker.isMultiple())
  await picker.setFiles(fixture(jpeg, 6))
  await selected.getByText('private-location-6', { exact: true }).waitFor()
  await selected.getByText(/without location metadata/).waitFor()
  await shot('private')
  const initial = await library()
  assert.equal(initial.length, 1)

  // Simulate the storage backend refusing a write while reads still work.
  await page.evaluate(() => {
    const transact = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (...args) {
      if (this.name.startsWith('studio-media-') && args[1] === 'readwrite') {
        IDBDatabase.prototype.transaction = transact
        throw new DOMException('private-location', 'QuotaExceededError')
      }
      return transact.apply(this, args)
    }
  })
  await upload([fixture(jpeg, 2), fixture(jpeg, 3)])
  await alert(/Not enough storage/)
  assert.deepEqual(await library(), initial)
  assert.deepEqual(await projects(), [])
  await shot('storage')
  // A picker can run out of space midway through a batch even when the
  // quota estimate succeeded. Abort the first write together with the second.
  await page.evaluate(() => {
    let count = 0
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'media' && ++count === 2) {
        IDBObjectStore.prototype.add = add
        window.quotaRefused = true
        throw new DOMException('private-location-3.jpg', 'QuotaExceededError')
      }
      return add.apply(this, args)
    }
  })
  await upload([fixture(jpeg, 2), fixture(jpeg, 3)])
  await page.waitForFunction(() => window.quotaRefused)
  await alert(/Not enough storage/)
  assert.doesNotMatch(await page.getByRole('alert').first().innerText(), /private-location/)
  assert.deepEqual(await library(), initial)
  // Give Chromium space for one more original, then request a pair. The
  // first insert must roll back with the second. Duplicates need no space.
  const cdp = await page.context().newCDPSession(page)
  const { usage } = await cdp.send('Storage.getUsageAndQuota', { origin: url })
  await cdp.send('Storage.overrideQuotaForOrigin', {
    origin: url,
    quotaSize: usage + fixture(jpeg, 2).buffer.length + 300,
  })
  // Some headless builds round the public estimate even when a DevTools
  // quota was set. In that case control only the estimate API. IndexedDB
  // still writes the first row and rolls it back in a real transaction.
  const originalSize = fixture(jpeg, 2).buffer.length
  const simulated = await page.evaluate(async size => {
    const {usage, quota} = await navigator.storage.estimate()
    if (quota - usage >= size && quota - usage < size * 2) return false
    navigator.storage.estimate = async () => ({usage, quota: usage + size + 300})
    return true
  }, originalSize)
  if (simulated) {
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: url })
    console.log('Using a controlled quota estimate. The browser did not report the requested range.')
  }
  await upload(fixture(jpeg, 6))
  await page.getByText('Duplicate images were skipped.').waitFor()
  await upload([fixture(jpeg, 2), fixture(jpeg, 3)])
  await alert(/Not enough storage/)
  assert.deepEqual(await library(), initial)
  await cdp.send('Storage.overrideQuotaForOrigin', { origin: url })
  if (simulated) await page.evaluate(() => { delete navigator.storage.estimate })
  await cdp.detach()
  await upload([1, 2, 3, 4, 5, 7, 8].map((n) => fixture(jpeg, n)))
  await button('Preview private-location-8').waitFor()
  const rows = await library()
  assert.equal(rows.length, 8)
  for (const [i, expected] of ['RGBY', 'GRYB', 'YBGR', 'BYRG', 'RBGY', 'BRYG', 'YGBR', 'GYRB'].entries()) {
    const row = rows.find((r) => r.name === 'private-location-' + (i + 1))
    assert.deepEqual(row.size, i < 4 ? [320, 192] : [192, 320])
    assert.equal(row.corners, expected, 'EXIF orientation ' + (i + 1))
    assert.ok(Buffer.from(row.original).equals(fixture(jpeg, i + 1).buffer))
    const working = Buffer.from(row.src.split(',')[1], 'base64')
    assert.ok(!working.includes('Exif') && !working.includes('GPS') && !working.includes('private-location'))
  }
  await page.setViewportSize({ width: 360, height: 800 })
  await button('Preview private-location-6').tap()
  await button('New image-layer design').tap()
  const layer = page.locator('.hit[aria-label="Photo"]')
  await layer.tap()
  // A real touch selection opens the visible phone inspector automatically.
  // The desktop rail button remains in DOM but is hidden in this phone state.
  const imageInspector=page.getByRole('region',{name:'Inspector',exact:true})
  await imageInspector.waitFor({state:'visible'})
  const done=imageInspector.getByRole('button',{name:'Done',exact:true})
  assert.ok(await done.isVisible(),'Touch selection opens the actual mobile inspector')
  await imageInspector.getByText('Focal point', { exact: true }).tap()
  const focus = tool('Set focal point')
  await focus.scrollIntoViewIfNeeded()
  const frame = await focus.boundingBox()
  const writing = page.waitForResponse((response) => {
    const request = response.request()
    if (request.method() !== 'PUT' || !request.url().includes('/api/projects/')) return false
    const layer = request.postDataJSON().pages[0].layers.find((x) => x.kind === 'image')
    return layer?.cropX !== undefined && layer?.cropY !== undefined
  })
  await focus.tap({ position: { x: frame.width * 0.35, y: frame.height * 0.78 } })
  assert.ok((await writing).ok())
  await shot('focus')
  await done.tap()
  await imageInspector.waitFor({state:'hidden'})
  const [summary] = await projects()
  const doc = await saved(summary.id)
  const photo = doc.pages[0].layers.find((x) => x.kind === 'image')
  assert.ok(Math.abs(photo.cropX - 0.35) < 0.025 && Math.abs(photo.cropY - 0.78) < 0.025)
  assert.ok(photo.photo === initial[0].src)
  assert.equal(doc.name, 'Photo')
  assert.ok(!JSON.stringify(doc).includes('private-location'))
  assert.ok(
    writes.every(
      (body) =>
        !body.includes('private-location') && !body.includes(fixture(jpeg, 6).buffer.toString('base64')),
    ),
  )
  await page.reload()
  await layer.waitFor()
  assert.deepEqual(await saved(summary.id), doc)
  assert.deepEqual(await library(), rows)
  // Verify the transferable archive as well as the saved local JSON.
  await tool('Export').first().tap()
  await page.getByRole('button', {name: /^Portable backup/}).tap()
  const [download] = await Promise.all([page.waitForEvent('download'), button('Save backup').tap()])
  const files = unzipSync(await readFile(await download.path()))
  assert.deepEqual(Object.keys(files).sort(), ['manifest.json', 'manifest.sha256', 'project.json'])
  const archived = JSON.parse(Buffer.from(files['project.json']))
  assert.equal(archived.pages[0].layers.find(l => l.kind === 'image').photo, initial[0].src)
  for (const file of Object.values(files)) {
    const bytes = Buffer.from(file)
    assert.ok(!bytes.includes('private-location') && !bytes.includes('Exif'))
    assert.ok(!bytes.includes(fixture(jpeg, 6).buffer.toString('base64')))
  }
  assert.deepEqual(errors, [])
  console.log(
    'Camera and gallery fixtures, denial, low storage, all eight EXIF orientations, private originals, GPS and XMP removal, touch focus and portable backup passed.',
  )
} catch (e) {
  await shot('failure')
  console.error((await page.locator('body').innerText()).slice(-480))
  throw e
} finally {
  await browser.close()
}
