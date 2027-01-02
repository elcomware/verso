// Exact Review 03 poster catalogue states, distinct from the general
// Templates category tested by starter-shelf.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir,readFile,readdir } from 'node:fs/promises'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
// Verify the actual native source recipes, not assumed screenshot labels.
const posterDirectory=new URL('../../../assets/builtin/starters/posters/',import.meta.url)
const sourceFormats=[]
for(const name of await readdir(posterDirectory)){
  const manifest=JSON.parse(await readFile(new URL(name+'/manifest.json',posterDirectory),'utf8'))
  for(const file of Object.values(manifest.documents)){
    const source=JSON.parse(await readFile(new URL(name+'/'+file,posterDirectory),'utf8'))
    sourceFormats.push(source.format)
  }
}
assert.ok(sourceFormats.length>40&&sourceFormats.every(format=>format==='portrait'),'The current genuine poster inventory has one orientation')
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
      if(name!=='page-templates')await page.waitForFunction(()=>[...document.querySelectorAll('.official .sh-cover img')].length>0&&
        [...document.querySelectorAll('.official .sh-cover img')].every(i=>i.complete&&i.naturalWidth>0))
      else await page.locator('.cg-library .cg-card').first().waitFor()
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(1,1)
      await page.locator('.toast').waitFor({state:'hidden'})
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'/#posters')
    await gallery.getByText('Official projects',{exact:true}).waitFor()
    assert.equal(await button(group,'Official projects').getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('.new-modes [data-mode=posters]').getAttribute('aria-current'),'page')
    await page.goto(root+'/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format=posters]').click()
    await gallery.getByText('Official projects',{exact:true}).waitFor()
    assert.equal(await gallery.locator('.sh-featured .sh-tile').count(),5)
    assert.equal(await gallery.locator('.sh-more .sh-tile').count(),4)
    const originals=await gallery.locator('.sh-tile').evaluateAll(rows=>rows.map(r=>r.dataset.starter))
    assert.equal(new Set(originals).size,9)
    const selected=gallery.locator('.sh-details')
    await selected.locator('.starter-proof canvas[data-rendered]').waitFor()
    const about=gallery.getByRole('button',{name:'About this gallery',exact:true})
    await about.click()
    assert.match(await gallery.locator('.gallery-help-body').innerText(),/Complete editable starters.*Page templates are reusable layouts/)
    await about.click()
    const grid=gallery.locator('.sh-featured')
    const [gridBox,proofBox]=await Promise.all([grid.boundingBox(),selected.boundingBox()])
    assert.ok(gridBox&&proofBox&&proofBox.x>=gridBox.x+gridBox.width-1&&proofBox.x+proofBox.width<=1480,'Starter selected side proof aligns within desktop gallery')
    const priorProjects=await (await page.request.get(root+'/api/projects')).json()
    const second=gallery.locator('.sh-tile .sh-open').nth(1)
    const secondName=await second.getAttribute('aria-label')
    await second.click()
    await selected.getByRole('heading',{name:secondName,exact:true}).waitFor()
    await selected.locator('.starter-proof canvas[data-rendered]').waitFor()
    assert.equal(await page.locator('dialog[open]').count(),0)
    assert.deepEqual(await (await page.request.get(root+'/api/projects')).json(),priorProjects,'Changing selection never creates an editable copy')
    await gallery.locator('.sh-tile .sh-open').first().click()
    await selected.locator('.starter-proof canvas[data-rendered]').waitFor()
    await shot('templates')
    // Legacy reusable page templates remain distinct, truthful and reachable.
    await button(group,'Page templates').click()
    assert.equal(await button(group,'Page templates').getAttribute('aria-pressed'),'true')
    const pageTemplates=page.locator('.cg-library[data-kind=poster] .cg-card')
    await pageTemplates.first().waitFor()
    assert.deepEqual(await pageTemplates.locator('b').allTextContents(),['Night market','Open studio'])
    assert.equal(await gallery.count(),0)
    await shot('page-templates')
    // The category tab also returns to the canonical poster starter inventory.
    await page.locator('.new-modes [data-mode=create]').click()
    await page.locator('.new-modes [data-mode=posters]').click()
    await gallery.getByText('Official projects',{exact:true}).waitFor()
    assert.equal(await button(group,'Official projects').getAttribute('aria-pressed'),'true')
    assert.deepEqual(await gallery.locator('.sh-tile').evaluateAll(rows=>rows.map(r=>r.dataset.starter)),originals)
    assert.ok(await button(group,'Design ideas').isVisible())

    await filters.click()
    const dialog=page.getByRole('dialog')
    await dialog.getByLabel('Industry',{exact:true}).waitFor()
    const orientation=dialog.getByLabel('Orientation',{exact:true})
    await orientation.waitFor()
    assert.equal(await orientation.inputValue(),'portrait')
    assert.ok(await orientation.isDisabled(),'The real inventory provides no alternate orientation')
    await dialog.getByLabel('Language',{exact:true}).selectOption('en')
    await shot('templatefilter')
    await dialog.getByLabel('Industry',{exact:true}).selectOption('culture')
    await button(dialog,'Show starters').click()
    await gallery.locator('[data-starter="official:showcase-coastal-forms"] .sh-open').waitFor()
    await filters.click()
    assert.equal(await dialog.getByLabel('Industry',{exact:true}).inputValue(),'culture')
    assert.equal(await dialog.getByLabel('Language',{exact:true}).inputValue(),'en')
    await button(dialog,'Cancel').click()
    await page.setViewportSize({width:390,height:844})
    await filters.click()
    await orientation.waitFor()
    assert.equal(await orientation.inputValue(),'portrait')
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await button(dialog,'Cancel').click()
    for(const tab of ['Official projects','Page templates','Design ideas']){
      const control=button(group,tab)
      assert.ok(await control.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0&&r.right<=innerWidth&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }),tab+' remains reachable on phone')
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
