import { openMediaSource } from '../helpers/media-sources.mjs'
// Loopback guest; the only missing file is one created below in a disposable browser.
import { chromium } from 'playwright'
import { mkdir,readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'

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
    const projectIDs=async()=> (await (await page.request.get(root+'/api/projects')).json()).map(row=>row.id).sort()
    const beforeIntake=await projectIDs()
    await btn('Import assets').click()
    const routes=page.getByRole('dialog',{name:'Import assets',exact:true})
    for(const title of ['Images','Fonts','3D models','Start a video project'])await btn(title,routes).waitFor()
    await routes.getByRole('group',{name:'Asset types'}).waitFor()
    await routes.getByText('Images and fonts belong to the workspace',{exact:false}).waitFor()
    await page.setViewportSize({width:360,height:806})
    assert.ok(await routes.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    for(const row of await routes.locator('.ml-intake-route').all()){
      assert.ok((await row.boundingBox()).height>=44)
    }
    await page.setViewportSize({width:1480,height:960})
    await capture('media-import-routes')
    await btn('Cancel',routes).click()
    assert.deepEqual(await projectIDs(),beforeIntake,'Opening or closing shared import creates no project')
    // The non-image choices enter existing native owners, never a fake image importer.
    await btn('Import assets').click()
    await btn('Fonts',routes).click()
    const shelf=page.locator('.ml-shelf')
    await shelf.getByRole('heading',{name:'Fonts',exact:true}).waitFor()
    await btn('Browse fonts',shelf).click()
    const fonts=page.getByRole('dialog',{name:'Font library',exact:true})
    await fonts.getByText('Import a font',{exact:true}).click()
    assert.ok(await btn('Choose font file',fonts).isDisabled(),'Native font import requires actual source permission')
    await btn('Close fonts',fonts).click()
    await btn('Import assets').click()
    await btn('3D models',routes).click()
    await shelf.getByRole('heading',{name:'3D models',exact:true}).waitFor()
    await shelf.locator('input[accept=".glb,.gltf"]').setInputFiles('tests/fixtures/growth.glb')
    await btn('Add model',dialog).waitFor()
    await btn('Cancel',dialog).click()
    assert.deepEqual(await projectIDs(),beforeIntake,'Cancelled native model review creates no project')
    await openMediaSource(page,'On device')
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
                for(const row of read.result.filter(a=>a.source==='My uploads')) store.put({...row,original:undefined})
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
    const photos = '../assets/builtin/images/photographs'
    await btn('Import assets').click()
    const fileChooser=page.waitForEvent('filechooser')
    await btn('Images',routes).click()
    await (await fileChooser).setFiles([file, file,photos+'/chair.jpg'])
    await dialog.getByText('Duplicate in this batch', { exact: true }).waitFor()
    await page.getByRole('dialog',{name:'Import images',exact:true}).waitFor()
    await dialog.getByText('Video and audio: Video Maker → Import media.',{exact:false}).waitFor()
    assert.equal(await dialog.getByText('.versopack',{exact:false}).count(),0)
    const accept=await input.getAttribute('accept')
    assert.ok(accept.includes('image/jpeg')&&!accept.includes('video/')&&!accept.includes('audio/'))
    await dialog.getByLabel('Destination collection').selectOption('new')
    await dialog.getByLabel('Collection name').fill('Editorial picks')
    assert.equal(await dialog.locator('.media-candidate').count(),3)
    await dialog.getByRole('status').filter({hasText:'2 ready to import · 1 duplicate skipped'}).waitFor()
    assert.ok(await btn('Import 2 files',dialog).isDisabled())
    await dialog.getByRole('checkbox').check()
    assert.ok(await btn('Import 2 files',dialog).isEnabled())
    await capture('media-upload')
    const duplicateRow=dialog.locator('.media-candidate[data-duplicate=true]')
    assert.equal(await duplicateRow.count(),1)
    await duplicateRow.getByRole('button').click()
    assert.equal(await dialog.locator('.media-candidate').count(),2)
    assert.ok(await btn('Import 2 files',dialog).isEnabled())
    await btn('Cancel', dialog).click()
    assert.deepEqual(await stored(), generated)
    const destination = dialog.getByLabel('Destination collection')
    await input.setInputFiles([file, file, photos+'/chair.jpg'])
    await destination.selectOption('new')
    await dialog.getByRole('checkbox').check()
    assert.ok(await btn('Import 2 files',dialog).isDisabled())
    await dialog.getByLabel('Collection name').fill('Editorial picks')
    await btn('Import 2 files', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    const originals = await stored(true)
    assert.equal(originals.length, 3)
    const members = () => page.evaluate(()=>{
      const key = Object.keys(localStorage).find(k=>k.endsWith('.studio-media-v1'))
      return JSON.parse(localStorage.getItem(key)).collections.find(c=>c.name==='Editorial picks').items.sort()
    })
    assert.deepEqual(await members(),originals.filter(a=>a[1]==='My uploads').map(a=>a[0]).sort())
    await page.reload()
    await btn('My uploads').click()
    await btn('Preview facade').click()
    const relink = page.getByLabel('Choose original file', { exact: true })
    await relink.setInputFiles(file)
    await btn('Relink file', dialog).waitFor()
    await dialog.locator('.media-relink-original').getByText('facade · JPEG',{exact:true}).waitFor()
    await dialog.locator('.media-relink-selected').getByText('facade.jpg',{exact:true}).waitFor()
    // Actual selected filename may differ while the content hash is identical.
    // The chooser is inside the modal and reuses the real existing relink guard.
    const alternative=dialog.getByRole('button',{name:'Change file',exact:true})
    const picking=page.waitForEvent('filechooser')
    await alternative.click()
    await (await picking).setFiles({name:'original-copy.jpg',mimeType:'image/jpeg',buffer:await readFile(file)})
    await dialog.locator('.media-relink-selected').getByText('original-copy.jpg',{exact:true}).waitFor()
    await dialog.getByText('Original file hash matches.',{exact:true}).waitFor()
    await page.setViewportSize({width:390,height:844})
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok((await alternative.boundingBox()).height>=44)
    await page.setViewportSize({width:1480,height:960})
    const checkFolder = async () => {
      await dialog.getByLabel('Search folder',{exact:true}).setInputFiles(photos)
      await btn('Relink 2 files',dialog).waitFor()
      await dialog.locator('.folder-found').getByText('chair',{exact:true}).waitFor()
    }
    await checkFolder()
    await capture('media-relink')
    await btn('Cancel', dialog).click()
    assert.equal((await stored()).find((a) => a[1] === 'My uploads')[4], false)
    await relink.setInputFiles(file)
    await checkFolder()
    await btn('Relink 2 files',dialog).click()
    await page.getByText('Originals relinked · 2').waitFor()
    assert.deepEqual(await members(),originals.filter(a=>a[1]==='My uploads').map(a=>a[0]).sort())
    assert.deepEqual(await stored(), originals)
    // Explicit project creation is the only video/audio route. Native video
    // import still uses existing chooser/decoder and stores source with project.
    await btn('Import assets').click()
    await btn('Start a video project',routes).click()
    await page.locator('.pm-root').waitFor()
    const ribbon=page.locator('.sv-ribbon')
    await btn('Import media',ribbon).click()
    const videoImport=page.getByRole('dialog',{name:'Import media',exact:true})
    await btn('Upload audio',videoImport).waitFor()
    const clipChooser=page.waitForEvent('filechooser')
    await btn('Import clip',videoImport).click()
    await (await clipChooser).setFiles('../assets/builtin/videos/firstline/01.mp4')
    await page.locator('.pm-clip').first().locator('.vm-filmstrip[data-ready]').waitFor()
    const projectID=await page.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
    await saveLocal(page)
    const native=await (await page.request.get(root+'/api/projects/'+projectID)).json()
    assert.equal(native.videoProject,true)
    assert.ok(native.pages.some(p=>p.timing?.source?.asset),'Actual native clip source attached to project')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
