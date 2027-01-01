// The real local transaction saves all seven formats once. A lost first
// response must replay identical bytes, not create a second set.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/draft-set'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
  const errors=[],payloads=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async r=>{
    const req=r.request()
    if(new URL(req.url()).origin!==base)return r.abort()
    if(req.url()===base+'/api/draft-sets/mixed'&&req.method()==='POST'){
      payloads.push(req.postData())
      if(payloads.length===1){
        const response=await r.fetch()
        assert.equal(response.status(),201,'Real native transaction committed before first response is lost')
        await r.abort();return
      }
    }
    await r.continue()
  })
  const modal=page.locator('.cw-shell')
  const click=(name,scope=modal)=>scope.getByRole('button',{name,exact:true}).click()
  const field=name=>modal.locator('.cw-content').getByLabel(name,{exact:true})
  const section=modal.getByRole('region',{name:'Selected draft set'})
  await page.goto(base+'/#create')
  await click('Content wizard',page)
  await field('Topic or idea').fill('School admissions')
  await click('Choose formats')
  for(const name of ['Post','Carousel','Infographic','Diagram','Video','Article','Book'])await field(name).check()
  await click('Find a headline')
  await field('Headline').fill('A school admissions checklist for parents')
  await click('Create drafts')
  await click('Review',modal.locator('.cw-bottom'))
  await modal.locator('.cw-preview canvas[data-rendered]').waitFor()
  await click('Prepare selected drafts',section)
  await section.getByText('Ready for review: 7 / 7',{exact:true}).waitFor()
  await section.locator('[data-slot="carousel"] button').first().click()
  await section.locator('.cw-draft-set-preview canvas[data-rendered]').waitFor()
  await click('Next draft page',section)
  await section.locator('.cw-draft-set-preview').getByText('2 / 5',{exact:true}).waitFor()
  await section.locator('[data-slot="book"] button').first().click()
  await section.locator('.cw-draft-set-preview article h3').waitFor()
  await page.setViewportSize({width:360,height:806})
  await section.scrollIntoViewIfNeeded()
  assert.ok(await section.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await page.screenshot({path:out+'/draft-set-mobile-'+theme+'.png',animations:'disabled'})
  await page.setViewportSize({width:1480,height:960})
  await section.scrollIntoViewIfNeeded()
  await page.screenshot({path:out+'/draft-set-review-'+theme+'.png',animations:'disabled'})
  // Review edits invalidate the materialized candidate before any native save.
  await field('Accompanying text').fill('A reviewed campaign caption.')
  await section.getByRole('button',{name:'Prepare selected drafts',exact:true}).waitFor()
  await click('Prepare selected drafts',section)
  await section.getByText('Ready for review: 7 / 7',{exact:true}).waitFor()
  await click('Save selected drafts',section)
  await section.getByRole('alert').waitFor()
  assert.match(await section.getByRole('alert').innerText(),/Saving could not be confirmed/)
  await click('Retry same draft set',section)
  await section.getByText('Saved drafts: 7',{exact:true}).waitFor()
  assert.equal(payloads.length,2);assert.equal(payloads[0],payloads[1])
  const request=JSON.parse(payloads[0])
  const receiptResponse=await page.request.get(base+'/api/draft-sets/'+request.id)
  assert.equal(receiptResponse.status(),200)
  const receipt=await receiptResponse.json()
  assert.equal(receipt.outputs.length,7)
  for(const slot of receipt.outputs){
    const response=await page.request.get(base+(slot.kind==='article'||slot.kind==='book'?'/api/articles/':'/api/projects/')+slot.id)
    assert.equal(response.status(),200)
    const actual=await response.json()
    assert.equal(actual.id,slot.id)
    assert.equal(actual.revision,1)
    assert.equal(actual.locale,'en')
    if(slot.kind==='article'||slot.kind==='book'){assert.equal(actual.status,'draft');assert.equal(actual.site,'');assert.equal(actual.scheduledAt,'');assert.ok(actual.blocks.length)}
    else {assert.ok(actual.pages.length);assert.equal(actual.contentType,slot.kind==='post'?'poster':slot.kind)}
  }
  await section.scrollIntoViewIfNeeded()
  await page.screenshot({path:out+'/draft-set-saved-'+theme+'.png',animations:'disabled'})
  await click('Open saved Book',section)
  await page.locator('.cw-shell').waitFor({state:'hidden'})
  // The existing writing board opens the saved native row, never a new copy.
  const headline=page.getByLabel('Headline',{exact:true})
  await headline.waitFor()
  assert.equal(await headline.inputValue(),'A school admissions checklist for parents')
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
