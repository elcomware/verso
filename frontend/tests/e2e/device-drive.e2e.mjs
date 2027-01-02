// Exercise real offline retention. No remote access, credentials or changes.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {mkdir} from 'node:fs/promises'
import { chromium } from 'playwright'
const origin='http://127.0.0.1:'+process.env.STUDIO_PORT
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const accountId='2'.repeat(32),generation='offline-drive-fixture'
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const root={id:'root',name:'Studio',folder:true,parentId:'app'}
const item={id:'photo',name:'field.png',size:bytes.length,mime:'image/png',folder:false,
  parentId:root.id,digest:createHash('sha256').update(bytes).digest('hex')}
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({colorScheme:theme,viewport:{width:1440,height:970}})
    page.setDefaultTimeout(12000)
    const errors=[]
    let consent=false,downloads=0
    const button=(name,root=page)=>root.getByRole('button',{name,exact:true})
    const pane=page.locator('.ds-settings')
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',async route=>{
      const req=route.request()
      const url=new URL(req.url())
      if(url.origin!==origin){errors.push('External request');return route.abort()}
      if(!url.pathname.startsWith('/api/'))return route.continue()
      const reply=json=>route.fulfill({json,headers:{'X-Studio-Workspace':generation}})
      if(url.pathname==='/api/billing')return reply({
        configured:true,tier:'mini',signedIn:true,accountEnabled:true,accountId,email:'owner@example.test',
        workspace:{id:accountId,role:'owner',actions:['projects.read','projects.write','assets.read','assets.write']},
      })
      if(url.pathname==='/api/account/google/status')return reply({enabled:true,linked:true,drive:consent})
      if(url.pathname.startsWith('/api/drive')){
        assert.equal(req.method(),'GET')
        assert.equal(req.headers()['x-studio-workspace'],generation)
        assert.ok(consent)
        if(url.pathname==='/api/drive')return reply({folder:root,entries:[item]})
        if(url.pathname==='/api/drive/download'&&url.searchParams.get('id')===item.id){
          downloads++
          return route.fulfill({body:bytes,contentType:item.mime})
        }
        errors.push('Unexpected transfer')
      }
      if(/^\/api\/(projects|kits)(\/|$)/.test(url.pathname)){
        const headers=req.headers()
        delete headers['x-studio-workspace']
        return route.continue({headers})
      }
      return route.fulfill({status:404,json:{}})
    })
    await page.goto(origin+'/#settings')
    await button('Offline access',page.locator('.ws-sections')).click()
    await pane.getByText('Not connected').waitFor()
    assert.equal(await button('Choose files',pane).count(),0)
    consent=true
    await button('Check again',pane).click()
    await button('Choose files',pane).click()
    const drive=page.locator('dialog.studio-drive'),form=drive.locator('form')
    await button('Download field.png',drive).click()
    await form.getByLabel('Save image to').selectOption('library')
    assert.ok(await button('Add to My uploads',form).isDisabled())
    await form.getByRole('checkbox').check()
    await button('Add to My uploads',form).click()
    await drive.getByText('Added to My uploads.').waitFor()
    await button('Close Drive',drive).click()
    await pane.getByText('1 · '+bytes.length+' B').waitFor()
    assert.equal(downloads,1)
    await button('Backup settings',pane).click()
    const backup=page.getByRole('dialog',{name:'Google Drive backups'})
    await button('Automatic draft backups · 0',backup).click()
    await backup.getByText(/includes original videos/).waitFor()
    await button('Close',backup).click()
    await page.evaluate(()=>{
      const key='social-studio.account.'+'2'.repeat(32)+'.drive-backup.v1'
      localStorage.setItem(key,JSON.stringify([{id:'offline-queue-proof',status:'waiting'}]))
      window.dispatchEvent(new Event('studio:backup'))
    })
    await page.context().setOffline(true)
    await pane.getByText(/1 waiting · 0 need attention/).waitFor()
    assert.equal(await button('Backup settings',pane).count(),0)
    await page.screenshot({path:out+'/offline-queue-'+theme+'.png',animations:'disabled'})
    await page.evaluate(()=>localStorage.removeItem('social-studio.account.'+'2'.repeat(32)+'.drive-backup.v1'))
    await page.context().setOffline(false)
    consent=false
    await button('Check again',pane).click()
    await pane.getByText('Not connected').waitFor()
    assert.equal(await button('Backup settings',pane).count(),0)
    await button('Open media',pane).click()
    await page.waitForURL('**/#media')
    await button('My uploads').first().click()
    await page.locator('.ml').getByText('field',{exact:true}).first().waitFor()
    assert.deepEqual(errors,[])
    await page.context().close()
    console.log(theme,'Drive status, explicit offline image retention, backup consent and disconnected copy passed.')
  }
}finally{await browser.close()}
