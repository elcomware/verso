// EW-013. All pictures and the missing original are local fixtures.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const out = process.env.STUDIO_RESULTS || 'test-results/media-library'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true })
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const button = (name) => page.getByRole('button', { name, exact: true })
const field = (name) => page.getByLabel(name, { exact: true })
const upload = (files) => field('Upload images').setInputFiles(files)
const count = () => page.locator('.ml-card').count()
const photo = async (format, colour) => {
  const data = await page.evaluate(
    ({ format, colour }) => {
      const canvas = document.createElement('canvas')
      canvas.width = 120
      canvas.height = 80
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = colour
      ctx.fillRect(0, 0, 100, 80)
      return canvas.toDataURL('image/' + format)
    },
    { format, colour },
  )
  assert.ok(data.startsWith('data:image/' + format + ';'))
  return {
    name: 'sample.' + format,
    mimeType: 'image/' + format,
    buffer: Buffer.from(data.split(',')[1], 'base64'),
  }
}
const vector = (shape) => ({
  name: 'Island.svg',
  mimeType: 'image/svg+xml',
  buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><title>Remove me</title>' +
      shape +
      '</svg>',
  ),
})
try {
  await page.goto(url + '/#media')
  await button('My uploads').tap()
  const png = await photo('png', '#745338'),
    jpg = await photo('jpeg', '#307735'),
    webp = await photo('webp', '#243589')
  const svg = vector(
    '<g transform="translate(5 10)"><rect x="0" y="0" width="80" height="50" fill="#123456" /></g>',
  )
  await upload([svg, { ...svg, name: 'copied.svg' }, png, jpg, webp])
  await page.getByRole('dialog').getByRole('checkbox').check()
  await button('Import 4 files').tap()
  await page.getByText('Duplicate images were skipped.').waitFor()
  assert.equal(await count(), 4)
  await upload([{ ...png, name: 'another-name.png' }])
  await page.locator('.ml-selected').getByText('My uploads · PNG').waitFor()
  assert.equal(await count(), 4)
  await upload([vector('<text x="1" y="8">Convert to a path first</text>')])
  await page.getByRole('alert').filter({ hasText: 'static SVG' }).waitFor()
  assert.equal(await count(), 4)
  await button('Preview Island').tap()
  await button('Bookmark Island').tap()
  await button('New collection').tap()
  await field('Collection name').fill('Profile originals')
  await button('Create collection').tap()
  await button('Edit details').tap()
  await field('Source or creator').fill('Atelier Clément')
  await field('Rights note').fill('Approved campaign only')
  await field('Tags').fill('water, shoreline')
  await button('Save details').tap()
  await page.getByText('Details saved.').waitFor()
  await page.reload()
  await button('My uploads').tap()
  for (const text of ['Approved', 'CLÉMENT', 'shoreline', 'svg water atelier']) {
    await field('Search media').fill(text)
    await button('Preview Island').waitFor()
    assert.equal(await count(), 1)
  }
  await page.screenshot({ path: out + '/media-desktop.png' })
  await button('New image-layer design').tap()
  await page.locator('.pe-board canvas').first().waitFor()
  await saveLocal(page)
  const projects = await (await page.request.get(url + '/api/projects')).json()
  const project = projects.find((row) => row.name === 'Island')
  const saved = async () => (await page.request.get(url + '/api/projects/' + project.id)).json()
  const before = await saved()
  assert.ok(before.pages[0].layers[0].photo.startsWith('data:image/jpeg;base64,'))
  assert.ok(!JSON.stringify(before).includes('Atelier Clément'))
  // Remove just the local original, retaining its private catalogue entry.
  const stored = await page.evaluate(async () => {
    const name = (await indexedDB.databases()).find((v) => v.name?.startsWith('studio-media-')).name
    const db = await new Promise((resolve, reject) => {
      const op = indexedDB.open(name)
      op.onsuccess = () => resolve(op.result)
      op.onerror = () => reject(op.error)
    })
    const row = await new Promise((resolve, reject) => {
      const tx = db.transaction('media', 'readwrite'),
        store = tx.objectStore('media'),
        all = store.getAll()
      let entry
      all.onsuccess = () => {
        entry = all.result.find((a) => a.name === 'Island')
        store.put({ ...entry, original: undefined })
        // Simulate a pre-library JPEG-only record. Its existing preview
        // remains usable although it never had a private original.
        const legacy = all.result.find((a) => a.format === 'WebP')
        store.put({
          ...legacy,
          name: 'Archive',
          original: undefined,
          format: undefined,
          digest: undefined,
          origin: undefined,
        })
      }
      tx.oncomplete = () => resolve(entry)
      tx.onabort = () => reject(tx.error)
    })
    db.close()
    return { source: await row.vectorSource.text(), vector: await row.original.text(), digest: row.digest }
  })
  assert.equal(stored.source, svg.buffer.toString())
  assert.equal(stored.digest.length, 64)
  assert.ok(stored.vector.includes('rect') && !stored.vector.includes('Remove me'))
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto(url + '/#media')
  await button('My uploads').tap()
  await field('Search media').fill('archive unverified')
  await button('Preview Archive').tap()
  await button('New image-layer design').waitFor()
  assert.equal(await count(), 1)
  assert.equal(await button('Relink original').count(), 0)
  assert.ok(await page.locator('.ml-grid').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await page.setViewportSize({ width: 320, height: 650 })
  await button('Saved').tap()
  await button('Relink original').waitFor()
  assert.equal(await button('New image-layer design').count(), 0)
  await field('Choose original file').setInputFiles(jpg)
  await page.getByRole('alert').filter({ hasText: 'does not match' }).waitFor()
  await field('Choose original file').setInputFiles({ ...svg, name: 'restored.svg' })
  await button('Relink file').tap()
  await page.getByText('Original relinked.').waitFor()
  await button('Collections').tap()
  await button('Preview Island').tap()
  await page.locator('.ml-selected').getByText('Approved campaign only').waitFor()
  await button('Edit details').tap()
  assert.equal(await field('Source or creator').inputValue(), 'Atelier Clément')
  await page.screenshot({ path: out + '/media-phone.png' })
  assert.ok(await page.getByRole('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await page.keyboard.press('Escape')
  await button('Delete image').tap()
  await button('Remove image').tap()
  await button('Preview Island').waitFor({ state: 'detached' })
  assert.deepEqual(await saved(), before)
  assert.deepEqual(errors, [])
  console.log(
    'Four formats, sanitised local SVG, duplicate imports, source, rights, tags, matching relink, collections and project isolation passed.',
  )
} catch (error) {
  await page.screenshot({ path: out + '/failure.png' })
  console.error((await page.locator('body').innerText()).slice(-850))
  throw error
} finally {
  await browser.close()
}
