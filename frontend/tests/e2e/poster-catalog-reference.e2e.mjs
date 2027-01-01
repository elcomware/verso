// Exact Review 03 poster catalogue states, distinct from the general
// Templates category tested by starter-shelf.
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
      colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const group=page.getByRole('group',{name:'Library',exact:true})
    const button=(scope,name)=>scope.getByRole('button',{name,exact:true}).first()
    const gallery=page.locator('.starter-gallery.official')
    const filters=button(gallery,'Filters')
    const shot=async name=>{
      if(name==='templatefilter')await page.waitForFunction(()=>[...document.querySelectorAll('.official .sh-cover img')].length>0&&
        [...document.querySelectorAll('.official .sh-cover img')].every(i=>i.complete&&i.naturalWidth>0))
      else await page.locator('.cg-library .cg-card').first().waitFor()
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(1,1)
      await page.locator('.toast').waitFor({state:'hidden'})
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format=posters]').click()
    await button(group,'Templates').click()
    assert.equal(await button(group,'Templates').getAttribute('aria-pressed'),'true')
    await page.locator('.cg-library .cg-card').first().waitFor()
    await shot('templates')
    await button(group,'Official projects').click()
    await gallery.getByText('Featured starters',{exact:true}).waitFor()
    await filters.click()
    const dialog=page.getByRole('dialog')
    await dialog.getByLabel('Industry',{exact:true}).waitFor()
    await dialog.getByLabel('Language',{exact:true}).selectOption('en')
    await shot('templatefilter')
    await dialog.getByLabel('Industry',{exact:true}).selectOption('culture')
    await button(dialog,'Show starters').click()
    await gallery.locator('[data-starter="official:showcase-coastal-forms"] .sh-open').waitFor()
    await filters.click()
    assert.equal(await dialog.getByLabel('Industry',{exact:true}).inputValue(),'culture')
    assert.equal(await dialog.getByLabel('Language',{exact:true}).inputValue(),'en')
    await button(dialog,'Cancel').click()
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
