// Exercise the owner UI against an in-memory policy. No requests leave the
// isolated local test profile. No account, purchase or live plan is modified.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { catalogue } from '../../src/features/plans/catalogue.ts'
import { plans, includesPlan } from '../../src/features/plans/plans.ts'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/access-catalogue'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-GB',serviceWorkers:'block'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(9000)
const loc=s=>page.locator(s)
const admin=loc('dialog.policy-admin')
const gate=loc('dialog.sv-plan-lock[open]')
const button=(scope,name)=>scope.getByRole('button',{name,exact:true}).first()
const press=name=>button(admin,name).click()
const search=term=>admin.getByRole('searchbox').fill(term)
const row=key=>admin.locator('tbody tr').filter({has:page.locator('th span[title="'+key+'"]')})
const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
const tiers=plans.map(p=>p.toLowerCase())
const original=Object.fromEntries(plans.map(plan=>[
  plan.toLowerCase(),{
    ...Object.fromEntries([...catalogue.values()].map(v=>[v.key,Number(includesPlan(plan,v.minimum))])),
    pages:plan==='Free'?5:20,'export.pages':plan==='Free'?5:20,queue:100,projects:100,
  },
]))
let current={matrix:original,offers:{}},version=1
let reviews=0,published=0,rechecks=0
const writes=[]
const changes=draft=>tiers.flatMap(t=>Object.keys(original[t]).flatMap(k=>{
  const v=original[t][k],next=draft.matrix[t][k]
  return v===next?[]:[t+' · '+k+'  '+v+' → '+next]
}))
async function handle(route){
  const req=route.request()
  const path=new URL(req.url()).pathname
  if(!req.url().startsWith(url+'/'))return route.abort()
  if(path==='/api/billing'){
    rechecks++
    return route.fulfill({json:{tier:'free',configured:true,sandbox:true,activated:false,planOwner:true,matrix:current.matrix}})
  }
  if(path!=='/api/account/policy')return route.continue()
  const state={current,version,history:[],changes:[]}
  if(req.method()==='GET')return route.fulfill({json:state})
  const input=req.postDataJSON()
  if(input.base!==version||!input.draft)return route.fulfill({status:409,json:{error:'Reload'}})
  writes.push(input)
  if(input.preview){
    reviews++
    return route.fulfill({json:{...state,current:input.draft,changes:changes(input.draft)}})
  }
  if(!input.applyToExisting||!reviews)return route.fulfill({status:400,json:{error:'Review first'}})
  version++
  published++
  current=input.draft
  return route.fulfill({json:{...state,current,version}})
}
async function fit(width){
  await page.setViewportSize({width,height:width===320?680:900})
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
  const problems=await admin.evaluate(root=>{
    const issues=[]
    for(const el of [root,...root.querySelectorAll('header,section,footer,.policy-search,table')]){
      if(el.scrollWidth>el.clientWidth+1)issues.push([el.tagName,el.className,el.scrollWidth-el.clientWidth])
    }
    const rect=root.getBoundingClientRect()
    if(rect.left<0||rect.right>innerWidth+1||rect.bottom>innerHeight+1)issues.push('outside viewport')
    return issues
  })
  assert.deepEqual(problems,[],width+'px '+JSON.stringify(problems))
}
async function setMinimum(key,plan,term=key){
  await search(term)
  const target=row(key)
  await target.getByRole('combobox').selectOption({label:plan})
  const decisions=await target.locator('input[type=checkbox]').evaluateAll(checkboxes=>checkboxes.map(c=>c.checked))
  assert.deepEqual(decisions,plans.map(p=>includesPlan(p,plan)))
}
async function checkLocked(key,title,tier){
  const item=loc('[data-access="'+key+'"][data-plan-locked]').first()
  await item.click()
  await gate.waitFor()
  assert.equal(await gate.locator('h2').innerText(),title)
  assert.ok((await gate.locator('#locked-reason').innerText()).includes(tier))
  await button(gate,'Go back').click()
  await gate.waitFor({state:'hidden'})
}
try{
  await page.route('**/*',handle)
  await page.goto(url+'/#create')
  await loc('.cg-card[data-template="indigo"]').waitFor()
  assert.equal(await loc('.cg-card[data-template="indigo"][data-plan-locked]').count(),0)
  await button(page,'View plans').click()
  await button(page,'Manage plan settings').click()
  await admin.getByRole('searchbox').waitFor()
  await press('Artwork')
  assert.equal(await admin.locator('tbody tr').count(),32)
  const first=await admin.locator('tbody th span').first().getAttribute('title')
  await press('Next')
  assert.notEqual(await admin.locator('tbody th span').first().getAttribute('title'),first)
  await press('Previous')
  await fit(1440)
  await shot('catalogue')
  await setMinimum('object.2','Mini','Crochets')
  await row('object.2').getByLabel('Max · Brackets',{exact:true}).uncheck()
  await setMinimum('pack.Violet Grid','Ultimate')
  await search('template.indigo')
  assert.ok(await row('template.indigo').locator('input').first().evaluate(el=>el.checked&&el.hasAttribute('data-parent-blocked')))
  await setMinimum('template.infographic','Max','Étape par étape')
  await fit(320)
  await shot('catalogue-phone-search')
  await press('Artwork')
  await fit(320)
  await shot('catalogue-phone')
  await press('Review changes')
  await admin.getByRole('heading',{name:'Review changes'}).waitFor()
  assert.equal(await admin.locator('section li').count(),7)
  assert.equal(reviews,1)
  assert.equal(published,0)
  assert.equal(current.matrix.free['object.2'],1)
  await fit(320)
  await shot('catalogue-review')
  assert.ok(await button(admin,'Publish changes').isDisabled())
  const before=rechecks
  await admin.getByLabel('Apply to existing subscribers as well as new accounts').check()
  await press('Publish changes')
  await admin.getByText('Published version 2').waitFor()
  assert.equal(published,1)
  assert.equal(writes.length,2)
  assert.deepEqual(writes[1].draft,writes[0].draft)
  assert.ok(rechecks>before)
  assert.deepEqual(tiers.map(t=>current.matrix[t]['object.2']),[0,1,0,1])
  assert.deepEqual(tiers.map(t=>current.matrix[t]['pack.Violet Grid']),[0,0,0,1])
  assert.deepEqual(tiers.map(t=>current.matrix[t]['template.infographic']),[0,0,1,1])
  await press('Close settings')
  await page.getByTitle('Close plan',{exact:true}).click()
  await page.setViewportSize({width:1440,height:900})
  await loc('.cg-card[data-template="indigo"]').click()
  assert.equal(await gate.count(),0)
  assert.equal(await loc('.cg-selected .sv-preview-plan').textContent(),'Ultimate')
  await checkLocked('template.indigo','Indigo Wave','Ultimate')
  await loc('.cg-card[data-template="infographic"]').click()
  assert.equal(await loc('.cg-selected .sv-preview-plan').textContent(),'From Max')
  await checkLocked('template.infographic','Step by step','Max')
  await page.goto(url+'/#posters')
  await button(loc('.new-title'),'Blank poster').click()
  await loc('.sv-modes [data-stage=design]').click()
  await button(loc('.sv-band'),'Elements').click()
  await loc('.sv-gallery').getByLabel('Search elements').fill('Brackets')
  await checkLocked('object.2','Brackets','Mini')
  assert.deepEqual(errors,[])
  console.log('Plan settings passed. Owner search, paging, 320px review, minimum tiers, individual overrides, live object, template and pack locks.')
}catch(error){
  await shot('failure')
  console.error((await loc('body').innerText()).slice(-500))
  throw error
}finally{await browser.close()}
