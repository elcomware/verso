// Loopback guest; the only missing file is one created below in a disposable browser.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(18000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const capture = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(root + '/#media')
    await page.locator('.ml-card').first().waitFor()
    const stored = async (remove = false) =>
      page.evaluate(async (remove) => {
        const name = (await indexedDB.databases()).find((d) => d.name?.startsWith('studio-media-')).name
        const db = await new Promise((resolve) => {
          const r = indexedDB.open(name)
          r.onsuccess = () => resolve(r.result)
        })
        try {
          return await new Promise((resolve, reject) => {
            const tx = db.transaction('media', remove ? 'readwrite' : 'readonly')
            const store = tx.objectStore('media')
            const read = store.getAll()
            read.onsuccess = () => {
              if (remove)
                store.put({ ...read.result.find((a) => a.source === 'My uploads'), original: undefined })
            }
            tx.onabort = () => reject(tx.error)
            tx.oncomplete = () =>
              resolve(read.result.map((a) => [a.id, a.source, a.format, a.digest, !!a.original]))
          })
        } finally {
          db.close()
        }
      }, remove)
    await btn('Generate a pattern').click()
    const preview = dialog.getByRole('img')
    const before = await preview.getAttribute('src')
    await dialog.getByLabel('Tile size').selectOption('120')
    assert.notEqual(await preview.getAttribute('src'), before)
    await btn('Shuffle', dialog).click()
    await btn('Cancel', dialog).click()
    assert.deepEqual(await stored(), [])
    await btn('Generate a pattern').click()
    await preview.evaluate((img) => img.decode())
    await capture('media-generate')
    await btn('Add to library', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    const generated = await stored()
    assert.equal(generated.length, 1)
    assert.deepEqual(generated[0].slice(1, 3), ['Generated', 'SVG'])
    const file = '../assets/builtin/images/photographs/facade.jpg'
    const input = page.getByLabel('Upload images', { exact: true })
    await input.setInputFiles([file, file])
    await dialog.getByText('Duplicate', { exact: true }).waitFor()
    await capture('media-upload')
    await btn('Cancel', dialog).click()
    assert.deepEqual(await stored(), generated)
    await input.setInputFiles([file, file])
    await dialog.getByRole('checkbox').check()
    await btn('Import 1 file', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    const originals = await stored(true)
    assert.equal(originals.length, 2)
    await page.reload()
    await btn('My uploads').click()
    await btn('Preview facade').click()
    const relink = page.getByLabel('Choose original file', { exact: true })
    await relink.setInputFiles(file)
    await btn('Relink file', dialog).waitFor()
    await capture('media-relink')
    await btn('Cancel', dialog).click()
    assert.equal((await stored()).find((a) => a[1] === 'My uploads')[4], false)
    await relink.setInputFiles(file)
    await btn('Relink file', dialog).click()
    await page.getByText('Original relinked.').waitFor()
    assert.deepEqual(await stored(), originals)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
