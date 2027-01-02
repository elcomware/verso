import { openMediaSource } from '../helpers/media-sources.mjs'
// Real workspace and photo assets, with a locally substituted Free plan.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/media-preview'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1680,height:1050},serviceWorkers:'block'})
page.setDefaultTimeout(12000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
const shot=async name=>{
  await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].filter(img=>img.complete||img.loading!=='lazy').map(img=>img.decode().catch(()=>{})))
  })
  await page.mouse.move(4,4)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
}
const gate=page.locator('dialog.sv-plan-lock[open]')
const selected=page.locator('.ml-selected')
const photo=page.locator('.photo-inspector')
const plan=page.locator('.ml .sv-preview-plan')
const matrix=Object.fromEntries(['free','mini','max','ultimate'].map((tier,i)=>[tier,{
  packs:1, 'pack.Violet Grid':Number(i>=1), 'pack.Coral Noir':1,
  'photo.studio-haven':Number(i>=2), 'photo.backdrop-4':Number(i===3),
}]))
await page.route('**/api/billing**',route=>route.fulfill({json:{
  tier:'free',configured:true,sandbox:true,activated:false,matrix,
}}))
async function checkPlan(label,planContext=false){
  const visibleLabel=(planContext?'Plan: ':'')+label
  await plan.filter({hasText:visibleLabel}).waitFor()
  assert.equal((await plan.innerText()).trim(),visibleLabel)
  assert.equal(await plan.getAttribute('data-locked'),String(label!=='Free'))
  assert.equal(await gate.count(),0,'A preview must never open the upgrade dialog')
  assert.ok(await page.locator('.ml .sv-preview-actions').evaluate(row=>{
    const button=row.querySelector('button').getBoundingClientRect()
    const badge=row.querySelector('.sv-preview-plan').getBoundingClientRect()
    return button.right<=badge.left&&button.top<badge.bottom&&button.bottom>badge.top&&row.scrollWidth<=row.clientWidth+1
  }),'Use and its plan align on the same row')
}
async function checkBlocked(name,scope){
  await button(name,scope).click()
  await gate.getByRole('button',{name:'View plans'}).waitFor()
  await button('Close',gate).click()
  await gate.waitFor({state:'detached'})
}
try{
  await page.goto(url+'/#media')
  await button('Preview Quiet retreat').click()
  await checkPlan('From Max',true)
  assert.equal(await page.locator('.ml-thumb[data-plan-locked]').count(),0)
  await shot('on-device')
  await checkBlocked('New background design',selected)
  await checkBlocked('New image-layer design',selected)
  await button('Bookmark Quiet retreat').click()
  await button('Saved').click()
  await checkPlan('From Max',true)
  await openMediaSource(page,'Backgrounds')
  await button('Preview Cobalt').click()
  await checkPlan('Ultimate',true)
  await shot('backgrounds')
  await openMediaSource(page,'Photos')
  const cards=page.locator('.creative-photos .creative-tile')
  await cards.filter({hasText:'Language partners'}).click()
  await checkPlan('From Mini')
  assert.equal(await page.locator('.creative-photos .creative-tile[data-plan-locked]').count(),0)
  assert.equal(await photo.locator('h3').innerText(),'Language partners')
  await shot('photos')
  await page.emulateMedia({colorScheme:'dark'})
  await shot('photos-dark')
  await page.emulateMedia({colorScheme:'light'})
  await checkBlocked('Use photo',photo)
  await page.setViewportSize({width:390,height:844})
  await button('Back to photos').click()
  await cards.filter({hasText:'Listening practice'}).click()
  await checkPlan('From Mini')
  assert.ok(await photo.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await shot('photos-phone')
  await button('Back to photos').click()
  await cards.filter({hasText:'First light'}).click()
  await checkPlan('Free')
  await button('Use photo',photo).click()
  await page.locator('.pe-board canvas').first().waitFor()
  assert.deepEqual(errors,[])
  console.log('Plan-aware previews passed on desktop and phone. Paid originals stay locked until Use.')
} catch(error) {
  await shot('preview-failure')
  console.error((await page.locator('body').innerText()).slice(-750))
  throw error
} finally {await browser.close()}
