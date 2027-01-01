// The real local transaction saves all seven formats once. A lost first
// response must replay identical bytes, not create a second set.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {categoryIcons} from '../helpers/category-icons.mjs'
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
      if(payloads.length===1||payloads.length===3){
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
  const kinds=['post','carousel','infographic','diagram','video','article','book']
  const formatColours=await categoryIcons(modal.locator('.cw-formats'),kinds)
  assert.equal(new Set(Object.values(formatColours)).size,7,'Seven distinct content type colours')
  await click('Find a headline')
  await field('Headline').fill('A school admissions checklist for parents')
  await click('Create drafts')
  await click('Review',modal.locator('.cw-bottom'))
  await section.getByRole('button',{name:'Prepare selected drafts',exact:true}).waitFor()
  assert.equal(await modal.locator('.cw-preview,.cw-adjust,.cw-strip').count(),0,'Set review is its own main stage, not another panel under the single draft')
  await modal.getByRole('button',{name:'Single draft',exact:true}).click()
  await modal.locator('.cw-preview canvas[data-rendered]').waitFor()
  await modal.locator('.cw-bottom').getByRole('button',{name:'Open in Design',exact:true}).waitFor()
  await modal.getByRole('button',{name:'Draft set',exact:true}).click()
  assert.equal(await modal.locator('.cw-preview,.cw-adjust,.cw-strip').count(),0)
  await click('Prepare selected drafts',section)
  await section.getByText('Ready for review: 7 / 7',{exact:true}).waitFor()
  assert.equal(await modal.locator('.cw-preview,.cw-adjust,.cw-strip').count(),0)
  assert.equal(await modal.locator('.cw-bottom').getByRole('button',{name:'Open in Design',exact:true}).count(),0)
  await section.getByText('Source revision 1',{exact:true}).waitFor()
  assert.deepEqual(await categoryIcons(section.locator('.cw-draft-set-list'),kinds),formatColours,'Review and format-selection icons share exact colours')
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
  await modal.locator('.cw-content').evaluate(el=>{el.scrollTop=0})
  assert.ok(await modal.locator('.cw-source-summary').isVisible())
  await page.screenshot({path:out+'/draft-set-review-'+theme+'.png',animations:'disabled'})
  // Review edits invalidate the materialized candidate before any native save.
  await modal.locator('.cw-progress').getByRole('button',{name:'Drafts',exact:true}).click()
  await modal.locator('.cw-draft-caption summary').click()
  await field('Accompanying text').fill('A reviewed campaign caption.')
  await click('Review',modal.locator('.cw-bottom'))
  await section.getByRole('button',{name:'Prepare selected drafts',exact:true}).waitFor()
  await click('Prepare selected drafts',section)
  await section.getByText('Ready for review: 7 / 7',{exact:true}).waitFor()
  await click('Save selected drafts',section)
  await section.getByRole('alert').waitFor()
  assert.match(await section.getByRole('alert').innerText(),/Saving could not be confirmed/)
  await click('Retry same draft set',section)
  await section.getByText('Saved drafts: 7',{exact:true}).waitFor()
  assert.equal(await modal.locator('.cw-preview,.cw-adjust,.cw-strip').count(),0)
  assert.equal(payloads.length,2);assert.equal(payloads[0],payloads[1])
  await section.getByText('Saved source revision 2',{exact:true}).waitFor()
  assert.equal(await modal.locator('.cw-bottom').getByRole('button',{name:'Open in Design',exact:true}).count(),0)
  async function fullDesktopReview(){
    // Capture the actual whole stage, not a section scrolled into the middle.
    await modal.locator('.cw-content').evaluate(el=>{el.scrollTop=0})
    const fit=await modal.locator('.cw-content').evaluate(el=>{
      const v=el.getBoundingClientRect()
      const selectors=['.cw-review-head','.cw-source-summary','.cw-draft-set-status','.cw-draft-set-list','.cw-draft-set-preview','.cw-draft-set-tools']
      const visible=selectors.every(selector=>{
        const node=el.querySelector(selector)
        if(!node)return false
        const r=node.getBoundingClientRect()
        return r.top>=v.top-1&&r.bottom<=v.bottom+1
      })
      return {visible,scroll:el.scrollTop,overflow:el.scrollHeight-el.clientHeight}
    })
    assert.ok(fit.visible&&fit.scroll===0&&fit.overflow<=1,'Entire briefing, 7 rows, genuine artwork and collapsed saved tools must fit at 1480×960: '+JSON.stringify(fit))
    await modal.getByRole('heading',{name:'Campaign review',exact:true}).waitFor()
    await modal.locator('.cw-source-summary').getByText('A school admissions checklist for parents',{exact:true}).waitFor()
  }
  await fullDesktopReview()
  const rows=section.locator('.cw-draft-set-row')
  assert.equal(await rows.count(),7)
  assert.ok(await rows.evaluateAll(items=>{
    const viewport=items[0].closest('.cw-content').getBoundingClientRect()
    return items.every(el=>{
      const r=el.getBoundingClientRect()
      return r.height<=60&&r.top>=viewport.top-1&&r.bottom<=viewport.bottom+1
    })
  }),'All seven saved draft rows are compact and visible together at desktop')
  assert.ok(await section.getByRole('button',{name:'Open saved Book',exact:true}).isVisible())
  assert.match(await section.locator('[data-slot="post"]').innerText(),/1 page\b/)

  const request=JSON.parse(payloads[0])
  for(const slot of request.outputs)assert.ok(!(await section.innerText()).includes(slot.id),'Native IDs stay out of the consumer list')
  const technical=section.locator('.cw-draft-receipt')
  await technical.locator('summary').click()
  assert.ok((await technical.innerText()).includes(request.id),'Actual receipt ID is available on demand')
  await technical.locator('summary').click()
  await page.setViewportSize({width:360,height:806})
  await section.scrollIntoViewIfNeeded()
  assert.ok(await section.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  const openBook=section.getByRole('button',{name:'Open saved Book',exact:true})
  await openBook.scrollIntoViewIfNeeded()
  assert.ok((await openBook.boundingBox()).height>=44)
  await page.setViewportSize({width:1480,height:960})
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
  await fullDesktopReview()
  await page.screenshot({path:out+'/draft-set-saved-'+theme+'.png',animations:'disabled'})
  // Reload the same brief: source ID and prepared request survive. Manifest
  // recovery is read-only; no POST while loading the saved revision.
  await click('Close wizard')
  await page.reload()
  await click('Content wizard',page)
  await section.getByText('Saved drafts: 7',{exact:true}).waitFor()
  assert.equal(payloads.length,2)
  await section.getByText('Saved source revision 2',{exact:true}).waitFor()
  // Explicitly revise the source and prepare a distinct reviewed revision.
  // Commit it, lose the response, and reload without a retry click.
  await modal.locator('.cw-progress').getByRole('button',{name:'Drafts',exact:true}).click()
  await modal.locator('.cw-draft-caption summary').click()
  await field('Accompanying text').fill('A newer reviewed campaign caption.')
  await click('Review',modal.locator('.cw-bottom'))
  await click('Prepare selected drafts',section)
  await section.getByText('Source revision 3',{exact:true}).waitFor()
  await section.getByText('Ready for review: 7 / 7',{exact:true}).waitFor()
  await click('Save selected drafts',section)
  await section.getByRole('alert').waitFor()
  assert.equal(payloads.length,3)
  const newer=JSON.parse(payloads[2])
  assert.equal(newer.source.id,request.source.id)
  assert.equal(newer.source.revision,3)
  assert.notEqual(newer.id,request.id)
  await click('Close wizard')
  await page.reload()
  await click('Content wizard',page)
  await section.getByText('Saved source revision 3',{exact:true}).waitFor()
  assert.equal(payloads.length,3,'A lost receipt is rediscovered without automatically generating or posting')
  const oldResponse=await page.request.get(base+'/api/draft-sets/source/'+request.source.id+'/revision/2')
  assert.equal(oldResponse.status(),200)
  const old=await oldResponse.json()
  assert.equal(old.receipt.id,request.id)
  assert.deepEqual(old.receipt.outputs,receipt.outputs,'The previous committed set remains its own independent native outputs')
  const revisionDetails=section.locator('.cw-draft-revisions')
  await revisionDetails.locator('summary').click()
  const revisionInput=section.getByLabel('Review saved revision',{exact:true})
  await page.waitForFunction(()=>document.querySelector('.cw-draft-revisions input')?.value==='2')
  assert.equal(await revisionInput.inputValue(),'2','A genuinely known previous committed revision is proposed, not an empty default')
  await revisionInput.fill('2')
  await click('Review existing set',section)
  const history=section.getByRole('region',{name:'Existing saved draft set'})
  await history.getByRole('heading',{name:'Saved source revision 2',exact:true}).waitFor()
  await click('Open existing Book',history)
  await page.locator('.cw-shell').waitFor({state:'hidden'})
  // The existing writing board opens the saved native row, never a new copy.
  const headline=page.getByLabel('Headline',{exact:true})
  await headline.waitFor()
  assert.equal(await headline.inputValue(),'A school admissions checklist for parents')
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
