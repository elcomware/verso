import {checkPosterPortalTheme} from '../helpers/poster-portal-theme.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
      hasTouch:true,colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const board=page.locator('.pe-board')
    const shot=async name=>{
      await page.mouse.move(1,1)
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'/#create')
    await button('Official projects').click()
    await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),
      button('Use starter').click()
    ])
    assert.ok(response.ok(),await response.text())
    const {id}=await response.json()
    const api=root+'/api/projects/'+id
const read=async url=> (await page.request.get(url)).json()
    const saved=await read(api)
    const original=saved.pages[0].layers
    const text=original.find(l=>l.en==='Coastal')
    const recovery=page.getByRole('dialog',{name:'Recover unsaved changes?'})
    const reject=r=>r.request().method()==='PUT'?r.fulfill({status:503,json:{error:'Offline'}}):r.continue()
    try{
      await board.locator('canvas').first().waitFor()
      await page.route(api,reject)
      await board.locator('[data-layer="'+text.id+'"]').first().click({force:true})
      const failed=page.waitForResponse(r=>r.url()===api&&r.status()===503)
      await page.keyboard.press('Control+d')
      await failed
      page.on('dialog',d=>d.accept())
      await page.reload()
      await recovery.waitFor()
      await recovery.locator('canvas[data-rendered]').first().waitFor()
      assert.equal(await recovery.getByRole('radio').count(),2)
      await checkPosterPortalTheme(recovery,theme)
      await shot('autosave')
      await button('Cancel',recovery).click()
      await recovery.waitFor({state:'hidden'})
      assert.deepEqual(await read(api),saved)
      await page.reload()
      await recovery.waitFor()
      await recovery.getByRole('radio').last().check()
      await recovery.getByRole('radio').first().check()
const created=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')&&r.url()!==api)
      await button('Recover a copy',recovery).click()
      const result=await created
      assert.ok(result.ok(),await result.text())
      const copy=await result.json()
      assert.notEqual(copy.id,id)
      const changed=await read(root+'/api/projects/'+copy.id)
      assert.equal(changed.pages[0].layers.length,original.length+1)
      assert.deepEqual(await read(api),saved)
      await recovery.waitFor({state:'hidden'})
      assert.deepEqual(errors,[])
    }catch(e){await shot('failure');throw e}
    finally{await page.close()}
  }
}finally{await browser.close()}
