import { openExportFormats } from '../helpers/poster-export.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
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
  const board = $('.pe-board canvas[width="1080"]')
  const save = async () => {
    await board.waitFor()
    await saveLocal(page)
  }
  const blankDesign = async () => {
    await click('Blank post')
    await page.locator('.sv-modes [data-stage=design]').click()
    await board.waitFor()
  }
  const rename = async (name) => {
    await tool('Project options').click()
    await page.getByLabel('Project name', { exact: true }).fill(name)
    await click('Rename')
    await $('.pe-title').filter({ hasText: name }).waitFor()
  }
  const openDesign = async (name) => {
    await $('.ws-open')
      .filter({ has: page.getByText(name, { exact: true }) })
      .click()
    await board.waitFor()
    assert.equal(await $('.pe-title').innerText(), name)
  }
  const exportFile = async (format) => {
    await tool('Export').click()
    const types = await openExportFormats(page)
    await types.locator('button[data-access="export.' + format + '"]').click()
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
  await page.goto(url + '/#create')
  await $('.new-modes').waitFor()
  assert.deepEqual(await api(), [])
  assert.equal(await page.getByText('Recent projects').count(), 0)
  await blankDesign()
  await save()
  const blank = (await api())[0]
  const design = await api('/' + blank.id)
  assert.equal(design.pages[0].logo, 'none')
  assert.doesNotMatch(JSON.stringify(design), /elcomware|https?:|social studio/i)
  const png = await exportFile('png')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350])
  const pixels = await page.evaluate(async (data) => {
    const image = await createImageBitmap(
      await new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }),
    )
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
    ctx.drawImage(image, 0, 0)
    const { width: w, height: h } = image
    const rgba = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer)
    image.close()
    let outside = 0, badge = 0
    for (const [i, colour] of rgba.entries()) {
      if (colour === rgba[0]) continue
      if (i % w >= w - 270 && i % w < w - 25 && i >= (h - 85) * w && i < (h - 25) * w) badge++
      else outside++
    }
    return { outside, badge }
  }, png.toString('base64'))
  assert.equal(pixels.outside, 0, 'The blank design stays solid outside the attribution area')
  assert.ok(pixels.badge > 500, 'Free exports must show the Verso badge at the bottom right')
  await click('My projects')
  await $('.ws-project').getByRole('button', { name: 'New content' }).click()
  await blankDesign()
  await tool('Templates').click()
  const templates = page.getByRole('dialog', { name: 'Page templates' })
  await templates.getByRole('button', { name: 'Announcement', exact: true }).click()
  await templates.waitFor({ state: 'detached' })
  await rename('Clay workshop')
  await save()
  const id = (await api())[0].id
  const original = await api('/' + id)
  assert.notEqual(blank.id, id)
  const titles = ['A guide to clay', 'Prepare', 'Shape', 'Finish', 'Visit the studio']
  const active = $('.pe-tile[aria-pressed="true"]')
  for (let i = 0; i < 5; i++) {
    if (i) await tool('Duplicate page').click()
    await $('[data-layer="title"]').dblclick()
    await $('.direct-copy').waitFor()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(titles[i])
    await tool('Finish editing').click()
    await tool('Project options').click()
    await tool('Edit caption').click()
    await page.getByLabel('Post caption', { exact: true }).fill('Lomé · ' + (i + 1))
    await page.getByLabel('Alternative text', { exact: true }).fill('View ' + (i + 1))
    await page.keyboard.press('Escape')
  }
  // Reordering a different page must preserve the active page by identity.
  const rendered = async tile => {
    const thumbnail = tile.locator('img[data-rendered]')
    await thumbnail.waitFor()
    return (await thumbnail.getAttribute('data-rendered')).split(':')[0]
  }
  const selectedID = await rendered(active)
  const draggedID = await rendered(tool('Page 2'))
  await tool('Page 2').dragTo(tool('Page 4'))
  assert.equal(await active.locator('small').textContent(), '5')
  assert.equal(await rendered(active), selectedID)
  assert.equal(await rendered(tool('Page 4')), draggedID)
  await save()
  const project = await api('/' + id)
  assert.equal(new Set(project.pages.map((p) => p.id)).size, 5)
  assert.equal(project.pages[4].id, selectedID)
  assert.equal(project.pages[3].id, draggedID)
  assert.deepEqual(
    project.pages.map((p) => p.en.title),
    [0, 2, 3, 1, 4].map((i) => titles[i]),
  )
  assert.deepEqual(
    project.pages.map((p) => p.en.alt),
    [1, 3, 4, 2, 5].map((n) => 'View ' + n),
  )
  assert.deepEqual(
    project.pages.map((p) => p.en.caption),
    [1, 3, 4, 2, 5].map((n) => 'Lomé · ' + n),
  )
  await tool('Page 4').click()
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
  const entries = unzipSync(await exportFile('zip'))
  assert.equal(Object.keys(entries).length, 16)
  const manifest = JSON.parse(Buffer.from(entries['manifest.json']))
  assert.equal(manifest.pages.length, 5)
  const doc = await PDFDocument.load(await exportFile('pdf'))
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
  const page4 = $('.pe-tile[aria-pressed="true"][title="Page 4"]')
  await page4.waitFor()
  await click('My projects')
  await openDesign(blank.name)
  assert.deepEqual(await api('/' + id), project)
  await click('My projects')
  await openDesign(original.name)
  await page4.waitFor()
  await tool('Project options').click()
  await page.getByLabel('Project name', { exact: true }).fill('Cancelled rename')
  await page.keyboard.press('Escape')
  await page.getByLabel('Project name', { exact: true }).waitFor({ state: 'detached' })
  assert.equal(await $('.pe-title').innerText(), original.name)
  // Projects waits for the active write. The canvas must stay mounted until it succeeds.
  let release
  const hold = new Promise((r) => (release = r))
  await page.route('**/api/projects/*', async (r) => {
    if (r.request().method() === 'PUT') await hold
    await r.continue()
  })
  const saving = page.waitForRequest(
    (r) => r.method() === 'PUT' && r.url().endsWith('/api/projects/' + id),
  )
  await rename('Changed before leaving')
  await click('My projects')
  await saving
  assert.ok(await board.isVisible())
  assert.deepEqual(await api('/' + id), project)
  release()
  await $('.ws-project').waitFor()
  await page.unroute('**/api/projects/*')
  await openDesign('Changed before leaving')
  await page.route('**/api/projects/*', (r) =>
    r.request().method() === 'PUT'
      ? r.fulfill({ status: 503, json: { error: 'Write failure' } })
      : r.continue(),
  )
  await rename('Recovered draft')
  await click('My projects')
  await page.getByText('Write failure', { exact: true }).waitFor()
  assert.equal(await $('.pe-title').innerText(), 'Recovered draft')
  assert.equal((await api('/' + id)).name, 'Changed before leaving')
  await page.unroute('**/api/projects/*')
  await click('My projects')
  await $('.ws-project').waitFor()
  const stored = await api('/' + id)
  assert.equal(stored.name, 'Recovered draft')
  assert.equal(stored.revision, project.revision + 2)
  assert.deepEqual(errors, [])
  console.log(
    'Guest PNG with Studio attribution, projects, five pages, drag order, archive, PDF artwork, cancellation, retry and revision checks passed.',
  )
} finally {
  await browser.close()
}
