import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
import {checkPosterPortalTheme} from '../helpers/poster-portal-theme.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const path='../assets/builtin/fonts/DMMono_400Regular.ttf'
const face='StudioFont_'+createHash('sha256').update(await readFile(path)).digest('hex').slice(0,32)
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
      colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(18000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const read=async id=>(await page.request.get(root+'/api/projects/'+id)).json()
    const saved=()=>page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/'))
    await page.goto(root+'/#create')
    await button('Official projects').click()
    await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
    const [response]=await Promise.all([saved(),button('Use starter').click()])
    assert.ok(response.ok(),await response.text())
    const source=await read((await response.json()).id)
    const id=crypto.randomUUID().replaceAll('-','')
    const name='Coastal type '+theme
    const pg=source.pages[0]
    const headline=p=>p.layers.find(l=>l.en==='Coastal')
    const second=p=>p.layers.find(l=>l.en==='Forms')
    headline(pg).face=face
    headline(pg).name='Lead'
    second(pg).name='Title'
    second(pg).fr='Formes'
    second(pg).runs={
      en:[{from:0,to:2,typeface:face}],
      fr:[{from:1,to:4,typeface:face,bold:true}],
    }
    const fixture={...source,id,name,revision:0}
    const put=await page.request.put(root+'/api/projects/'+id,{data:fixture})
    assert.ok(put.ok(),await put.text())
    const before=await read(id)
    await page.goto(root+'/#projects')
    await page.locator('.ws-open').filter({hasText:name}).click()
    const notice=page.locator('.pe-centre .type-warning')
    await page.locator('.pe-board [data-layer="'+headline(pg).id+'"]').click()
    await notice.click()
    const modal=page.getByRole('dialog',{name:'Replace a missing font'})
    await modal.waitFor()
    assert.ok((await modal.getByLabel('Missing font').innerText()).includes('2 text layers'))
    await checkPosterPortalTheme(modal,theme)
    await page.mouse.move(1,1)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/missingfont-'+theme+'.png',animations:'disabled'})
    await modal.locator('summary').click()
    assert.deepEqual(await modal.getByRole('listitem').allTextContents(),['Page 1 · Lead','Page 1 · Title'])
    await chooseFont(modal.getByLabel('Replacement'),'PlayfairDisplay')
    assert.equal(await modal.locator('.sf-proof').evaluate(el=>el.style.fontFamily),'PlayfairDisplay')
    await page.keyboard.press('Escape')
    await modal.waitFor({state:'detached'})
    assert.deepEqual(await read(id),before)
    await notice.click()
    await chooseFont(modal.getByLabel('Replacement'),'Manrope')
    await page.route('**/api/projects/*',r=>r.fulfill({status:409,json:{error:'Copy unavailable'}}),{times:1})
    await button('Replace in copy',modal).click()
    await modal.getByRole('alert').filter({hasText:'Could not save a copy'}).waitFor()
    assert.deepEqual(await read(id),before)
    const [copyReceipt]=await Promise.all([saved(),button('Replace in copy',modal).click()])
    assert.ok(copyReceipt.ok(),await copyReceipt.text())
    await modal.waitFor({state:'detached'})
    const copy=await read((await copyReceipt.json()).id)
    assert.notEqual(copy.id,id)
    assert.notEqual(copy.pages[0].id,before.pages[0].id)
    assert.equal(copy.name,name+' (font copy)')
    assert.equal(headline(copy.pages[0]).face,'Manrope')
    assert.deepEqual(second(copy.pages[0]).runs,{
      en:[{from:0,to:2,typeface:'Manrope'}],
      fr:[{from:1,to:4,typeface:'Manrope',bold:true}],
    })
    assert.equal(second(copy.pages[0]).face,second(pg).face)
    assert.deepEqual(await read(id),before)
    await notice.click()
    await page.setViewportSize({width:376,height:812})
    assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await button('Import font',modal).click()
    const reattach=page.getByRole('dialog',{name:/Reattach font/})
    const file=reattach.getByLabel('Font file')
    assert.ok(await file.isDisabled())
    await reattach.getByRole('checkbox').check()
    await file.setInputFiles('../assets/builtin/fonts/Inter_400Regular.ttf')
    await reattach.getByRole('alert').filter({hasText:/does not match/}).waitFor()
    await file.setInputFiles(path)
    await reattach.waitFor({state:'detached'})
    await modal.waitFor({state:'detached'})
    await notice.filter({hasText:'Using Inter'}).waitFor({state:'hidden'})
    assert.deepEqual(await read(id),before)
    assert.deepEqual(errors,[])
    await page.close()
    console.log(theme,'missingfont, preview, cancel, independent copy, EN/FR spans, original preserved, narrow layout and exact import passed')
  }
}finally{await browser.close()}
