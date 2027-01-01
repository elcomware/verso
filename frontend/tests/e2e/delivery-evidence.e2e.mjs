// All mutations are local review, withdrawal, manual confirmation and a new
// approval request. A separate, read-only response fixture exercises receipt
// URLs and failed automatic preflight without connecting any provider.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { receiptLink } from '../../src/features/planner/receiptLink.ts'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,timezoneId:'Africa/Lome',
    permissions:['clipboard-read','clipboard-write'],serviceWorkers:'block',acceptDownloads:true})
  page.setDefaultTimeout(14000)
  const errors=[]
  const writes=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(url.origin!==root)return route.abort()
    if(request.method()!=='GET'){
      if(url.pathname.startsWith('/api/channels')){errors.push('Unexpected account write');return route.abort()}
      if(url.pathname.startsWith('/api/deliveries'))writes.push(url.pathname)
    }
    return route.continue()
  })
  const button=(name,scope=sheet)=>scope.getByRole('button',{name,exact:true})
  const click=(name,scope)=>button(name,scope).click()
  const board=page.locator('.agenda')
  const sheet=page.getByRole('dialog')
  const pick=name=>board.locator('.ag-pick').filter({has:page.getByText(name,{exact:true})}).first().click()
  const get=async path=>(await page.request.get(root+'/api/'+path)).json()
  const row=async id=>(await get('deliveries')).find(r=>r.id===id)
  const accounts=await get('channels')
  assert.ok(accounts.every(c=>!c.connected))
  const design=await seedDesign(page,root,'field')
  const current=await get('projects/'+design.id)
  const shot=async id=>{
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme})
      await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('dialog img')].map(i=>i.decode()))
        await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
      })
      assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      if (id === 'pubRetry') {
        const { bottom, edge } = await button('Done').evaluate(el => ({
          bottom: el.getBoundingClientRect().bottom,
          edge: Math.min(innerHeight, el.closest('dialog').getBoundingClientRect().bottom),
        }))
        assert.ok(bottom <= edge, 'The full Done button must fit in the initial failure drawer')
      }
      await page.screenshot({path:out+'/'+id+'-'+colorScheme+'.png',animations:'disabled'})
      console.log(colorScheme,id)
    }
  }
  const image=await readFile('../assets/builtin/images/studio/arch.jpg')
  const caption='A calmer corner of the coast. Explore our studio’s new home by the water.'
  const sample={
    id:'coastal',project:'Coastal Forms',channel:'linkedin',timeZone:'Africa/Lome',caption,auto:false,scheduledAt:'',
    alt:'An arch framing the coast',image:'data:image/jpeg;base64,'+image.toString('base64')
  }
  for(const job of [sample,
    {...sample,id:'review',project:design.name,scheduledAt:'2040-06-18T11:00:00Z',review:{
      projectId:design.id,pageId:current.pages[0].id,revision:current.revision,audience:'limited'}},
    {...sample,id:'studio',project:'Open studio',channel:'facebook',scheduledAt:'2040-06-19T12:00:00Z',
      caption:'An open invitation to our summer studio.'}]){
    const result=await page.request.post(root+'/api/deliveries',{data:job})
    assert.ok(result.ok(),await result.text())
  }
  await page.goto(root+'/#planner')
  await click('Queue',board)
  await board.locator('[data-queue-group=attention] .ag-job').first().waitFor()
  assert.equal(await board.locator('[data-queue-group=attention] .ag-job').count(),1)
  assert.equal(await board.locator('[data-queue-group=upcoming] .ag-job').count(),2)
  await pick(design.name)
  await click('Request changes')
  await sheet.locator('.ri-notes textarea').fill('Please check the date with the studio.')
  await click('Save request')
  await sheet.getByText('Please check the date with the studio.',{exact:true}).waitFor()
  await sheet.locator('aside img').first().waitFor()
  await shot('pubReview')
  assert.equal((await row('review')).status,'awaiting')
  await click('Review saved output')
  const approval=sheet.locator('.delivery-approval')
  await approval.locator('img').waitFor()
  await approval.getByLabel('Your name').fill('Local reviewer')
  assert.equal(await button('Approve delivery').isDisabled(),true)
  await approval.getByRole('checkbox').check()
  await click('Approve delivery')
  await approval.getByText(/Local approval by Local reviewer/).waitFor()
  assert.equal((await row('review')).status,'queued')
  await click('Withdraw approval and hold')
  await click('Confirm withdrawal')
  await sheet.getByText(/Local review withdrawn/).waitFor()
  assert.equal((await row('review')).status,'held')
  await shot('pubHeld')
  assert.equal(await button('Download image').count(),0)
  assert.equal(await button('Reschedule').count(),0)
  await click('Prepare a new review')
  await sheet.getByText(/previous release stays on hold/).waitFor()
  assert.equal(await sheet.getByLabel('Saved project').inputValue(),design.id)
  assert.ok(await sheet.getByLabel('Saved project').isDisabled())
  await sheet.getByLabel('Publish to').selectOption('linkedin')
  await sheet.getByLabel('Date',{exact:true}).fill('2040-07-02')
  await click('Review post')
  const studio=page.locator('dialog.ew-planner')
  const confirm=studio.getByLabel('Require named approval before delivery')
  assert.ok(await confirm.isChecked()&&await confirm.isDisabled())
  await studio.locator('.ep-poster').waitFor()
  await click('Prepare for review',studio)
  await studio.getByText('Needs approval').first().waitFor()
  await click('Close planner',studio)
  const jobs=await get('deliveries')
  assert.equal(jobs.length,4)
  assert.equal(jobs.find(r=>r.id==='review').status,'held')
  const newer=jobs.find(r=>r.status==='awaiting')
  assert.equal(newer.approval.projectId,design.id)
  assert.equal(newer.auto,false)
  await pick(sample.project)
  await sheet.locator('.ag-proof-image img').waitFor()
  await shot('pubManual')
  await click('Copy caption')
  await sheet.getByText('Copied',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),caption)
  const [download]=await Promise.all([page.waitForEvent('download'),click('Download image')])
  assert.deepEqual(await readFile(await download.path()),image)
  await click('Mark as posted')
  await click('Cancel')
  assert.equal((await row(sample.id)).status,'manual')
  await click('Mark as posted')
  await click('I posted this')
  await board.getByText('Manual publication recorded.').waitFor()
  await pick(sample.project)
  await sheet.getByText(/network has not verified/).waitFor()
  await sheet.locator('.ag-proof-image img').waitFor()
  const actual=await row(sample.id)
  assert.ok(actual.confirmedAt&&!actual.verifiedAt&&!actual.receipt)
  assert.equal(await button('Copy link').count(),0)
  await shot('pubProof')
  await click('Done')
  assert.deepEqual(writes,['/api/deliveries/review/comments','/api/deliveries/review/approve',
    '/api/deliveries/review/withdraw','/api/deliveries','/api/deliveries/coastal/confirm'])
  assert.deepEqual(await get('projects/'+design.id),current)
  assert.deepEqual(await get('channels'),accounts)
  const queue=await get('deliveries')
  const receipt='urn:li:share:242'
  await page.route('**/api/deliveries',r=>r.request().method()==='GET'?r.fulfill({json:queue.map(job=>
    job.id==='studio'?{...job,status:'failed',auto:true,manualFallback:true,account:'Page 420',
      error:'Facebook Page verification failed (HTTP 401). Review the account and post requirements.'}:
    job.id===sample.id?{...job,status:'published',auto:true,receipt,verifiedAt:actual.confirmedAt,confirmedAt:null}:job
  )}):r.abort())
  await page.reload()
  await click('Queue',board)
  await pick('Open studio')
  await sheet.locator('.ag-proof-image img').waitFor()
  await sheet.getByText(/Facebook Page verification failed/).waitFor()
  await shot('pubRetry')
  assert.equal(await button('Reschedule').count(),0)
  assert.ok(await button('Prepare manual handoff').isEnabled())
  await click('Review connection')
  const accountsPanel=page.locator('.social-accounts')
  await accountsPanel.locator('.sc-network[aria-pressed=true]').waitFor()
  assert.equal(await button('Facebook',accountsPanel).getAttribute('aria-pressed'),'true')
  await click('Close accounts',accountsPanel)
  await click('Done')
  await pick(sample.project)
  const link='https://www.linkedin.com/feed/update/urn:li:share:242/'
  await sheet.getByText(/Verified by provider/).waitFor()
  await sheet.locator('.ag-proof-image img').waitFor()
  await shot('pubProof-provider')
  assert.equal(await sheet.getByRole('link',{name:'Open post'}).getAttribute('href'),link)
  await click('Copy link')
  await sheet.getByText('Copied',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),link)
  for(const input of ['https://example.test','urn:li:share:123/../bad','urn:li:share:123?a=1'])assert.equal(receiptLink('published','linkedin',input),'')
  assert.equal(receiptLink('confirmed','linkedin',receipt),'')
  assert.equal(receiptLink('published','facebook','420_315'),'https://www.facebook.com/420/posts/315')
  assert.equal(receiptLink('published','mastodon','315'),'')
  assert.deepEqual(await get('deliveries'),queue)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
