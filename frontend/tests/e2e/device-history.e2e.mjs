import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { profileKeys } from '../../src/adapters/profileKeys.ts'
import { noiseTrack } from '../helpers/local-motion.mjs'
import { seedDesign } from '../helpers/bundled-design.mjs'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      locale: 'en-GB',
      colorScheme: theme,
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(12500)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const seeded = await seedDesign(page, root, theme === 'light' ? 'field' : 'clay')
    const endpoint = root + '/api/projects/' + seeded.id
    const load = async (url = endpoint) => (await page.request.get(url)).json()
    const first = await load()
    // A pending local voice remains unapproved. Every branch must keep its own
    // audio pointer and mix when its document is assigned a new project ID.
    const voice = async (project, encoded) => page.evaluate(async ({ database, project, encoded }) => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(database, 1)
        req.onupgradeneeded = () => req.result.createObjectStore('audio')
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      const tx = db.transaction('audio', encoded ? 'readwrite' : 'readonly')
      const store = tx.objectStore('audio')
      const key = 'voice:' + project
      if (encoded) {
        const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
        const blob = new Blob([bytes], { type: 'audio/wav' })
        store.put({ name: 'Pending.wav', blob }, 'file:' + key)
        store.put({ approved: false, muted: false, gain: 0.5 }, 'controls:' + key)
      }
      const mix = store.get('controls:' + key)
      const ref = store.get('file:' + key)
      let asset
      ref.onsuccess = () => {
        if (ref.result?.asset) asset = store.get(ref.result.asset)
      }
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
      db.close()
      const blob = (asset || ref).result.blob
      const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
      return { hash: [...new Uint8Array(hash)], approved: mix.result.approved, gain: mix.result.gain }
    }, { database: profileKeys.soundtracks, project, encoded })
    const recording = await voice(first.id, noiseTrack(1).toString('base64'))
    const current = 'Editorial ' + theme
    const put = async (doc) => assert.ok((await page.request.put(endpoint, { data: doc })).ok())
    // Store four genuine editable changes through the normal revision-aware API.
    // The server records their real timestamps; no synthetic actors/notes.
    const snapshots = [first]
    for (const edit of [
      doc => { doc.pages[0].layers.find(l=>l.id==='title').x += .012 },
      doc => { doc.pages[0].layers.find(l=>l.id==='title').size -= 8 },
      doc => { doc.pages[0].layers.find(l=>l.id==='wash').opacity = .40
        // The clay source has a genuinely locked cover. Explicitly unlock it in
        // this private editable revision so both themes exercise replacement;
        // locked-layer preservation is covered separately by the model test.
        if(theme==='dark')doc.pages[0].layers.find(l=>l.id==='photograph').locked=false
      },
      doc => { doc.name = current },
    ]) {
      const next=structuredClone(snapshots.at(-1))
      edit(next)
      await put(next)
      const saved=await load()
      assert.equal(saved.revision,next.revision+1)
      snapshots.push(saved)
    }
    const head = snapshots.at(-1)
    assert.deepEqual((await load(endpoint+'/history')).map(row=>row.revision),[4,3,2,1])
    for (const saved of snapshots.slice(0,-1)) {
      assert.deepEqual(await load(endpoint+'/history/'+saved.revision),saved)
    }
    await page.reload()
    const dialog = page.getByRole('dialog')
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const details = async (name) => {
      await btn('Options for ' + name, page.locator('.ws-project')).click()
      await btn('Project details', dialog).click()
      await dialog.locator('.recent-summary [data-rendered]').waitFor()
    }
    const library = page.locator('.ws-project')
    await btn('New folder', library).click()
    await dialog.getByLabel('Folder name').fill('Editorial')
    await btn('Blue', dialog).click()
    await btn('Create folder', dialog).click()
    await details(current)
    await btn('Duplicate', dialog).click()
    const cloneName = 'New release ' + theme
    await dialog.getByLabel('Project name').fill(cloneName)
    await dialog.getByLabel('Save in').selectOption({ label: 'Editorial' })
    const copyCover = dialog.locator('.recent-form[data-project-action=copy] .recent-summary img[data-rendered]')
    await copyCover.waitFor()
    assert.ok((await copyCover.getAttribute('data-rendered')).startsWith(head.pages[0].id + ':'))
    assert.ok(await copyCover.evaluate(async (img) => {
      await img.decode()
      return img.complete && img.naturalWidth > 0 && img.naturalHeight > 0
    }))
    await shot('projectCopy')
    await btn('Create copy', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    await details(cloneName)
    await btn('Show in folder', dialog).click()
    assert.deepEqual(await library.locator('.ws-open strong').allTextContents(), [cloneName])
    await btn('Back to folders', library).click()
    await btn('Options for ' + current, library).click()
    await btn('Save as starter', dialog).click()
    const starterName = 'Press kit ' + theme
    await dialog.getByLabel('Starter name').fill(starterName)
    const language=theme==='light'?'fr':'en'
    await dialog.getByLabel('Language').selectOption(language)
    const replacePhotos=dialog.getByLabel('Replace unlocked photos with placeholders',{exact:true})
    assert.equal(await replacePhotos.isChecked(),false)
    await replacePhotos.check()
    await dialog.locator('.recent-summary [data-rendered]').waitFor()
    await shot('duplicatecopy')
    await btn('Save starter', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    const starter=(await load(root+'/api/projects')).find(row=>row.name===starterName)
    assert.ok(starter && starter.id!==head.id)
    const source=await load(root+'/api/projects/'+starter.id)
    assert.equal(source.locale,language)
    let replacements=0
    for(let i=0;i<head.pages.length;i++){
      const from=head.pages[i],to=source.pages[i]
      if(from.picture){assert.match(to.picture,/^data:image\/png;base64,/);assert.notEqual(to.picture,from.picture);replacements++}
      if(from.background?.src){assert.match(to.background.src,/^data:image\/png;base64,/);assert.notEqual(to.background.src,from.background.src);replacements++}
      for(let j=0;j<(from.layers??[]).length;j++){
        const a=from.layers[j],b=to.layers[j]
        if(a.kind==='image'&&a.photo&&!a.locked){
          assert.match(b.photo,/^data:image\/png;base64,/)
          assert.notEqual(b.photo,a.photo)
          assert.equal(b.libraryPack,undefined);assert.equal(b.libraryItem,undefined)
          assert.deepEqual([b.x,b.y,b.w,b.h],[a.x,a.y,a.w,a.h])
          replacements++
        }else if(a.kind==='image'&&a.locked)assert.equal(b.photo,a.photo)
      }
    }
    assert.ok(replacements>0,'Actual original photo replaced in independent editable starter')
    assert.deepEqual(await load(root+'/api/projects/'+head.id),head)
    assert.deepEqual(await voice(starter.id),recording)
    assert.notEqual(source.pages[0].id,head.pages[0].id)
    await btn('Starters', library).click()
    await library.locator('.ws-open').filter({hasText:starterName}).click()
    await dialog.locator('canvas[data-rendered]').waitFor()
    await btn('Open a copy',dialog).waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.deepEqual(await load(root+'/api/projects/'+starter.id),source)
    await btn('My templates', library).click()
    await btn('Options for ' + starterName, library).waitFor()
    await btn('All projects', library).click()
    assert.deepEqual(await load(), head)
    await details(current)
    const facts=dialog.locator('.details-data')
    assert.equal(Number(await facts.locator('.document-bytes').getAttribute('title')),new Blob([(await (await page.request.get(endpoint)).text()).trim()]).size)
    await facts.getByText('Not recorded').waitFor()
    await facts.getByText('My projects').waitFor()
    await shot('projectInfo')
    await btn('Rename',dialog).click()
    assert.equal(await dialog.getByLabel('Project name').inputValue(),current)
    await btn('Cancel',dialog).click()
    await details(current)
    await btn('Version history', dialog).click()
    const history = page.locator('.device-history')
    await btn('Version 1', history).click()
    await history.locator('figure canvas[data-rendered]').waitFor()
    await history.locator('figure').getByText(first.name, { exact: true }).waitFor()
    await history.locator('.history-thumb img[data-rendered]').nth(1).waitFor()
    assert.equal(await history.locator('.history-page-controls').count(),first.pages.length>1?1:0)
    const art=history.locator('.history-artboard')
    const magnification=history.getByLabel('Preview magnification',{exact:true})
    await page.waitForFunction(()=>document.querySelector('.history-zoom output')?.textContent?.endsWith('%'))
    const fitted=await art.boundingBox()
    await btn('Zoom in',history).click()
    await page.waitForFunction(width=>document.querySelector('.history-artboard').getBoundingClientRect().width>width+5,fitted.width)
    assert.ok(Number.parseInt(await magnification.textContent())>0)
    await btn('Fit artwork',history).click()
    assert.ok(Math.abs((await art.boundingBox()).width-fitted.width)<1)
    assert.deepEqual(await load(),head,'Preview magnification is not a source mutation')
    // Navigate genuine five-version history and sort without mutating it.
    const versionRows=history.locator('.history-rows > button')
    const labels=()=>versionRows.evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-label')))
    assert.deepEqual(await labels(), ['Version 5','Version 4','Version 3','Version 2','Version 1'])
    await btn('Version 3', history).click()
    await history.locator('figure canvas[data-rendered]').waitFor()
    assert.equal(await btn('Version 3',history).getAttribute('aria-pressed'),'true')
    await history.locator('.history-thumb img[data-rendered]').nth(4).waitFor()
    await btn('Show oldest first',history).click()
    assert.deepEqual(await labels(), ['Version 1','Version 2','Version 3','Version 4','Version 5'])
    assert.equal(await btn('Version 3',history).getAttribute('aria-pressed'),'true')
    await btn('Show newest first',history).click()
    assert.deepEqual(await labels(), ['Version 5','Version 4','Version 3','Version 2','Version 1'])
    await shot('projectHistory')
    await page.setViewportSize({width:320,height:640})
    assert.ok(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await btn('Show oldest first',history).scrollIntoViewIfNeeded()
    const phoneSort=await btn('Show oldest first',history).boundingBox()
    assert.ok(phoneSort.width>=44&&phoneSort.height>=44)
    await btn('Show oldest first',history).click()
    assert.deepEqual(await labels(), ['Version 1','Version 2','Version 3','Version 4','Version 5'])
    await btn('Show newest first',history).click()
    await page.setViewportSize({width:1480,height:960})
    await btn('Version 1',history).click()
    await history.locator('figure canvas[data-rendered]').waitFor()
    await btn('Restore this version').click()
    await shot('projectRevert')
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), head)
    await btn('Save as a new project').click()
    await dialog.getByLabel('Project name').fill('Copy ' + theme)
    await btn('Create copy', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    const rows = await load(root + '/api/projects')
    const copy = rows.find((v) => v.name === 'Copy ' + theme)
    assert.ok(copy && copy.id !== first.id)
    assert.deepEqual(await voice(copy.id), recording)
    assert.deepEqual(await voice(first.id), recording)
    assert.notEqual((await load(root + '/api/projects/' + copy.id)).pages[0].id, first.pages[0].id)
    assert.deepEqual(await load(), head)
    await btn('Restore this version').click()
    await btn('Restore version', dialog).click()
    await history.waitFor({ state: 'hidden' })
    const restored = await load()
    assert.equal(restored.revision, head.revision + 1)
    assert.deepEqual(restored.pages, first.pages)
    assert.equal(restored.name, first.name)
    assert.deepEqual(await load(endpoint + '/history/' + head.revision), head)
    await page.reload()
    await details(first.name)
    await btn('Version history', dialog).click()
    await btn('Version ' + head.revision, history).click()
    await history.locator('figure').getByText(current, { exact: true }).waitFor()
    await btn('Restore this version').click()
    const newer = { ...restored, name: 'Other window ' + theme }
    await put(newer)
    await btn('Restore version', dialog).click()
    await dialog.getByRole('alert').waitFor()
    assert.equal((await load()).name, newer.name)
    await btn('Cancel', dialog).click()
    await btn('Back to projects').click()
    await history.waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
