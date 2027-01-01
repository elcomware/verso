// Disposable local profile only. No connected accounts, approvals or sends.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/caption-workflow'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:960},permissions:['clipboard-read','clipboard-write']})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(8500)
const field=name=>page.getByLabel(name,{exact:true})
const click=(name,root=page)=>root.getByRole('button',{name,exact:true}).click()
const shot=async name=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
}
const get=async path=>(await page.request.get(url+'/api/'+path)).json()
const accounts=page.locator('dialog.social-accounts')
const planner=page.locator('dialog.ew-planner')
try {
  await page.goto(url+'/?start=post#canvas')
  await page.locator('.pe-board canvas').first().waitFor()
  await saveLocal(page,false)
  assert.ok((await get('channels')).every(c=>!c.connected))
  await page.getByTitle('Project options').click()
  await click('Schedule post')
  await click('Connected accounts',planner)
  await click('Add profile',accounts)
  await accounts.getByLabel('Display name').fill('Atelier Amani')
  await accounts.getByLabel('Public handle or ID').fill('@atelieramani')
  await click('Save profile',accounts)
  await accounts.locator('.sc-profile').waitFor()
  await click('Close accounts',accounts)
  await page.keyboard.press('Escape')
  await planner.waitFor({state:'hidden'})

  await page.locator('.sv-modes button[data-stage=publish]').click()
  await field('Preview network').selectOption('linkedin')
  await field('Preview profile').selectOption({index:1})
  await page.locator('.sv-inspector summary[aria-label="Caption"]').click()
  const caption=field('Post caption')
  const post=page.locator('.sv-publish .sv-social')
  const copy=post.locator('.sv-social-copy')
  assert.equal(await post.locator('.svp-user').textContent(),'Atelier Amani')
  await caption.fill('First\nSecond')
  await caption.selectText()
  await click('Numbered list')
  assert.equal(await caption.inputValue(),'1. First\n2. Second')
  await caption.press('Control+End')
  await caption.press('Enter')
  assert.equal(await caption.inputValue(),'1. First\n2. Second\n3. ')
  await caption.press('Enter')
  assert.equal(await caption.inputValue(),'1. First\n2. Second\n')
  await caption.fill('One\nTwo\nThree\nFour')
  await post.locator('.svp-expand').waitFor()
  await caption.fill('Now a shorter caption')
  await post.locator('.svp-expand').waitFor({state:'hidden'})
  const intro='Coastal Forms'
  const first=intro+' opens this Saturday in Lomé. Join the team behind our summer collection for a morning of photography, colour and textiles on the coast.'
  const plain=first+'\n\n• Studio tour at 10 am\n• Portrait workshop at noon\n\n#Lomé #Photography'
  await caption.fill(plain)
  await caption.evaluate((node,n)=>node.setSelectionRange(0,n),intro.length)
  await click('Bold')
  assert.equal(await page.locator('.cap-manual .sp-rich strong').textContent(),intro)
  assert.equal(await copy.locator('strong').count(),0)
  assert.equal(await copy.textContent(),plain)
  await click('Copy formatted draft')
  await page.locator('.cap-manual [role=status]').filter({hasText:'Copied.'}).waitFor()
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),plain)
  const rich=await page.evaluate(async()=>await(await(await navigator.clipboard.read())[0].getType('text/html')).text())
  assert.ok(rich.includes('<strong>'+intro+'</strong>'))
  await post.locator('canvas[data-painted=true]').waitFor()
  await page.locator('.toast').waitFor({state:'hidden'})
  const folded=(await copy.boundingBox()).height
  await caption.evaluate(node=>{node.scrollTop=0})
  await shot('linkedin-folded')
  await click('…more',post)
  assert.equal(await post.locator('.svp-expand').getAttribute('aria-expanded'),'true')
  assert.ok((await copy.boundingBox()).height>folded)
  await shot('linkedin-expanded')
  await click('Show less',post)
  // Artwork decoding and authoritative local profile loading are independent.
  // Exercise the slower profile path without replacing any profile data.
  const delayProfile=async route=>{
    await new Promise(resolve=>setTimeout(resolve,1000))
    await route.continue()
  }
  await page.route('**/api/channels/profiles',delayProfile)
  await click('Publish or queue')
  await planner.locator('.ep-poster img').waitFor()
  await planner.locator('.svp-user').filter({hasText:'Atelier Amani'}).waitFor()
  assert.equal(await planner.locator('.svp-user').textContent(),'Atelier Amani')
  await page.unroute('**/api/channels/profiles',delayProfile)
  assert.equal(await planner.locator('.sv-social-copy').textContent(),plain)
  assert.equal(await planner.locator('[aria-pressed=true].sp-target, .sp-targets [aria-pressed=true]').count(),0)
  assert.equal(await planner.locator('.cap-manual .sp-rich strong').textContent(),intro)
  await planner.locator('.sp-targets button').filter({hasText:'@atelieramani'}).click()
  await click('Add to queue',planner)
  const row=planner.locator('.ep-delivery')
  await row.waitFor()
  const jobs=await get('deliveries')
  assert.equal(jobs.length,1)
  const [job]=jobs
  assert.equal(job.caption,plain)
  assert.deepEqual(job.styles[0],{mark:'bold',text:intro})
  assert.equal(job.auto,false)
  assert.equal(job.target.handle,'@atelieramani')
  await click('Cancel delivery',row)
  await click('Confirm cancellation',row)
  await row.getByText('Cancelled',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Local profile, list continuation, folded feed, formatted clipboard and plain manual queue handoff verified. Cancelled without sending.')
} catch(error) {
  await shot('failure')
  throw error
} finally {await browser.close()}
