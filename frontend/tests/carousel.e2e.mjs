// Exercise guest creation, the real renderer and exports against an empty loopback store.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { PDFDocument, PDFName } from 'pdf-lib'
import { unzipSync } from 'fflate'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, acceptDownloads: true })
  page.setDefaultTimeout(12000)
  const $ = (s) => page.locator(s)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const tool = (name) => page.getByTitle(name, { exact: true })
  const api = async (path = '') => (await page.request.get(url + '/api/projects' + path)).json()
  const save = async () => {
    await page.keyboard.press('Control+s')
    await tool('Saved locally · Ctrl+S').waitFor()
  }
  const exportFile = async (index) => {
    await $('.top .gold').click()
    await $('.types button').nth(index).click()
    const evt = page.waitForEvent('download', { timeout: 45000 })
    await $('.dialog .gold').click()
    return await readFile(await (await evt).path())
  }
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(url + '/')
      ? r.continue()
      : r.abort(),
  )
  await page.goto(url + '/#advanced')
  await $('.proof-art canvas[width="1080"]').waitFor()
  assert.deepEqual(await api(), [])
  assert.equal(await page.getByText('Recent projects').count(), 0)
  await click('Blank canvas')
  await save()
  const blank = (await api())[0]
  const design = await api('/' + blank.id)
  assert.equal(design.pages[0].logo, 'none')
  assert.doesNotMatch(JSON.stringify(design), /elcomware|https?:|social studio/i)
  const png = await exportFile(0)
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350])
  const pixels = await page.evaluate(async (data) => {
    const image = await createImageBitmap(
      await new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }),
    )
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
    ctx.drawImage(image, 0, 0)
    return [
      ...new Set(new Uint32Array(ctx.getImageData(0, 0, image.width, image.height).data.buffer)),
    ].slice(0, 8)
  }, png.toString('base64'))
  assert.equal(pixels.length, 1, 'A blank export must be solid with no watermark or branding')
  await click('Open projects')
  await click('Announcement')
  await click('Use template')
  await tool('Saved locally · Ctrl+S').waitFor()
  const id = (await api())[0].id
  const original = await api('/' + id)
  const headline = $('.right textarea').first()
  for (let i = 0; i < 5; i++) {
    if (i) await tool('Duplicate page').click()
    await headline.fill(['A guide to clay', 'Prepare', 'Shape', 'Finish', 'Visit the studio'][i])
    await tool('Caption').click()
    await page.getByLabel('Post caption', { exact: true }).fill('Lomé · ' + (i + 1))
    await page.getByLabel('Alternative text', { exact: true }).fill('View ' + (i + 1))
    await page.keyboard.press('Escape')
  }
  await tool('Page 2').dragTo(tool('Page 4'))
  assert.equal(await $('.pages .active em').textContent(), '4')
  await save()
  const project = await api('/' + id)
  assert.equal(new Set(project.pages.map((p) => p.id)).size, 5)
  assert.deepEqual(
    project.pages.map((p) => p.en.caption),
    [1, 3, 4, 2, 5].map((n) => 'Lomé · ' + n),
  )
  await tool('Brand').click()
  await page.getByLabel('Brand name', { exact: true }).fill('Local')
  await page.getByLabel('Apply to every page').uncheck()
  await click('Apply theme')
  await tool('Page 1').click()
  await tool('Brand').click()
  await page.getByLabel('Brand name', { exact: true }).fill('Shared')
  await click('Apply theme')
  await save()
  const themed = await api('/' + id)
  assert.deepEqual(
    themed.pages.map((p) => p.brand.name),
    ['Shared', 'Shared', 'Shared', 'Local', 'Shared'],
  )
  await tool('Undo').click()
  await tool('Undo').click()
  await tool('Page 4').click()
  await save()
  const restored = await api('/' + id)
  assert.deepEqual(restored.pages, project.pages)
  project.revision = restored.revision
  project.updated = restored.updated
  const entries = unzipSync(await exportFile(4))
  assert.equal(Object.keys(entries).length, 16)
  const manifest = JSON.parse(Buffer.from(entries['manifest.json']))
  assert.equal(manifest.pages.length, 5)
  const doc = await PDFDocument.load(await exportFile(3))
  assert.equal(doc.getPageCount(), 5)
  const jpg = []
  for (const [idx, p] of manifest.pages.entries()) {
    const n = String(idx + 1).padStart(2, '0')
    assert.deepEqual([p.number, p.id, p.width, p.height], [idx + 1, project.pages[idx].id, 1080, 1350])
    assert.deepEqual([p.jpeg, p.png, p.copy], [n + '.jpg', n + '.png', n + '.txt'])
    const img = Buffer.from(entries[p.png])
    assert.deepEqual([img.length, img.readUInt32BE(16), img.readUInt32BE(20)], [p.pngBytes, 1080, 1350])
    assert.equal(p.jpegBytes, entries[p.jpeg].length)
    assert.ok(p.jpegBytes > 10000)
    jpg.push(Buffer.from(entries[p.jpeg]).toString('base64'))
    const { caption, alt } = project.pages[idx].en
    assert.equal(Buffer.from(entries[p.copy]).toString(), caption + '\n\nAlt text\n' + alt)
    assert.deepEqual([p.caption, p.alt], [caption, alt])
    const pdfPage = doc.getPage(idx)
    assert.deepEqual(pdfPage.getSize(), { width: 1080, height: 1350 })
    const objects = pdfPage.node.Resources().lookup(PDFName.of('XObject'))
    const x = objects.lookup(objects.keys()[0])
    const media = Buffer.from(x.getContents()).toString('base64')
    const same = await page.evaluate(
      async (images) => {
        const [a, b] = await Promise.all(
          images.map(async (bytes) => {
            const image = await createImageBitmap(
              await new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], {
                type: 'image/jpeg',
              }),
            )
            if (image.width !== 1080 || image.height !== 1350) throw Error('Invalid JPEG dimensions')
            const ctx = new OffscreenCanvas(108, 135).getContext('2d')
            ctx.drawImage(image, 0, 0, 108, 135)
            return ctx.getImageData(0, 0, 108, 135).data
          }),
        )
        return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length
      },
      [media, jpg.at(-1)],
    )
    assert.ok(same < 3, 'PDF artwork does not match corresponding JPEG')
  }
  assert.equal(new Set(jpg).size, 5)
  await page.reload()
  await $('.pages .active[title="Page 4"]').waitFor()
  await click('Open projects')
  await click('Clay workshop')
  assert.deepEqual(await api('/' + id), project)
  await $('.saved button:first-child').filter({ hasText: blank.name }).click()
  await tool('Saved locally · Ctrl+S').waitFor()
  assert.equal(await page.getByLabel('Project name').inputValue(), blank.name)
  await click('Open projects')
  await $('.saved button:first-child').filter({ hasText: original.name }).click()
  await $('.pages .active[title="Page 4"]').waitFor()
  const name = page.getByLabel('Project name')
  let release
  const hold = new Promise((r) => (release = r))
  await page.route('**/api/projects/*', async (r) => {
    if (r.request().method() === 'PUT') await hold
    await r.continue()
  })
  await name.fill('Changed before leaving')
  await click('Open projects')
  await click('Cancel')
  assert.ok(await name.evaluate((n) => n === document.activeElement))
  release()
  await tool('Saved locally · Ctrl+S').waitFor()
  assert.equal(await name.inputValue(), 'Changed before leaving')
  await page.unroute('**/api/projects/*')
  await page.route('**/api/projects/*', (r) => r.fulfill({ status: 503, json: { error: 'Write failure' } }))
  await name.fill('Recovered draft')
  await click('Open projects')
  await $('.desk-retry button').first().waitFor()
  assert.equal(await name.inputValue(), 'Recovered draft')
  await page.unroute('**/api/projects/*')
  await click('Retry')
  await $('.project-desk').waitFor()
  const stored = await api('/' + id)
  assert.equal(stored.name, 'Recovered draft')
  assert.equal(stored.revision, project.revision + 2)
  assert.deepEqual(errors, [])
  console.log(
    'Neutral guest PNG, desk, five pages, drag order, archive, PDF artwork, cancellation, retry and revision checks passed.',
  )
} finally {
  await browser.close()
}
