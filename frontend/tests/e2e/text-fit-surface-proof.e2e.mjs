import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
  page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first(),title=name=>page.getByTitle(name,{exact:true}).first()
  const board=page.locator('.pe-board'),inspector=page.locator('.pe-inspect'),tool=name=>page.locator('.sv-tools').getByTitle(name,{exact:true}).first()
  await page.goto(root+'/#create');await button('Official projects').click()
  await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
  const [created]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),button('Use starter').click()])
  assert.ok(created.ok());const {id}=await created.json()
  const read=async()=>await(await page.request.get(root+'/api/projects/'+id)).json()
  const original=(await read()).pages[0],text=original.layers.find(x=>x.en==='Coastal')
  assert.ok(text.w>0);const hit=board.locator('.hit[data-layer="'+text.id+'"]')
  await title('Select Coastal').click()
  const before=await hit.boundingBox(),box=inspector.locator('[data-setting="Text box"] .pe-summary')
  if(await box.getAttribute('aria-expanded')==='false')await box.click()
  await title('Fit text').click();await page.keyboard.press('Control+s')
  for(let n=0;n<100&&(await read()).pages[0].layers.find(l=>l.id===text.id).w!==undefined;n++)await page.waitForTimeout(100)
  const check=async()=>{
   const layers=(await read()).pages[0].layers,current=layers.find(l=>l.id===text.id)
   assert.equal(current.w,undefined);assert.equal(current.size,text.size)
   assert.deepEqual(layers.filter(l=>l.id!==text.id),original.layers.filter(l=>l.id!==text.id))
   assert.ok((await hit.boundingBox()).width<before.width*.8,'Content-fit frame remains tight')
  }
  const shot=async name=>{await page.locator('.toast').waitFor({state:'hidden'});await page.evaluate(()=>document.fonts.ready);await page.mouse.move(1,1);await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'});await check()}
  await check();await button('Effects',inspector.locator('.ss-tabs')).click();await shot('effects-fitted')
  await button('Type',inspector.locator('.ss-tabs')).click()
  await tool('Elements').click();await page.locator('.sv-gallery[data-kind=elements] .ve-grid button').first().waitFor();await shot('elements-fitted')
  await button('Back to layers').click();await title('Select Coastal').click();await button('Canvas view').click()
  const menu=page.locator('.ss-view-menu');await menu.getByTitle('Grid',{exact:true}).click();await menu.getByTitle('Safe area',{exact:true}).click();await shot('guides-fitted');await menu.getByTitle('Grid',{exact:true}).click();await menu.getByTitle('Safe area',{exact:true}).click()
  await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'})
  await title('Select Coastal').click({button:'right'});await page.getByRole('dialog',{name:'Layer actions'}).waitFor();await shot('layer-menu-fitted')
  await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Layer actions'}).waitFor({state:'hidden'})
  await page.setViewportSize({width:1366,height:768});await title('Select Coastal').click();await shot('laptop-fitted')
  assert.deepEqual(errors,[]);console.log(theme,'same authored text remains fitted through Effects, Elements, View, layer actions and laptop')
  await page.close()
 }
}finally{await browser.close()}
