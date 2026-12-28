import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/design-ideas'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1460,height:960}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const at=s=>page.locator(s)
const click=name=>page.getByRole('button',{name,exact:true}).first().click()
const pick=(name,value)=>page.getByRole('combobox',{name,exact:true}).selectOption(value)
const snapshot=name=>page.screenshot({path:out+'/'+name+'.png'})
const wait=async (selector='.vi-options canvas[data-rendered]')=>{
  await at(selector).nth(3).waitFor()
  await page.waitForFunction(()=>[...document.querySelectorAll('.vi-ideas img')].every(img=>img.complete&&img.naturalWidth))
}
const previous=()=>at('.vi-options button').first().elementHandle()
const replaced=async (old,selector)=>{
  await page.waitForFunction(el=>!el.isConnected,old)
  await old.dispose()
  await wait(selector)
}
page.setDefaultTimeout(15000)
try{
  await page.goto(url+'/#create')
  await click('Design ideas')
  await wait()
  await at('.vi-strip canvas[data-rendered]').nth(4).waitFor()
  assert.deepEqual(await at('.vi-options b').allTextContents(),['Field notes','Violet Grid','Coral Noir','Connected steps'])
  assert.equal(await at('.vi-actions b').textContent(),'How we work')
  const search=at('.sv-gallery-bar input[type=search]')
  const initial=await previous()
  await search.fill('Carrousel vintage pour une école')
  await replaced(initial)
  assert.equal(await at('.vi-controls select').nth(0).inputValue(),'Campus life')
  assert.equal(await at('.vi-controls select').nth(2).inputValue(),'vintage')
  assert.equal(await at('.vi-actions b').textContent(),'Your first day on campus')
  await snapshot('school')
  await click('View slide 4')
  await at('.vi-options button').nth(3).click()
  assert.equal(await at('.vi-options button').nth(3).getAttribute('aria-pressed'),'true')
  await click('More ideas')
  await wait()
  await pick('Topic','Field report')
  await wait()
  for (const kind of ['poster','infographic','diagram','article','book','video','carousel']){
    await pick('Format',kind)
    await wait(kind==='book'?'.vi-jacket':kind==='article'?'.vi-sheet':undefined)
    await snapshot(kind)
    if(kind==='video'){
      await click('Play preview')
      await page.waitForFunction(()=>Number(document.querySelector('.vi-movie input')?.value)>.2)
      await click('Pause preview')
    }
    console.log('Four proposals',kind)
  }
  await pick('Language','fr')
  await wait()
  for(const width of [320,390,768,1280,1920]){
    await page.setViewportSize({width,height:870})
    const overflow=await at('.vi-controls,.vi-actions,.vi-options,.vi-ideas,.sv-library-switch,.new-modes').evaluateAll(els=>
      els.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className))
    assert.deepEqual(overflow,[],width+' '+overflow)
    if(width===390)await snapshot('phone')
  }
  await at('.vi-options button').nth(1).click()
  const carouselID=(await at('.vi-options canvas').nth(1).getAttribute('data-rendered')).split(':')[0]
  const carousel=page.waitForResponse(response=>response.request().method()==='PUT' &&
    response.url().includes('/api/projects/') && response.request().postDataJSON()?.pages?.[0].id===carouselID)
  await click('Open a copy')
  await at('.pe-board canvas[width="1080"]').first().waitFor()
  const response=await carousel
  assert.ok(response.ok(),await response.text())
  const project=response.request().postDataJSON()
  assert.equal(project.locale,'fr')
  assert.equal(project.pages.length,5)
  assert.ok(project.pages.every(p=>p.layers.some(l=>l.libraryPack==='Violet Grid')))
  assert.ok(project.pages[0].layers.some(l=>l.elementId===208))
  assert.ok(project.pages[1].layers.some(l=>l.folderName==='Onglet'))
  assert.doesNotMatch(JSON.stringify(project),/Lorem ipsum/i)
  assert.ok(await at('.artboard [data-layer]').count()>4)
  await page.goto(url+'/#posters')
  await click(/^(Design ideas|Idées de création)$/)
  await wait()
  assert.equal(await at('.vi-strip').count(),0)
  const shapes=await previous()
  await at('.vi-controls select').first().selectOption('Business briefing')
  await replaced(shapes)
  const corporate=await previous()
  await at('.vi-controls select').nth(2).selectOption('photo')
  await replaced(corporate)
  await snapshot('photo')
  const before=await previous()
  await at('.vi-controls select').nth(2).selectOption('people')
  await replaced(before)
  await snapshot('portraits')
  const id=await at('.vi-options canvas').first().getAttribute('data-rendered')
  const pageId=id.split(':')[0]
  // Wait for the portrait PUT itself, not an earlier carousel save or a draft frame.
  const saved=page.waitForResponse(response=>response.request().method()==='PUT' &&
    response.url().includes('/api/projects/') && response.request().postDataJSON()?.pages?.[0].id===pageId)
  await click(/^(Open a copy|Ouvrir une copie)$/)
  await at('.pe-board canvas[width="1080"]').first().waitFor()
  const receipt=await saved
  assert.ok(receipt.ok(),await receipt.text())
  const persisted=await page.evaluate(async url=>(await fetch(url)).json(),receipt.url())
  assert.equal(persisted.pages[0].layers.filter(l=>l.kind==='element'&&l.elementId>=151).length,10)
  await page.reload()
  await at('.pe-board canvas[width="1080"]').first().waitFor()
  assert.equal(await at('.pe-board [data-layer^="portrait-"]').count(),10)
  for(const hash of ['info','diagrams','videos','articles','books']){
    await page.goto(url+'/#'+hash)
    await click(/^(Design ideas|Idées de création)$/)
    await wait(hash==='articles'?'.vi-sheet':hash==='books'?'.vi-jacket':undefined)
    await click(/^(Visuals|Visuels)$/)
    assert.equal(await at('.vi-ideas').count(),0)
  }
  assert.deepEqual(errors,[])
  console.log('Bilingual brief, seven formats, live playback, five viewport widths and editable handoff passed.')
}catch(e){await snapshot('failure');throw e}
finally{await browser.close()}
