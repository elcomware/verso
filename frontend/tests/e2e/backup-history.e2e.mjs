import { assertManagedDialog } from '../helpers/managed-dialog.mjs'
import { chromium } from 'playwright'
import { mkdir,readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { writingDraft } from '../../src/features/articles/writingStarters.ts'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,deviceScaleFactor:2,serviceWorkers:'block'})
    const errors=[]
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.clock.install()
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const api=root+'/api/projects/'
    const articles=root+'/api/articles/'
    const model=await seedDesign(page,root,theme==='light'?'field':'clay')
    const get=async id=>(await page.request.get(api+id)).json()
    const name=theme==='light'?'Field Notes':'Made by Hand'
    const doc=await get(model.id)
    const source={...doc,name}
    assert.ok((await page.request.put(api+doc.id,{data:source})).ok())
    const initial=await get(doc.id)
    const books=[]
    for(const kind of ['book','article']){
      const draft=writingDraft(kind,'UTC','en',1)
      draft.title=kind==='book'?'Open air · '+theme:'The art of making shade · '+theme
      assert.ok((await page.request.put(articles+draft.id,{data:draft})).ok())
      books.push(draft)
    }
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
    const open=()=>button('Backups',page.locator('.ws-sections')).click()
    const pane=page.locator('.bh-settings')
    const dialog=page.getByRole('dialog')
    const rows=page.locator('.bh-history .ds-row')
    const row=title=>rows.filter({has:page.getByText(title,{exact:true})})
    const shot=async key=>{
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(1,1)
      await page.screenshot({path:out+'/'+key+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,key)
    }
    await page.goto(root+'/#settings')
    await open()
    const toggle=pane.getByRole('switch')
    assert.equal(await toggle.getAttribute('aria-checked'),'false')
    await pane.getByLabel('Schedule',{exact:true}).selectOption('1')
    await pane.getByLabel('Retention').selectOption('7')
    await toggle.click()
    await button('Back up now').click()
    await pane.getByRole('status').filter({hasText:'Backups saved'}).waitFor()
    assert.equal(await pane.getByRole('alert').count(),0,await pane.innerText())
    await row(name).waitFor()
    const filter=pane.getByLabel('Filter backup history')
    if(await filter.count()){
      await filter.selectOption(source.id)
      assert.equal(await pane.locator('.bh-history .ds-row').filter({hasNotText:name}).count(),0)
      await filter.selectOption('')
    }
    await shot('settings-versions')
    await button('Open folder').click()
    const download=page.waitForEvent('download')
    await button('Download',dialog.locator('.ds-row').filter({hasText:name+'.verso'})).click()
    const file=await download
    assert.ok(file.suggestedFilename().endsWith('.verso'))
    const originalBytes=await readFile(await file.path())
    const archive=unzipSync(originalBytes)
    assert.equal(JSON.parse(new TextDecoder().decode(archive['project.json'])).id,source.id)
    const visualRow=dialog.locator('.ds-row').filter({hasText:name+'.verso'})
    const writingRow=dialog.locator('.ds-row').filter({hasText:books[0].title+'.verso'})
    assert.equal(await button('Export selected recovery points',dialog).count(),0,'native-only archive action must not appear in the web review')
    const exportManifest=button('Export verification manifest',dialog)
    assert.equal(await exportManifest.isDisabled(),true)
    await visualRow.getByRole('checkbox').check()
    await writingRow.getByRole('checkbox').check()
    const writingDownload=page.waitForEvent('download')
    await button('Download',writingRow).click()
    const writingFile=await writingDownload
    const writingBytes=await readFile(await writingFile.path())
    const manifestDownload=page.waitForEvent('download')
    await exportManifest.click()
    const manifestFile=await manifestDownload
    assert.equal(manifestFile.suggestedFilename(),'Verso-recovery-inventory.json')
    const manifest=JSON.parse(await readFile(await manifestFile.path(),'utf8'))
    assert.equal(manifest.format,'verso.recovery-inventory')
    assert.equal(manifest.version,1)
    assert.equal(manifest.scope,'selected-local-project-backups')
    assert.equal(manifest.entries.length,2)
    assert.equal(manifest.totalBytes,originalBytes.length+writingBytes.length)
    for(const [id,bytes] of [[source.id,originalBytes],[books[0].id,writingBytes]]){
      const proof=manifest.entries.find(entry=>entry.projectId===id)
      assert.equal(proof.bytes,bytes.length)
      assert.equal(proof.sha256,createHash('sha256').update(bytes).digest('hex'))
      assert.ok(proof.filename.endsWith('.verso'))
    }
    assert.deepEqual(await get(doc.id),initial,'verification does not change the saved project')
    await dialog.getByText(/Verification manifest exported/).waitFor()
    await shot('backup-verification-manifest')
    await button('Close',dialog).click()
    assert.ok((await page.request.put(api+doc.id,{data:{...initial,name:name+' revised'}})).ok())
    const latest=await get(doc.id)
    await page.reload()
    await open()
    assert.equal(await toggle.getAttribute('aria-checked'),'true')
    assert.equal(await pane.getByLabel('Schedule',{exact:true}).inputValue(),'1')
    assert.equal(await pane.getByLabel('Retention').inputValue(),'7')
    const restore=title=>button('Restore',row(title)).click()
    await restore(name)
    await assertManagedDialog(dialog,theme)
    await dialog.getByText('Restore as a new editable copy',{exact:true}).waitFor()
    const safetyNote=dialog.locator('.bh-note small')
    await safetyNote.waitFor()
    assert.match(await safetyNote.innerText(),/no schedule will be restored/)
    // The text exists in the DOM even when truncated by CSS. Inspect every
    // actual line and assert that the full safety instruction fits its box.
    for(const [width,height] of [[1480,960],[768,1024],[390,844],[320,640]]){
      await page.setViewportSize({width,height})
      await safetyNote.scrollIntoViewIfNeeded()
      const visible=await safetyNote.evaluate(el=>{
        const range=document.createRange()
        range.selectNodeContents(el)
        const box=el.getBoundingClientRect()
        const lines=Array.from(range.getClientRects(),r=>r.toJSON())
        return {
          lines:lines.length, wrap:getComputedStyle(el).whiteSpace,
          fits:el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1&&
            lines.every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1&&r.top>=0&&r.bottom<=innerHeight+1)
        }
      })
      assert.notEqual(visible.wrap,'nowrap','Recovery safety note must wrap')
      assert.ok(visible.lines>0&&visible.fits,theme+' '+width+' full recovery safety note is visible')
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      if(width===320||width===390)await shot('settings-recovery-'+width)
    }
    await page.setViewportSize({width:1480,height:960})
    await shot('settings-recovery')
    await button('Cancel',dialog).click()
    assert.deepEqual(await get(doc.id),latest)
    await restore(name)
    await dialog.getByLabel('Recovered project name').fill(name+' restored')
    await page.route('**/api/projects/*',r=>r.fulfill({status:409,json:{error:'Write failed'}}),{times:1})
    await button('Restore backup',dialog).click()
    await dialog.getByRole('alert').waitFor()
    assert.deepEqual(await get(doc.id),latest)
    const recover=async prefix=>{
      const [response]=await Promise.all([
        page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().startsWith(prefix)),
        button('Restore backup',dialog).click()
      ])
      assert.ok(response.ok(),String(response.status()))
      await dialog.waitFor({state:'hidden'})
      return {id:response.url().slice(prefix.length)}
    }
    console.log(theme,'denied write preserved')
    const receipt=await recover(api)
    assert.notEqual(receipt.id,doc.id)
    const copy=await get(receipt.id)
    assert.equal(copy.name,name+' restored')
    assert.notEqual(copy.pages[0].id,initial.pages[0].id)
    assert.deepEqual(copy.pages[0].en,initial.pages[0].en)
    assert.deepEqual(await get(doc.id),latest)
    for(const book of books){
      console.log(theme,'recover',book.kind)
      await restore(book.title)
      const saved=await recover(articles)
      const recovered=await (await page.request.get(articles+saved.id)).json()
      assert.notEqual(saved.id,book.id)
      assert.equal(recovered.kind,book.kind)
      assert.equal(recovered.status,'draft')
      assert.ok(!recovered.scheduledAt&&!recovered.site)
    }
    console.log(theme,'waiting for timer')
    await page.clock.fastForward(3660000)
    console.log(theme,'timer fired')
    await row(name+' revised').filter({hasText:'Automatic'}).waitFor()
    await toggle.click()
    assert.equal(await toggle.getAttribute('aria-checked'),'false')
    // A sealed file with undecodable pixels must not become a new recovery point.
    const damaged=structuredClone(latest)
    damaged.pages[0].picture='data:image/jpeg;base64,AAAA'
    await page.route(api+doc.id,r=>r.fulfill({status:200,json:damaged}),{times:1})
    await button('Back up now').click()
    await pane.getByRole('alert').filter({hasText:name+' revised'}).waitFor()
    assert.equal(await row(name+' revised').count(),1)
    assert.deepEqual(await get(doc.id),latest)
    console.log(theme,'checking mobile')
    await page.setViewportSize({width:390,height:844})
    if(!await pane.isVisible())await open()
    await restore(name+' revised')
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await button('Cancel',dialog).click()
    assert.deepEqual(errors,[])
    console.log(theme,'manual, folder download, copy, cancel, denied save, recovery, book and article safety, persistence, schedule and mobile passed')
    await page.close()
  }
}finally{await browser.close()}
