// Run with a fresh local server in Ultimate preview and all modules enabled.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1440,height:960}, serviceWorkers:'block'})
page.setDefaultTimeout(14000)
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
try {
  await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort())
  const expected=[
    ['Violet Grid','carousel',5,'Violet Grid'],
    ['Coral Noir','carousel',4,'Coral Noir'],
    ['Step by step','infographic',1,undefined],
    ['Process map','diagram',1,'Process Studio'],
    ['Doodle animation','video',1,undefined],
    ['The Moon That Almost Missed Class','video',12,undefined],
    ['Draw a process','video',1,'Process Studio'],
  ]
  for(const [title,kind,pages,pack] of expected){
    await page.goto(url+'/#create')
    const cards=page.locator('.cg-card')
    await cards.first().waitFor()
    assert.deepEqual(await cards.locator('b').allTextContents(),expected.map(r=>r[0]))
    await cards.filter({hasText:title}).click()
    if(kind==='diagram') {
      await button('Add a step').click()
      await button('Add a step').click()
      assert.ok(await button('Add a step').isDisabled())
    }
    const doc=await saved(()=>button('Open a copy').click())
    assert.equal(doc.contentType,kind)
    assert.equal(doc.pages.length,pages)
    for(const pg of doc.pages) {
      assert.ok(pg.layers.length>1)
      assert.ok(pg.layers.every(l=>l.libraryPack===pack))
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
  const badge=await saved(()=>parts.filter({hasText:'Discount seal'}).click())
  assert.equal(badge.pages.length,1)
  assert.equal(badge.pages[0].layers.length,4)
  assert.ok(badge.pages[0].layers.every(l=>l.libraryPack==='Coral Noir'&&l.folderId))
  await page.goto(url+'/#packs')
  await page.setViewportSize({width:390,height:850})
  await button('Preview Coral Noir').click()
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  const photo=await saved(()=>parts.filter({hasText:'Fragrance portrait'}).click())
  assert.equal(photo.pages[0].layers.length,1)
  assert.ok(photo.pages[0].layers[0].photo.startsWith('data:image/jpeg'))
  assert.deepEqual(errors,[])
  console.log('Creative library passed. Seven templates, a grouped badge and a mobile photo copy.')
} finally {
  await browser.close()
}
