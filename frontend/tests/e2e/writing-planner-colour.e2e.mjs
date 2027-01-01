// Real writing/plan chrome colour regression, never authoring ink.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { importBookFixture } from '../helpers/document-folds.mjs'
import { mkdir } from 'node:fs/promises'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const btn=(root,name)=>root.getByRole('button',{name,exact:true})
const shot=async(page,name)=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
async function contrast(icon,token,label){
  await icon.waitFor({state:'visible'})
  const measure=await icon.evaluate((el,token)=>{
    const c=document.createElement('canvas')
    c.width=c.height=1
    const ctx=c.getContext('2d')
    function rgba(value){ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data]}
    function l(rgb){return rgb.slice(0,3).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((r,v,i)=>r+v*[.2126,.7152,.0722][i],0)}
    const computed=getComputedStyle(el),ink=rgba(computed.color)
    const expected=rgba(getComputedStyle(document.documentElement).getPropertyValue('--sv-category-'+token).trim())
    let node=el,bg
    while(node){const color=rgba(getComputedStyle(node).backgroundColor);if(color[3]===255){bg=color;break}node=node.parentElement}
    const paper=bg??rgba(getComputedStyle(document.documentElement).getPropertyValue('--sv-panel'))
    return {ink,expected,paper,ratio:(Math.max(l(ink),l(paper))+.05)/(Math.min(l(ink),l(paper))+.05)}
  },token)
  assert.deepEqual(measure.ink,measure.expected,label+' uses the shared '+token+' category')
  assert.ok(measure.ratio>=3,label+' icon contrast '+measure.ratio)
  console.log(label,measure.ratio.toFixed(2),measure.ink.join(','))
}
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},serviceWorkers:'block'})
  page.setDefaultTimeout(8000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await page.goto(base+'/#books')
  await importBookFixture(page,'School code')
  const board=page.locator('dialog.studio-articles')
  const properties=board.locator('#wr-properties')
  await properties.getByRole('tab',{name:'Layout',exact:true}).click()
  const paper=await board.locator('.wr-sheet').first().evaluate(el=>getComputedStyle(el).backgroundColor)
  if(theme==='dark')assert.equal(paper,'rgb(35, 39, 39)')
  const layout=properties.locator('summary[aria-label="Page layout"]>svg').first()
  const book=properties.locator('summary[aria-label="Book details"]>svg').first()
  await contrast(layout,'carousel',theme+' desktop page layout')
  await contrast(book,'book',theme+' desktop book details')
  await shot(page,'writing-'+theme)
  await page.setViewportSize({width:390,height:844})
  await btn(board,'Properties').click()
  await properties.getByRole('tab',{name:'Layout',exact:true}).click()
  await contrast(layout,'carousel',theme+' phone page layout')
  await contrast(book,'book',theme+' phone book details')
  assert.equal(await board.locator('.wr-sheet').first().evaluate(el=>getComputedStyle(el).backgroundColor),paper)
  await shot(page,'writing-phone-'+theme)
  await page.goto(base+'/#planner')
  await page.setViewportSize({width:1480,height:960})
  const agenda=page.locator('.agenda[data-home=false]')
  const nav=agenda.getByRole('navigation',{name:'Planner views',exact:true})
  for(const [name,token] of [['Calendar','carousel'],['Agenda','article'],['Queue','diagram'],['Insights','infographic']]){
    await contrast(btn(nav,name).locator('svg'),token,theme+' desktop '+name)
  }
  await shot(page,'planner-'+theme)
  await page.setViewportSize({width:390,height:844})
  for(const [name,token] of [['Calendar','carousel'],['Agenda','article'],['Queue','diagram'],['Insights','infographic']]){
    await contrast(btn(nav,name).locator('svg'),token,theme+' phone '+name)
  }
  assert.ok(await agenda.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Planner fits phone')
  await shot(page,'planner-phone-'+theme)
  await page.setViewportSize({width:320,height:640})
  assert.ok(await agenda.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Planner fits smallest phone')
  await page.goto(base+'/?start=post#canvas')
  await page.setViewportSize({width:1480,height:960})
  await btn(page,'Project options').click()
  await btn(page,'Schedule post').click()
  const composer=page.locator('.ew-planner.ep-studio')
  const calendar=composer.locator('.ep-head h2>svg')
  await contrast(calendar,'carousel',theme+' desktop composer')
  await page.setViewportSize({width:390,height:844})
  assert.ok(await calendar.isHidden(),'Compact composer keeps its decorative icon hidden')
  await composer.getByRole('heading',{name:'Post planner',exact:true}).waitFor()
  assert.ok(await composer.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Composer fits phone')
  await shot(page,'publish-phone-'+theme)
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
