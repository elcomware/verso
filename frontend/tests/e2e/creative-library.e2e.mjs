// Run with a fresh local server in Ultimate preview and all modules enabled.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1440,height:960}, serviceWorkers:'block'})
page.setDefaultTimeout(60000)
const errors=[]
page.on('pageerror',error=>errors.push(error.message))
const button = name => page.getByRole('button',{name,exact:true}).first()
const unique = new Set()
async function saved(action) {
  const [res] = await Promise.all([
    page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().startsWith(url+'/api/projects/')),
    action(),
  ])
  assert.ok(res.ok(),res.statusText())
  const {id}=await res.json()
  assert.ok(!unique.has(id),'Each copy has its own project ID')
  unique.add(id)
  return page.evaluate(async id=>{
    const response=await fetch('/api/projects/'+id)
    if(!response.ok)throw Error('Cannot read saved project')
    return response.json()
  },id)
}
async function applyIndigo(doc){
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await page.getByTitle('Templates',{exact:true}).click()
  await page.getByRole('button',{name:/Indigo Wave · Page 1 ·/}).click()
  await page.locator('.page-layouts').waitFor({state:'hidden'})
  await saveLocal(page,false)
  const response=await page.request.get(url+'/api/projects/'+doc.id)
  assert.ok(response.ok())
  const copy=await response.json()
  assert.equal(copy.pages[0].id,doc.pages[0].id,'Replacing the layout must preserve page links')
  assert.equal(copy.pages[0].edition,'indigo-wave')
  assert.deepEqual(copy.pages.slice(1),doc.pages.slice(1))
  const layers=copy.pages[0].layers
  assert.ok(layers.every(l=>l.libraryPack==='Violet Grid'))
  assert.ok(layers.some(l=>l.folderId))
  return layers.flatMap(l=>[l.id,l.folderId,...(l.ancestors??[]).map(f=>f.id)]).filter(Boolean)
}
try {
  await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort())
  const expected=[
    ['Violet Grid','carousel',5,'Violet Grid'],
    ['Coral Noir','carousel',4,'Coral Noir'],
    ['Indigo Wave','carousel',5,'Violet Grid'],
    ['Signal Stripe','carousel',5,undefined],
    ['Lilac Arc','carousel',5,undefined],
    ['Garden Grid','carousel',5,undefined],
    ['Citrus Studio','carousel',3,'Violet Grid'],
    ['Night Current','carousel',5,undefined],
    ['Fieldwork Atlas','carousel',5,undefined],
    ['Dusk Sessions','carousel',5,undefined],
    ['Night market','poster',1,undefined],
    ['Open studio','poster',1,undefined],
    ['Step by step','infographic',1,undefined],
    ['Process map','diagram',1,'Process Studio'],
    ['Doodle animation','video',1,undefined],
    ['Character Studio','video',9,undefined],
    ['One Wheel, Six Questions','video',27,undefined],
    ['From the First Line','video',78,undefined],
    ['The Last Beam','video',28,undefined],
    ['The Moon That Almost Missed Class','video',12,undefined],
    ['Draw a process','video',1,'Process Studio'],
  ]
  for(const [title,kind,pages,pack] of expected){
    await page.goto(url+'/#create')
    const cards=page.locator('.cg-card')
    await cards.first().waitFor()
    assert.deepEqual(await cards.locator('b').allTextContents(),expected.map(r=>r[0]))
    await cards.filter({hasText:title}).click()
    if(title==='Indigo Wave'){
      await page.setViewportSize({width:390,height:850})
      const slides=page.locator('.cg-slides button')
      assert.equal(await slides.count(),5)
      await slides.last().click()
      assert.equal(await slides.last().getAttribute('aria-pressed'),'true')
      await page.waitForFunction(()=>document.querySelector('.cg-focus img')?.naturalWidth>0)
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
      await page.setViewportSize({width:1440,height:960})
    }
    if(kind==='diagram') {
      await button('Add a step').click()
      await button('Add a step').click()
      assert.ok(await button('Add a step').isDisabled())
    }
    const doc=await saved(()=>button('Open a copy').click())
    assert.equal(doc.contentType,kind)
    assert.equal(doc.pages.length,pages)
    if(kind==='carousel')assert.equal(doc.format,['Garden Grid','Fieldwork Atlas'].includes(title)?'portrait':'square')
    if(title==='One Wheel, Six Questions'){
      assert.ok(doc.pages.some(p=>p.timing.wheel))
      assert.ok(doc.pages.some(p=>p.timing.stage))
    }
    for(const pg of doc.pages) {
      if(title==='Character Studio'){
        assert.equal(pg.timing.stage.speaker,'none')
        assert.equal(pg.timing.stage.castStyle,'body')
        continue
      }
      if(title==='One Wheel, Six Questions'){
        assert.ok(pg.timing.wheel||pg.timing.stage||pg.layers?.length)
        assert.ok(!pg.timing.source)
        continue
      }
      if(title==='From the First Line'&&pg.timing.source){assert.ok(pg.picture.startsWith('data:image/jpeg;base64,'));continue}
      if(title==='The Last Beam'){
        assert.ok(pg.timing.stage)
        assert.ok(pg.picture.startsWith('data:image/jpeg;base64,'))
        continue
      }
      assert.ok(pg.layers.length>1)
      assert.ok(pg.layers.every(l=>l.libraryPack===pack))
    }
    if(title==='Violet Grid'){
      const first=new Set(await applyIndigo(doc))
      const again=await applyIndigo(doc)
      assert.ok(again.every(id=>!first.has(id)),'Reinserting a page renews its layer and group IDs')
    }
    if(title==='Indigo Wave'){
      assert.equal(doc.name,title)
      assert.ok(doc.pages.every(p=>p.edition==='indigo-wave'))
      assert.notEqual(doc.pages[0].en.title,doc.pages[0].fr.title)
    }
    if(kind==='video'&&pack)assert.equal(doc.pages[0].timing.effect,'Line reveal')
    if(kind==='diagram')assert.equal(new Set(doc.pages[0].layers.map(l=>l.folderId).filter(Boolean)).size,5)
  }
  await page.goto(url+'/#packs')
  await button('Preview Coral Noir').waitFor()
  assert.equal(await page.locator('.pk-grid .g-pack').count(),18)
  await button('Preview Coral Noir').click()
  const parts=page.locator('.pk-pieces .creative-tile')
  assert.equal(await parts.count(),7)
  await parts.filter({hasText:'Discount seal'}).click()
  const detail=page.locator('.pk-item-detail')
  assert.equal(await detail.locator('h3').textContent(),'Coral Noir')
  assert.equal(await detail.locator(':scope > strong').textContent(),'Discount seal')
  const badge=await saved(()=>detail.getByRole('button',{name:'Open a copy'}).click())
  assert.equal(badge.pages.length,1)
  assert.equal(badge.pages[0].layers.length,4)
  assert.ok(badge.pages[0].layers.every(l=>l.libraryPack==='Coral Noir'&&l.folderId))
  await page.goto(url+'/#packs')
  await page.setViewportSize({width:390,height:850})
  await button('Preview Coral Noir').click()
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await parts.filter({hasText:'Fragrance portrait'}).click()
  assert.equal(await detail.locator(':scope > strong').textContent(),'Fragrance portrait')
  await page.locator('.pk-artwork img').waitFor()
  const photo=await saved(()=>detail.getByRole('button',{name:'Open a copy'}).click())
  assert.equal(photo.pages[0].layers.length,1)
  assert.ok(photo.pages[0].layers[0].photo.startsWith('data:image/jpeg'))
  await page.route('**/api/billing**',route=>route.fulfill({json:{
    tier:'free',configured:true,sandbox:true,activated:false,
    matrix:Object.fromEntries(['free','mini','max','ultimate'].map(tier=>[tier,{packs:1,'pack.Violet Grid':Number(tier!=='free')}])),
  }}))
  await page.goto(url+'/#create')
  await page.reload()
  await page.locator('.cg-card').filter({hasText:'Indigo Wave'}).click()
  const gate=page.locator('dialog.sv-plan-lock[open]')
  assert.equal(await gate.count(),0)
  assert.equal(await page.locator('.cg-card[data-plan-locked]').count(),0)
  await page.waitForFunction(()=>document.querySelector('.cg-focus img')?.naturalWidth>0)
  await page.locator('.cg-slides button').last().click()
  const plan=page.locator('.cg-selected .sv-preview-plan[data-locked=true]')
  assert.equal(await plan.textContent(),'From Mini')
  await page.locator('.cg-selected').getByRole('button',{name:'Open a copy'}).click()
  await gate.getByRole('button',{name:'View plans'}).waitFor()
  assert.match(await gate.innerText(),/Mini, Max, Ultimate/)
  assert.deepEqual(errors,[])
  console.log('Creative library passed. Twenty-one templates, fresh page insertions, plan lock, a grouped badge and mobile previews.')
} finally {
  await browser.close()
}
