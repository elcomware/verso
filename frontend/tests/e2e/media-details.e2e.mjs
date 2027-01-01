import { assertManagedDialog } from '../helpers/managed-dialog.mjs'
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
// Preview a silent PCM file and the bundled clip in a fresh, isolated profile.
const wav = Buffer.alloc(44 + 16000)
wav.write('RIFF')
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(8000, 24)
wav.writeUInt32LE(16000, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(wav.length - 44, 40)
const recordings = {
  audio: wav.toString('base64'),
  video: (await readFile('../assets/builtin/videos/firstline/01.mp4')).toString('base64'),
}
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const doc = await seedDesign(page, root, theme === 'light' ? 'field' : 'clay')
    const load = async () => (await page.request.get(root + '/api/projects/' + doc.id)).json()
    const original = await load()
    await page.goto(root + '/#media')
    await page.locator('.ml-card img').first().waitFor()
    await shot('media')
    await page.setViewportSize({width:1024,height:720})
    const tabs=page.locator('.ml-tabs')
    const shelf=page.locator('.ml-shelf')
    await btn('Graphics',tabs).click()
    await btn('Elements',dialog).click()
    await dialog.locator('.creative-tile canvas').first().waitFor()
    await btn('Close',dialog).click()
    await btn('Fonts',tabs).click()
    await shelf.getByLabel('Typeface').selectOption('DM')
    await shelf.getByLabel('Preview text').fill('Studio 03')
    await shot('media-fonts')
    await btn('Browse fonts',shelf).click()
    await dialog.getByLabel('Search fonts').fill('Inter')
    await btn('Close fonts',dialog).click()
    await btn('Audio',tabs).click()
    await shelf.getByText('No matching recordings.').waitFor()
    await page.evaluate(async fixtures => {
      const history = (await indexedDB.databases()).filter(d => d.name.startsWith('studio-generation-v1-'))
      if(history.length !== 1)throw Error('Expected one isolated recording history')
      await new Promise((resolve, reject) => {
        const request = indexedDB.open(history[0].name)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('outputs', 'readwrite')
          tx.onabort = () => reject(tx.error)
          tx.oncomplete = () => { db.close(); resolve() }
          for(const [kind, data] of Object.entries(fixtures)) {
            const ext = kind === 'audio' ? 'wav' : 'mp4'
            const file = new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], 'Studio.' + ext,
              { type: kind + '/' + ext })
            tx.objectStore('outputs').add({ id:kind, file, prompt:'', created: Date.now(), credit:'Verso',
              engine:{id:'local.sample',provider:'Local',kind,model:'Studio 03',licence:'Test',format:file.type} })
          }
        }
      })
    }, recordings)
    for(const tab of ['Video','Audio']){
      await btn(tab,tabs).click()
      const player = shelf.locator(tab.toLowerCase())
      const filter = shelf.getByLabel('Search recordings')
      await player.waitFor()
      await filter.fill('unknown')
      await shelf.getByText('No matching recordings.').waitFor()
      await filter.fill('Studio 03')
      await player.evaluate(async media => { media.muted = true; await media.play() })
      await page.waitForFunction(selector=>document.querySelector(selector)?.currentTime > 0,'.ml-shelf '+tab.toLowerCase())
      await player.evaluate(media=>media.pause())
      await shot('media-'+tab.toLowerCase())
    }
    await btn('3D',tabs).click()
    await page.locator('input[accept=".glb,.gltf"]').setInputFiles('tests/fixtures/growth.glb')
    await btn('Add model',dialog).waitFor()
    await shot('media-model')
    await btn('Cancel',dialog).click()
    assert.deepEqual(await load(), original)
    await btn('On device',tabs).click()
    await page.setViewportSize({width:1480,height:960})
    await page.reload()
    await page.locator('.ml-card img').first().waitFor()
    await page
      .getByLabel('Upload images', { exact: true })
      .setInputFiles('../assets/builtin/images/photographs/facade.jpg')
    await dialog.getByRole('checkbox').check()
    await btn('Import 1 file', dialog).click()
    await btn('Preview facade').click()
    await btn('Inspect image').click()
    await btn('View licence', dialog).waitFor()
    const replaceBounds = await btn('Replace file',dialog).boundingBox()
    const useBounds = await btn('Use in project',dialog).boundingBox()
    assert.ok(useBounds.x-replaceBounds.x-replaceBounds.width<=16,'Asset actions form one right-aligned group')
    const squarePreview = dialog.locator('.ml-zoom')
    const metadata = dialog.locator('.asset-details > section')
    const [squareBounds, detailBounds] = await Promise.all([squarePreview.boundingBox(), metadata.boundingBox()])
    assert.ok(squareBounds && detailBounds && Math.abs(squareBounds.y-detailBounds.y)<=20,'Metadata starts beside the actual preview, not its vertical midpoint')
    await btn('Edit details', dialog).waitFor()
    await shot('media-inspect-square')
    await btn('View licence', dialog).click()
    await dialog.getByLabel('Credit', { exact: true }).fill('Atelier 03')
    await dialog.getByLabel('Source or creator').fill('Atelier')
    await dialog.getByLabel('Usage rights').fill('Internal only')
    await dialog.getByLabel('Tags').fill('studio-test')
    await dialog.getByLabel('Include credit in projects').check()
    await assertManagedDialog(dialog,theme)
    const back=await btn('Back to asset',dialog).boundingBox()
    const save=await btn('Save details',dialog).boundingBox()
    assert.ok(Math.abs(back.y-save.y)<3&&save.x>=back.x+back.width,'Rights actions share the footer')
    await shot('mediausage')
    await btn('Save details', dialog).click()
    await page.getByText('Details saved.').waitFor()
    await page.reload()
    await btn('My uploads').click()
    await page.getByLabel('Search media').fill('studio-test')
    await btn('Preview facade').click()
    await btn('Inspect image').click()
    await dialog.getByText('Internal only', { exact: true }).waitFor()
    await dialog.locator('.asset-tags').getByText('studio-test', {exact: true}).waitFor()
    await btn('Edit details',dialog).click()
    assert.equal(await dialog.getByLabel('Tags').inputValue(),'studio-test')
    await btn('Back to asset',dialog).click()
    await btn('Use in project', dialog).click()
    await btn(doc.name, dialog).click()
    await btn('Insert on page', dialog).waitFor()
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), original)
    await btn('Use in project', dialog).click()
    await btn(doc.name, dialog).click()
    await btn('Insert on page', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    await saveLocal(page)
    const changed = await load()
    assert.equal(changed.pages[0].layers.length, original.pages[0].layers.length + 1)
    assert.equal(changed.pages[0].layers[0].kind, 'image')
    for (const lang of ['en', 'fr']) assert.ok(changed.pages[0][lang].caption.includes('Atelier 03'))
    assert.deepEqual(changed.pages.slice(1), original.pages.slice(1))
    await page.getByTitle('Undo', { exact: true }).first().click()
    await saveLocal(page)
    assert.deepEqual((await load()).pages, original.pages)
    await page.getByTitle('Redo', { exact: true }).first().click()
    await saveLocal(page)
    assert.deepEqual((await load()).pages, changed.pages)
    await page.goto(root + '/#media')
    await btn('My uploads').click()
    await btn('Asset details: facade').click()
    const replacement = page.getByLabel('Select replacement image', { exact: true })
    const file = '../assets/builtin/images/photographs/chair.jpg'
    await replacement.setInputFiles(file)
    const review = page.locator('.media-review')
    await btn('Cancel', review).click()
    await dialog.getByText('Internal only', { exact: true }).waitFor()
    await replacement.setInputFiles(file)
    await review.getByRole('checkbox').check()
    await btn('Replace file', review).click()
    await page.getByText('Library file replaced.').waitFor()
    await btn('Asset details: chair').click()
    await dialog.getByText('Unverified', { exact: true }).waitFor()
    assert.deepEqual((await load()).pages, changed.pages)
    await btn('Close',dialog).click()
    await page.getByLabel('Search media').fill('')
    // Genuine bundled landscape plate, imported normally: no attributed pack usage or invented rights.
    await page.getByLabel('Upload images',{exact:true}).setInputFiles('../assets/builtin/images/plates/architecture-world.jpg')
    await dialog.getByRole('checkbox').check()
    await btn('Import 1 file',dialog).click()
    await btn('Asset details: architecture-world').click()
    await dialog.getByText('Unverified',{exact:true}).waitFor()
    const landscape = await dialog.locator('.ml-zoom').evaluate(img => ({w:img.naturalWidth,h:img.naturalHeight,box:img.getBoundingClientRect().toJSON(),fit:getComputedStyle(img).objectFit}))
    const landscapeDetails=await metadata.boundingBox()
    assert.ok(landscape.w>landscape.h && landscape.fit==='contain')
    assert.ok(Math.abs(landscape.box.width/landscape.box.height-landscape.w/landscape.h)<.04,'Landscape preview preserves intrinsic ratio without an artificial vertical frame')
    assert.ok(landscapeDetails && Math.abs(landscape.box.y-landscapeDetails.y)<=20)
    await shot('media-inspect')
    await page.setViewportSize({width:390,height:844})
    await dialog.getByText('Unverified',{exact:true}).scrollIntoViewIfNeeded()
    const mobilePreview=await dialog.locator('.ml-zoom').boundingBox()
    const mobileDetails=await metadata.boundingBox()
    assert.ok(mobilePreview && mobileDetails && mobileDetails.y>=mobilePreview.y+mobilePreview.height,'Mobile metadata follows preview in the same scrollable dialog')
    await btn('Close',dialog).click()
    assert.deepEqual((await load()).pages, changed.pages)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
