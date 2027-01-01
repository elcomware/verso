import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
// A project changes tools without changing its page IDs or losing its text runs.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT || 7891)
const out=process.env.STUDIO_RESULTS||'test-results/workflow'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(6500)
const loc=s=>page.locator(s)
const button=(name,where=page)=>where.getByRole('button',{name,exact:true})
const stage=async s=>{
  await loc('.sv-modes button[data-stage="'+s+'"]').click()
  await loc('.sv-modes button[aria-current=step][data-stage="'+s+'"]').waitFor()
}
const settle=async()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
async function shot(name) {
  await settle()
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
}
async function theme(value) {
  await page.emulateMedia({colorScheme:value})
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,value)
}
const sizes=[[320,568],[360,800],[390,844],[568,320],[768,1024],[910,414],[1024,768],[1100,780],[1101,740],[1366,768],[1440,900],[1920,1080]]
const fold=name=>loc(`.sv-inspector summary[aria-label="${name}"]`)
async function checkFolds(names){
  const groups=loc('.sv-inspector details.sv-fold')
  const opened=()=>groups.evaluateAll(nodes=>nodes.filter(el=>el.open).map(el=>el.querySelector('summary').ariaLabel))
  assert.equal(await groups.count(),names.length)
  assert.deepEqual(await opened(),[])
  await fold(names[0]).click()
  await fold(names.at(-1)).press('Enter')
  assert.deepEqual(await opened(),[names[0],names.at(-1)])
  await fold(names[0]).press('Space')
  assert.deepEqual(await opened(),[names.at(-1)])
  await fold(names.at(-1)).click()
  assert.deepEqual(await opened(),[])
}
async function checkSizes(view){
  for(const [width,height] of sizes) {
    await page.setViewportSize({width,height})
    await settle()
    const bad=await page.evaluate(()=>{
      const issues=[]
      for(const selector of ['.pe-head','.sv-modes','.sv-ribbon','.sv-papers','.sv-paper,.sv-delivery','.sv-flow-grid','.sv-outline','.sv-inspector']) {
        const el=document.querySelector(selector)
        if(!el) {issues.push('missing '+selector);continue}
        const r=el.getBoundingClientRect()
        if(!r.width&&selector.startsWith('.sv-')&&['.sv-outline','.sv-inspector'].includes(selector))continue
        if(!r.width||!r.height||r.left < -1||r.right>innerWidth+1||el.scrollWidth-el.clientWidth>2 ||
           (selector!=='.sv-paper,.sv-delivery'&&r.bottom>innerHeight+1))
          issues.push([selector,Math.round(r.width),Math.round(r.height),el.scrollWidth-el.clientWidth])
      }
      for(const button of document.querySelectorAll('.sv-modes button')){
        const r=button.getBoundingClientRect()
        if(!button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) issues.push(button.textContent)
      }
      return issues
    })
    if(bad.length)errors.push([view,width,bad])
    if([320,390,768,1440].includes(width))await shot(view+'-'+width)
    if(width===390) {
      await button('Inspector',loc('.sv-panes')).click()
      await loc('.sv-inspector').waitFor()
      await button('Close',loc('.sv-inspector')).click()
      await button('Outline',loc('.sv-panes')).click()
      await loc('.sv-outline').waitFor()
      await button('Close',loc('.sv-outline')).click()
    }
  }
  await page.setViewportSize({width:1440,height:900})
}
try {
  await page.goto(base+'/#create')
  await button('Blank post').click()
  const title=page.getByRole('textbox',{name:'Headline',exact:true})
  await title.fill('Notes from the coast')
  await title.press('Home')
  await page.keyboard.down('Shift')
  for(let i=0;i<5;i++)await page.keyboard.press('ArrowRight')
  await page.keyboard.up('Shift')
  await button('Italic',loc('.sv-ribbon')).click()
  assert.equal(await title.locator('span').first().textContent(),'Notes')
  assert.equal(await title.locator('span').first().evaluate(el=>el.style.fontStyle),'italic')
  const body=page.getByRole('textbox',{name:'Supporting text',exact:true})
  await body.fill('A field guide to the quiet bays and fishing villages of the Atlantic coast.')
  await body.press('End')
  await checkFolds(['Language & counts','Text block','Character styles','Text formatting','Design preview'])
  await fold('Text formatting').click()
  await chooseFont(loc('.sv-inspector').getByLabel('Typeface',{exact:true}),'DM')
  await button('Centre',loc('.sv-inspector')).click()
  assert.equal(await body.evaluate(el=>el.style.textAlign),'center')
  await button('Source',loc('.sv-ribbon,.sv-stage [data-context-rail]')).click()
  await body.fill('An illustrated field guide to the fishing villages of the Atlantic coast.')
  await button('Page',loc('.sv-ribbon,.sv-stage [data-context-rail]')).click()
  await button('New page',loc('.sv-ribbon')).click()
  await title.fill('Morning at the harbour')
  await button('Continuous',loc('.sv-ribbon,.sv-stage [data-context-rail]')).click()
  assert.equal(await loc('.sv-paper').count(),2)
  await shot('continuous')
  await loc('[data-sheet="0"] [data-field=title] [role=textbox]').click()
  await button('Page',loc('.sv-ribbon,.sv-stage [data-context-rail]')).click()
  await shot('write')
  await checkSizes('write')
  await button('Build from text',loc('.sv-ribbon')).click()
  await page.getByRole('dialog').last().waitFor()
  await shot('builder')
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').last().waitFor({state:'hidden'})
  await stage('design')
  await loc('.pe-board canvas[width="1080"]').waitFor()
  await button('Canvas view').click()
  const view=loc('.ss-view-menu')
  const rulers=view.getByTitle('Rulers',{exact:true})
  assert.equal(await rulers.getAttribute('aria-pressed'),'true')
  await rulers.click()
  await page.locator('.sv-rulers').waitFor({state:'hidden'})
  await rulers.click()
  await view.getByTitle('Grid',{exact:true}).click()
  await loc('.sv-rulers').waitFor()
  await loc('.sv-grid').waitFor()
  await page.keyboard.press('Escape')
  await view.waitFor({state:'hidden'})
  await shot('design')
  await theme('dark')
  await shot('design-dark')
  await stage('video')
  await loc('.pm-monitor').waitFor()
  await shot('video-dark')
  await stage('publish')
  await loc('.sv-publish').waitFor()
  await checkFolds(['Caption version','Caption','Approved copy','Image description'])
  const draft=loc('.sv-inspector .post-terms input')
  await fold('Approved copy').click()
  await draft.fill('#Friday')
  await fold('Approved copy').click()
  await fold('Approved copy').click()
  assert.equal(await draft.inputValue(),'#Friday')
  await button('Approve for reuse').click()
  await button('Insert #Friday').click()
  const caption=loc('.sv-inspector textarea[aria-label="Post caption"]')
  assert.ok(await caption.evaluate(el=>el===document.activeElement))
  assert.match(await caption.inputValue(),/#Friday$/)
  await fold('Approved copy').click()
  await loc('.svp-review button').last().click()
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Alternative text')
  assert.ok(await caption.isVisible())
  await fold('Image description').click()
  await loc('textarea[aria-label="Post caption"]').fill('Read the guide this Friday.')
  await shot('publish-dark')
  await theme('light')
  await checkSizes('publish')
  await button('PDF',loc('.sv-ribbon')).click()
  await page.getByRole('dialog',{name:'Export design'}).waitFor()
  assert.match(await loc('.export-design .types .chosen').innerText(),/PDF/)
  await page.keyboard.press('Escape')
  await button('Publish or queue').click()
  await loc('dialog.ew-planner').waitFor()
  await page.keyboard.press('Escape')
  await loc('dialog.ew-planner').waitFor({state:'hidden'})
  await stage('write')
  assert.equal(await title.innerText(),'Notes from the coast')
  await theme('dark')
  await shot('write-dark')
  await button('Save project').click()
  await page.waitForFunction(async()=>{
    const list=await (await fetch('/api/projects')).json()
    if(!list.length) return false
    const p=await (await fetch('/api/projects/'+list[0].id)).json()
    return p.pages.length===2&&p.pages[0].en.caption==='Read the guide this Friday.'
  })
  const list=await (await page.request.get(base+'/api/projects')).json()
  const saved=await (await page.request.get(base+'/api/projects/'+list[0].id)).json()
  assert.equal(saved.pages[1].en.title,'Morning at the harbour')
  const bodyLayer=saved.pages[0].layers.find(l=>l.field==='body')
  assert.equal(bodyLayer.face,'DM')
  assert.equal(bodyLayer.align,'center')
  assert.ok(!('typeface' in bodyLayer))
  const run=saved.pages[0].layers.find(l=>l.field==='title').runs.en[0]
  assert.equal(run.italic,true)
  assert.equal(run.from,0)
  assert.equal(run.to,5)
  await page.reload()
  await title.waitFor()
  assert.equal(await title.innerText(),'Notes from the coast')
  assert.equal(await title.locator('span').first().evaluate(el=>el.style.fontStyle),'italic')
  assert.deepEqual(errors,[])
  console.log('24 responsive layouts, rich copy, source and continuous pages, planner, export selection, four stages and save/reopen passed.')
} catch(e) {
  console.log(errors)
  await shot('failure')
  throw e
} finally {await browser.close()}
