// A definite rejection permits a fresh explicit review, never blind retry.
// Supply the real local transport test's rows for end-to-end proof; the
// default read-only fixture keeps the UI regression independently runnable.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {seedDesign} from '../helpers/bundled-design.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:process.env.STUDIO_COLOR_SCHEME||'light',serviceWorkers:'block'})
 page.setDefaultTimeout(15000)
 const external=[],errors=[],mutations=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{const url=new URL(r.request().url());return url.origin===base?r.continue():(external.push(url.hostname),r.abort())})
 let source,rows,image
 if(process.env.STUDIO_REVIEW_CAMPAIGN_RESULT){
  rows=JSON.parse(await readFile(process.env.STUDIO_REVIEW_CAMPAIGN_RESULT,'utf8'))
  source=JSON.parse(await readFile(process.env.STUDIO_REVIEW_CAMPAIGN_PROJECT,'utf8'))
  image='data:image/png;base64,'+(await readFile(process.env.STUDIO_REVIEW_CAMPAIGN_PNG)).toString('base64')
  for(let revision=0;revision<source.revision;revision++){
   const response=await page.request.put(base+'/api/projects/'+source.id,{data:{...source,revision}})
   assert.ok(response.ok(),await response.text())
  }
 }else{
  const design=await seedDesign(page,base,'field')
  source=await(await page.request.get(base+'/api/projects/'+design.id)).json()
  image='data:image/jpeg;base64,'+(await readFile('../assets/builtin/images/studio/arch.jpg')).toString('base64')
  const common={id:'local_review',project:source.name,channel:'mastodon',account:'@studio@local.test',auto:true,
   scheduledAt:'2030-01-05T13:00:00Z',timeZone:'UTC',localTime:'2030-01-05T13:00',caption:'Local review test',alt:'Local illustration',
   approval:{projectId:source.id,pageId:source.pages[0].id,revision:source.revision,audience:'public',channel:'mastodon',account:'@studio@local.test',auto:true,
    output:'image/jpeg',fingerprint:'a'.repeat(64),approver:'Local reviewer',approvedAt:'2030-01-05T12:00:00Z'}}
  rows=[{...common,status:'published',receipt:'23',error:'',verifiedAt:'2030-01-05T13:00:00Z'},
   {...common,status:'failed',receipt:'',error:'Post failed (HTTP 422). Review the account and post requirements.'}]
 }
 assert.equal(rows[0].approval.fingerprint,rows[1].approval.fingerprint)
 const project=await(await page.request.get(base+'/api/projects/'+source.id)).json()
 assert.equal(project.revision,rows[0].approval.revision)
 let current=rows[0]
 await page.route('**/api/deliveries',r=>{
  if(r.request().method()!=='GET'){mutations.push(r.request().method());return r.abort()}
  return r.fulfill({json:[current]})
 })
 await page.route('**/api/deliveries/*/media',r=>r.fulfill({json:{image}}))
 await page.goto(base+'/#planner')
 const board=page.locator('.agenda'),inspector=board.getByRole('complementary',{name:'Selected delivery'})
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
 const select=async(title)=>{
  await btn('Queue',board).click()
  await board.locator('.ag-pick').filter({hasText:source.name}).first().click()
  await inspector.getByRole('heading',{name:title,exact:true}).waitFor()
  await inspector.locator('.ag-proof-image img').waitFor()
 }
 await select('Delivery receipt')
 await inspector.getByText('Provider receipt · 23',{exact:true}).waitFor()
 await page.screenshot({path:out+'/accepted.png',animations:'disabled'})
 await btn('Details',inspector).click()
 assert.equal(await btn('Prepare a new review').count(),0)
 assert.equal(await btn('Reschedule').count(),0)
 current=rows[1]
 await page.reload();await select('Delivery failed')
 await inspector.getByText(/Post failed \(HTTP 422\)/).waitFor()
 assert.equal(await inspector.getByText(/Provider receipt/).count(),0)
 await page.screenshot({path:out+'/rejected.png',animations:'disabled'})
 await btn('Review failure',inspector).click()
 assert.equal(await btn('Reschedule').count(),0,'No blind retry of an approved release')
 await btn('Prepare a new review').click()
 const setup=page.getByRole('dialog',{name:'Schedule a post'})
 await setup.getByText(/previous release remains failed/i).waitFor()
 assert.equal(await setup.getByLabel('Saved project').inputValue(),source.id)
 assert.ok(await setup.getByLabel('Saved project').isDisabled())
 assert.equal(await setup.getByLabel('Publish to').inputValue(),'')
 await setup.locator('img[data-rendered]').waitFor()
 await page.screenshot({path:out+'/new-review.png',animations:'disabled'})
 await setup.getByLabel('Publish to').selectOption('linkedin')
 await setup.getByLabel('Date',{exact:true}).fill('2040-07-02')
 await btn('Review post',setup).click()
 const studio=page.locator('dialog.ew-planner')
 await studio.locator('.ep-poster').waitFor()
 const approval=studio.getByLabel('Require named approval before delivery')
 assert.ok(await approval.isChecked()&&await approval.isDisabled(),'New release always needs explicit named approval')
 await page.screenshot({path:out+'/review-required.png',animations:'disabled'})
 await btn('Close planner',studio).click()
 current={...rows[1],status:'unknown',error:'Delivery not confirmed. Check the provider before posting again.'}
 await page.reload();await btn('Queue',board).click()
 await board.locator('.ag-pick').filter({hasText:source.name}).first().click()
 await page.getByRole('dialog').waitFor()
 assert.equal(await btn('Prepare a new review').count(),0,'Unknown delivery must not invite reposting')
 assert.equal(await btn('Reschedule').count(),0)
 await page.screenshot({path:out+'/unknown-blocked.png',animations:'disabled'})
 assert.deepEqual(await(await page.request.get(base+'/api/projects/'+source.id)).json(),project)
 assert.deepEqual(mutations,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[])
 await writeFile(out+'/receipt.json',JSON.stringify({fixtureSource:!!process.env.STUDIO_REVIEW_CAMPAIGN_RESULT,project:source.id,revision:project.revision,fingerprint:rows[0].approval.fingerprint,acceptedReceipt:rows[0].receipt,rejectedReceipt:rows[1].receipt,guardedNewReview:true,mutations},null,2))
 console.log('Published and confirmed-rejected local fixture evidence; no blind retry, explicit replacement review, unchanged source.')
}finally{await browser.close()}
