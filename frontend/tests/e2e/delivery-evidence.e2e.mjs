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
  const picker=name=>board.locator('.ag-pick').filter({has:page.getByText(name,{exact:true})}).first()
  const pick=name=>picker(name).click()
  const inspector=board.getByRole('complementary',{name:'Selected delivery'})
  const showEvidence=async(name,title)=>{
    await pick(name)
    await inspector.getByRole('heading',{name:title,exact:true}).waitFor()
    assert.equal(await sheet.count(),0,'Wide Queue evidence is not a top-layer dialog')
    assert.equal(await picker(name).getAttribute('aria-pressed'),'true')
    assert.equal(await board.getByRole('button',{name:'Queue',exact:true}).isEnabled(),true)
    const layout=await inspector.evaluate(el=>{
      const list=el.parentElement.querySelector('.ag-main')
      return {left:el.getBoundingClientRect().left,right:list.getBoundingClientRect().right,width:el.clientWidth,scroll:el.scrollWidth}
    })
    assert.ok(layout.left>=layout.right-1&&layout.scroll<=layout.width+1,'Inspector fits alongside the real queue')
  }
  const get=async path=>(await page.request.get(root+'/api/'+path)).json()
  const row=async id=>(await get('deliveries')).find(r=>r.id===id)
  const accounts=await get('channels')
  assert.ok(accounts.every(c=>!c.connected))
  const design=await seedDesign(page,root,'field')
  const current=await get('projects/'+design.id)
  const shot=async (id,scope=sheet)=>{
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme})
      await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('dialog img,.ag-inspector img')].map(i=>i.decode()))
        await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
      })
      assert.ok(await scope.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      if(scope===inspector){
        const geometry=await inspector.evaluate(el=>{
          const box=el.getBoundingClientRect(),action=el.querySelector('.ag-inspector-manage').getBoundingClientRect()
          const frame=el.querySelector('.ag-proof-image .ag-picture'),img=frame?.querySelector('img')
          const fr=frame?.getBoundingClientRect(),ir=img?.getBoundingClientRect()
          return {action:action.top>=box.top&&action.bottom<=Math.min(box.bottom,innerHeight)&&action.height>=40,
            fullProof:!img||(getComputedStyle(img).objectFit==='contain'&&img.naturalWidth>0&&
              ir.left>=fr.left-1&&ir.right<=fr.right+1&&ir.top>=fr.top-1&&ir.bottom<=fr.bottom+1)}
        })
        assert.ok(geometry.action,'Guarded action is fully visible in the inspector')
        assert.ok(geometry.fullProof,'Full saved proof image fits its frame, without cropping')
      }
      if (id === 'pubRetry'&&scope===sheet) {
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
  await sheet.locator('.ag-review-preview img').waitFor()
  await sheet.getByRole('complementary',{name:'Saved release'}).getByText('Release',{exact:true}).waitFor()
  assert.equal(await sheet.locator('.ag-review-source').getByText('Needs approval',{exact:true}).count(),1)
  await sheet.locator('.ag-review-source').getByText('Manual handoff',{exact:true}).waitFor()
  await sheet.locator('.ag-review-source').getByText('No saved profile',{exact:true}).waitFor()
  assert.ok(await sheet.locator('.ag-review-details > .ag-summary').isHidden(),'Wide approval shows the saved destination once')
  assert.ok(await sheet.locator('.ag-review-details > .ag-when').isHidden(),'Wide approval shows the saved time once')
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
  await click('Done')
  await showEvidence(design.name,'Post on hold')
  await inspector.getByText(/Local review withdrawn/).waitFor()
  assert.equal(await inspector.locator('img').count(),0,'Held delivery never fetches the media preview')
  await inspector.getByText('Saved output unavailable',{exact:true}).waitFor()
  await shot('pubHeld',inspector)
  await click('Review held delivery',inspector)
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
  await showEvidence(sample.project,'Manual post')
  await inspector.locator('.ag-destination-summary').getByText('LinkedIn · No saved profile',{exact:true}).waitFor()
  await inspector.locator('.ag-destination-summary').getByText('Manual handoff',{exact:true}).waitFor()
  await inspector.locator('.ag-proof-image img').waitFor()
  await shot('pubManual',inspector)
  // A shallow but wide workstation must keep the guarded path reachable
  // while the same exact evidence (including caption/copy) can scroll.
  await page.setViewportSize({width:1480,height:550})
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
    const body=inspector.locator('.ag-inspector-body')
    const action=button('Manage manual post',inspector)
    const before=await action.boundingBox()
    await body.focus()
    await body.evaluate(el=>el.scrollTop=el.scrollHeight)
    const after=await action.boundingBox()
    assert.ok(await body.evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollTop>0),'Complete evidence scrolls independently')
    assert.equal(after.y,before.y,'Guarded action does not scroll with the evidence')
    assert.ok(after.height>=40&&after.y+after.height<=550)
    await body.evaluate(el=>el.scrollTop=0)
  }
  await page.setViewportSize({width:1480,height:960})
  await click('Manage manual post',inspector)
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
  await showEvidence(sample.project,'Manual confirmation')
  await inspector.getByText(/network has not verified/).waitFor()
  await inspector.locator('.ag-proof-image img').waitFor()
  const actual=await row(sample.id)
  assert.ok(actual.confirmedAt&&!actual.verifiedAt&&!actual.receipt)
  assert.equal(await button('Copy link',inspector).count(),0)
  await shot('pubProof-no-link',inspector)
  await click('Close',inspector)
  assert.equal(await inspector.count(),0)
  assert.ok(await picker(sample.project).evaluate(el=>document.activeElement===el))
  // Compact desktop/phone keep the original dialog and native focus behavior.
  for(const width of [1024,390]){
    await page.setViewportSize({width,height:844})
    await pick(sample.project)
    await sheet.locator('.ag-release').waitFor()
    // At 1024 CSS px a persistent workspace rail may put the remaining queue
    // below the existing 865px compact-preview breakpoint, just like phone.
    if(await sheet.locator('.ag-release').getAttribute('data-view')==='preview'){
      await click('Manage post')
    }
    await sheet.getByText(/network has not verified/).waitFor()
    await click('Done')
  }
  await page.setViewportSize({width:1480,height:960})
  // A second, truthful manual confirmation: a locally supplied Instagram
  // URL, never a provider receipt or outbound post. The fixture is not opened.
  const supplied='https://www.instagram.com/p/VersoReview03_test/'
  const instagram={...sample,id:'coastal-instagram',project:'Coastal Forms Instagram',channel:'instagram'}
  const prepared=await page.request.post(root+'/api/deliveries',{data:instagram})
  assert.ok(prepared.ok(),await prepared.text())
  await page.reload()
  await click('Queue',board)
  await showEvidence(instagram.project,'Manual post')
  await click('Manage manual post',inspector)
  await click('Mark as posted')
  const linkField=sheet.getByLabel('Post link (optional)',{exact:true})
  await linkField.fill('https://www.instagram.com.evil.test/p/Test/')
  assert.ok(await button('I posted this').isDisabled())
  await click('Cancel')
  assert.equal((await row(instagram.id)).status,'manual')
  await click('Mark as posted')
  await linkField.fill(supplied)
  await click('I posted this')
  await showEvidence(instagram.project,'Manual confirmation')
  await inspector.getByText(/Post link supplied by you. Not verified by the network./).waitFor()
  const linked=await row(instagram.id)
  assert.ok(linked.confirmedAt&&!linked.verifiedAt&&!linked.receipt&&!linked.auto)
  assert.equal(linked.manualPostLink,supplied)
  await inspector.locator('.ag-proof-image img').waitFor()
  assert.equal(await inspector.getByRole('link',{name:'Open supplied post link'}).getAttribute('href'),supplied)
  await click('Copy link',inspector)
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),supplied)
  await page.reload()
  await click('Queue',board)
  await showEvidence(instagram.project,'Manual confirmation')
  await inspector.getByRole('link',{name:'Open supplied post link'}).waitFor()
  await inspector.locator('.ag-proof-image img').waitFor()
  await shot('pubProof',inspector)
  assert.deepEqual(writes,['/api/deliveries/review/comments','/api/deliveries/review/approve',
    '/api/deliveries/review/withdraw','/api/deliveries','/api/deliveries/coastal/confirm','/api/deliveries/coastal-instagram/confirm'])
  assert.deepEqual(await get('projects/'+design.id),current)
  assert.deepEqual(await get('channels'),accounts)
  const queue=await get('deliveries')
  const receipt='urn:li:share:242'
  await page.route('**/api/deliveries',r=>r.request().method()==='GET'?r.fulfill({json:queue.map(job=>
    job.id==='studio'?{...job,status:'failed',auto:true,manualFallback:true,account:'Page 420',
      error:'Facebook Page verification failed (HTTP 401). Review the account and post requirements.'}:
    job.id===sample.id?{...job,status:'published',auto:true,account:'urn:li:organization:242',receipt,verifiedAt:actual.confirmedAt,confirmedAt:null}:
    job.id===instagram.id?{...job,target:{id:'coastal-profile',channel:'instagram',name:'Coastal forms',handle:'@coastalforms',kind:'profile'}}:job
  )}):r.abort())
  await page.reload()
  await click('Queue',board)
  await showEvidence(instagram.project,'Manual confirmation')
  await inspector.locator('.ag-destination-summary').getByText('Instagram · Coastal forms · @coastalforms',{exact:true}).waitFor()
  await inspector.locator('.ag-destination-summary').getByText('Local profile label · Manual handoff',{exact:true}).waitFor()
  assert.equal(await inspector.getByText('Saved provider account',{exact:true}).count(),0)
  await showEvidence('Open studio','Delivery failed')
  await inspector.locator('.ag-destination-summary').getByText('Facebook · Page 420',{exact:true}).waitFor()
  await inspector.locator('.ag-destination-summary').getByText('Saved provider account',{exact:true}).waitFor()
  await inspector.locator('.ag-proof-image img').waitFor()
  await inspector.getByText(/Facebook Page verification failed/).waitFor()
  await shot('pubRetry',inspector)
  await click('Review failure',inspector)
  assert.equal(await button('Reschedule').count(),0)
  assert.ok(await button('Prepare manual handoff').isEnabled())
  await click('Review connection')
  const accountsPanel=page.locator('.social-accounts')
  await accountsPanel.locator('.sc-network[aria-pressed=true]').waitFor()
  assert.equal(await button('Facebook',accountsPanel).getAttribute('aria-pressed'),'true')
  await click('Close accounts',accountsPanel)
  await click('Done')
  await showEvidence(sample.project,'Delivery receipt')
  const link='https://www.linkedin.com/feed/update/urn:li:share:242/'
  await inspector.getByText(/Verified by provider/).waitFor()
  await inspector.getByText('Provider receipt · '+receipt,{exact:true}).waitFor()
  await inspector.locator('.ag-destination-summary').getByText('LinkedIn · urn:li:organization:242',{exact:true}).waitFor()
  await inspector.locator('.ag-destination-summary').getByText('Saved provider account',{exact:true}).waitFor()
  await inspector.locator('.ag-proof-image img').waitFor()
  await shot('pubProof-provider',inspector)
  assert.equal(await inspector.getByRole('link',{name:'Open post'}).getAttribute('href'),link)
  await click('Copy link',inspector)
  await inspector.getByText('Copied',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),link)
  for(const input of ['https://example.test','urn:li:share:123/../bad','urn:li:share:123?a=1'])assert.equal(receiptLink('published','linkedin',input),'')
  assert.equal(receiptLink('confirmed','linkedin',receipt),'')
  assert.equal(receiptLink('published','facebook','420_315'),'https://www.facebook.com/420/posts/315')
  assert.equal(receiptLink('published','mastodon','315'),'')
  assert.deepEqual(await get('deliveries'),queue)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
