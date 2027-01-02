import { assertManagedDialog } from '../helpers/managed-dialog.mjs'
// Disposable guest profiles. Only the OS directory chooser is substituted,
// using Chromium's real, temporary private file system for all I/O.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { versopack } from '../helpers/native.mjs'

const origin = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, {recursive:true})
const bytes = Buffer.from('{"ink":"#185e58","paper":"#fafafa","accent":"#cc9911"}')
const digest = createHash('sha256').update(bytes).digest('hex')
const pack = {
  name:'Studio.versopack',
  mimeType:'application/vnd.verso.pack+zip',
  buffer:versopack({
    schema:1,id:'local-palette',version:1,source:'Studio palette',license:'CC0-1.0',plan:'free',
    assets:[{id:'ink',type:'palette',mime:'application/json',file:'colors.json',sha256:digest,
      names:{en:'Ink',fr:'Encre'},keywords:{en:['green'],fr:['vert']},dependencies:[],category:'Print'}],
  },{'colors.json':bytes}),
}
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
try {
  for (const theme of ['light','dark']) {
    const page = await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},deviceScaleFactor:2})
    page.setDefaultTimeout(16000)
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    const button = (name,scope=page) => scope.getByRole('button',{name,exact:true})
    const dialog = page.getByRole('dialog')
    const pane = page.locator('.ds-settings')
    const section = async name => {
      await page.goto(origin+'/#settings')
      await button(name,page.locator('.ws-sections')).click()
      await pane.getByRole('heading',{name,exact:true}).waitFor()
    }
    const shot = async name => {
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    try {
      const project = await seedDesign(page,origin,theme==='light'?'field':'clay')
      await section('Storage')
      await button('Manage',pane).click()
      await button('Open',dialog).click()
      await page.waitForURL('**/#media')
      await page.getByLabel('Upload images',{exact:true}).setInputFiles('../assets/builtin/images/photographs/facade.jpg')
      await dialog.getByRole('checkbox').check()
      await button('Import 1 file',dialog).click()
      await dialog.waitFor({state:'hidden'})
      await section('Storage')
      await button('Manage',pane).click()
      const chooser = page.waitForEvent('filechooser')
      await button('Import pack',dialog).click()
      await (await chooser).setFiles(pack)
      await button('Install pack',dialog).click()
      await page.waitForURL('**/#packs')
      await page.locator('.pack-row').getByText('Studio palette').waitFor()
      await section('Storage')
      await pane.getByText('1 pack · '+bytes.length+' B').waitFor()
      await pane.getByText('Breakdown of measured files', {exact:true}).waitFor()
      await pane.getByText('Not disk capacity', {exact:true}).waitFor()
      assert.equal(await pane.getByRole('img',{name:'Breakdown of measured files'}).count(),1)
      await page.getByText('Pack installed',{exact:true}).waitFor({state:'hidden'})
      await shot('settings-storage')
      await button('Manage',pane).click()
      await dialog.getByText(/^1 file ·/).waitFor()
      await shot('installpack')
      await button('Manage',dialog).click()
      await page.locator('.pack-row').getByText('Studio palette').waitFor()
      await section('Storage')
      await button('Clear cache',pane).click()
      await button('Cancel',dialog).click()
      assert.equal(await pane.getByText('Preview memory cleared.').count(),0)
      await button('Clear cache',pane).click()
      await button('Clear cache',dialog).click()
      await pane.getByText('Preview memory cleared.').waitFor()
      await button('Review files',pane).click()
      await dialog.getByText('facade',{exact:true}).waitFor()
      await button('Close',dialog).click()
      await page.evaluate(()=>{
        window.showDirectoryPicker = async () => { throw new DOMException('Denied','NotAllowedError') }
      })
      await button('Move folder',pane).click()
      await button('Choose folder',dialog).click()
      await dialog.getByRole('alert').waitFor()
      assert.ok(await button('Move library',dialog).isDisabled())
      await button('Cancel',dialog).click()
      await page.evaluate(()=>{
        window.showDirectoryPicker = async () => {
          const parent = await navigator.storage.getDirectory()
          return parent.getDirectoryHandle('Studio',{create:true})
        }
      })
      await button('Move folder',pane).click()
      assert.equal(await button('Move library',dialog).isDisabled(), true)
      await button('Choose folder',dialog).click()
      await dialog.getByText('Studio',{exact:true}).waitFor()
      await dialog.getByRole('checkbox').check()
      await assertManagedDialog(dialog,theme)
      await shot('settings-location')
      await button('Cancel',dialog).click()
      await button('Move folder',pane).click()
      await button('Choose folder',dialog).click()
      await dialog.getByRole('checkbox').check()
      await button('Move library',dialog).click()
      await pane.getByText(/^Verso-[A-Fa-f0-9-]+$/).waitFor()
      const photo=await readFile('../assets/builtin/images/photographs/facade.jpg')
      const photoKey=createHash('sha256').update(photo).digest('hex')
      const location=await pane.getByText(/^Verso-[A-Fa-f0-9-]+$/).innerText()
      const readExternal=async key=>page.evaluate(async ({location,key})=>{
        const studio=await (await navigator.storage.getDirectory()).getDirectoryHandle('Studio')
        const handle=await studio.getDirectoryHandle(location)
        const file=await (await handle.getFileHandle(key)).getFile()
        return {size:file.size,hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).map(v=>v.toString(16).padStart(2,'0')).join('')}
      },{location,key})
      assert.deepEqual(await readExternal(photoKey),{size:photo.length,hash:photoKey})
      const mirror = () => page.evaluate(async digest=>{
        const parent = await navigator.storage.getDirectory()
        const studio = await parent.getDirectoryHandle('Studio')
        for await (const entry of studio.values()) {
          if(entry.name.startsWith('Verso-')) return (await (await entry.getFileHandle(digest)).getFile()).text()
        }
      },digest)
      assert.equal(await mirror(),bytes.toString())
      await page.reload()
      await section('Storage')
      await button('Review files',pane).click()
      await dialog.getByText('facade',{exact:true}).waitFor()
      await button('Close',dialog).click()
      await page.evaluate(async location=>{
        const studio=await (await navigator.storage.getDirectory()).getDirectoryHandle('Studio')
        window.showDirectoryPicker=async()=>({getDirectoryHandle:async()=>{throw new DOMException('Full','QuotaExceededError')}})
      },location)
      await button('Move folder',pane).click()
      await button('Choose folder',dialog).click()
      await button('Move library',dialog).click()
      await dialog.getByRole('alert').waitFor()
      await button('Cancel',dialog).click()
      await pane.getByText(location,{exact:true}).waitFor()
      await page.evaluate(async ({location,key})=>{
        const studio=await (await navigator.storage.getDirectory()).getDirectoryHandle('Studio')
        const handle=await studio.getDirectoryHandle(location)
        const writer=await (await handle.getFileHandle(key)).createWritable()
        await writer.write('corrupted external image')
        await writer.close()
      },{location,key:photoKey})
      await button('Review files',pane).click()
      await dialog.getByRole('alert').waitFor()
      await button('Close',dialog).click()
      await pane.getByText(/^Verso-[A-Fa-f0-9-]+$/).waitFor()
      await button('Move folder',pane).click()
      await button('Use device copy',dialog).click()
      await pane.getByText('On this device',{exact:true}).waitFor()
      assert.equal(await mirror(),bytes.toString())
      await button('Review files',pane).click()
      await dialog.getByText('facade',{exact:true}).waitFor()
      await button('Close',dialog).click()
      // A missing selected volume must remain explicit across relaunch.
      await page.evaluate(()=>{
        window.showDirectoryPicker=async()=>navigator.storage.getDirectory()
      })
      await button('Move folder',pane).click()
      await button('Choose folder',dialog).click()
      await button('Move library',dialog).click()
      const selected=await pane.getByText(/^Verso-[A-Fa-f0-9-]+$/).innerText()
      await page.evaluate(async name=>{
        await (await navigator.storage.getDirectory()).removeEntry(name,{recursive:true})
      },selected)
      await page.reload()
      await section('Storage')
      await pane.getByText(/The asset folder is unavailable/).waitFor()
      await button('Check again',pane).click()
      await pane.getByText(selected,{exact:true}).waitFor()
      await button('Move folder',pane).click()
      await button('Use device copy',dialog).click()
      await pane.getByText('On this device',{exact:true}).waitFor()
      assert.equal(await pane.getByRole('alert').count(),0)
      await page.evaluate(()=>{window.showDirectoryPicker = undefined})
      await button('Move folder',pane).click()
      const download = page.waitForEvent('download')
      await button('Back up packs',dialog).click()
      const file = await download
      assert.equal(file.suggestedFilename(), 'Verso-library.versopack')
      const payload = unzipSync(await readFile(await file.path()))
      assert.equal(Buffer.from(payload['0/colors.json']).toString(), bytes.toString())
      await section('Offline access')
      await pane.getByText('These are project shortcuts, not automatically downloaded copies.',{exact:true}).waitFor()
      await button('Check again',pane).click()
      await pane.getByLabel('Saved version to copy').selectOption(project.id)
      await button('Save offline copy',pane).click()
      await pane.getByText(/^Saved offline/).waitFor({timeout:45000})
      await pane.getByText('Offline drafts ready').waitFor()
      await pane.getByText('1 · '+bytes.length+' B').waitFor()
      await button('Manage',pane).waitFor()
      await page.locator('.ss-body').evaluate(el=>{el.scrollTop=0})
      await shot('settings-offline')
      await button('Manage',pane).click()
      const manager=page.getByRole('dialog',{name:'Voice models'})
      assert.equal(await manager.getByText(/ElevenLabs/).count(),0)
      await button('French',manager).click()
      await manager.getByRole('button',{name:/^Download /}).first().click()
      const install=page.getByRole('dialog',{name:'Download voice'})
      await install.getByText(/Download size/).waitFor()
      await button('Cancel',install).click()
      await button('Back',manager).click()
      await pane.getByText(/Network available/).waitFor()
      await page.context().setOffline(true)
      await pane.getByText(/Network offline/).waitFor()
      const opened = page.waitForEvent('popup')
      await pane.getByText('Open drafts',{exact:true}).click()
      const offline = await opened
      await offline.locator('.pe-board').waitFor({timeout:20000})
      assert.ok(offline.url().includes('/offline/studio.html'))
      const local = await offline.evaluate(() => new Promise((resolve,reject)=>{
        const db = indexedDB.open('social-studio:guest-drafts:v1')
        db.onerror=()=>reject(db.error)
        db.onsuccess=()=>{
          const drafts=db.result.transaction('drafts').objectStore('drafts').getAll()
          drafts.onsuccess=()=>{
            db.result.close()
            resolve(drafts.result.map(doc=>({id:doc.id,title:doc.pages[0].en.title})))
          }
          drafts.onerror=()=>reject(drafts.error)
        }
      }))
      assert.equal(local.length,1)
      assert.notEqual(local[0].id,project.id)
      assert.equal(local[0].title,project.pages[0].en.title)
      await offline.close()
      await page.context().setOffline(false)
      await pane.getByText(/Network available/).waitFor()
      const auto=pane.getByLabel('Automatic offline copies',{exact:true})
      const pinMode=theme==='light'?'recent':'favourites'
      if(pinMode==='favourites')await page.evaluate(id=>localStorage.setItem('social-studio.device.stars',JSON.stringify([id])),project.id)
      const sources=await(await page.request.get(origin+'/api/projects')).json()
      const expected=pinMode==='recent'?Math.min(5,sources.length):1
      await auto.selectOption(pinMode)
      await pane.getByText(/Automatic copies saved/).waitFor({timeout:45000})
      await page.waitForFunction(count=>{const p=JSON.parse(localStorage.getItem('social-studio.device.offline-pins.v1'));return p.rows.length===count&&p.rows.every(r=>r.state==='saved')},expected,{timeout:45000})
      const drafts=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
        const r=indexedDB.open('social-studio:guest-drafts:v1')
        r.onerror=()=>reject(r.error);r.onsuccess=()=>{
          const q=r.result.transaction('drafts').objectStore('drafts').getAll()
          q.onsuccess=()=>{r.result.close();resolve(q.result.map(x=>({id:x.id,title:x.pages[0].en.title})))}
        }
      }))
      const pinned=await drafts()
      assert.equal(pinned.length,1+expected)
      assert.ok(pinned.some(x=>x.id===local[0].id&&x.title===local[0].title),'Manual offline copy remains intact')
      await page.evaluate(()=>window.dispatchEvent(new Event('online')))
      await page.waitForTimeout(700)
      assert.deepEqual(await drafts(),pinned,'Repeated automatic checks must not produce duplicate copies')
      await pane.getByText('Offline drafts ready').waitFor()
      await shot('settings-offline-auto')
      await auto.selectOption('off')
      assert.deepEqual(await drafts(),pinned,'Disabling never deletes existing drafts')
      await button('Manage packs',pane).click()
      await page.waitForURL('**/#packs')
      await page.locator('.pack-row').getByText('Studio palette').waitFor()
      assert.ok((await page.request.get(origin+'/api/projects/'+project.id)).ok())
      await page.setViewportSize({width:320,height:700})
      for (const tab of ['Storage','Offline access']) {
        await section(tab)
        assert.ok(await pane.evaluate(e=>e.scrollWidth<=e.clientWidth+1), tab)
      }
      assert.deepEqual(errors,[])
    } catch (error) {
      console.error(errors, (await page.locator('body').innerText().catch(()=>'' )).slice(-720))
      throw error
    } finally {await page.context().close()}
  }
} finally {await browser.close()}
