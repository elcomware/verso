import {actionIcons} from '../helpers/category-icons.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {saveLocal} from '../helpers/save-local.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
for(const theme of ['light','dark']){
  const page=await browser.newPage({deviceScaleFactor:2,viewport:{width:1480,height:960},colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
  page.setDefaultTimeout(6500)
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  const board=page.locator('.pe-board')
  const properties=page.locator('.dg-properties')
  const byName=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
  const label=name=>properties.getByRole(name==='Label'?'textbox':'combobox',{name,exact:true})
  const shot=async name=>{
    await page.mouse.move(1,1)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
    console.log(theme,name)
  }
  const create=async(kind,title)=>{
    await page.goto(root+'/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format='+kind+']').click()
    const [res]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),
      byName(title,page.locator('.new-title')).click()
    ])
    assert.ok(res.ok(),await res.text())
    const {id}=await res.json()
    await board.locator('canvas').first().waitFor()
    return async()=> (await (await page.request.get(root+'/api/projects/'+id)).json()).pages[0].layers.filter(l=>l.visual)
  }
  const add=async (name,screenshot)=>{
    await page.locator('.sv-tools [data-gallery=elements]').first().click()
    const pick=byName(name,page.locator('.dg-gallery'))
    await pick.waitFor()
    if(screenshot){
      const tiles=page.locator('.sv-gallery .ve-elements .ve-grid button')
      const sizes=await tiles.evaluateAll(buttons=>buttons.map(b=>({
        width:b.getBoundingClientRect().width,label:b.textContent.trim(),
        words:Array.from(b.childNodes).filter(n=>n.nodeType===3).flatMap(n=>{
          return [...n.textContent.matchAll(/\S+/g)].map(m=>{
            const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length)
            return {word:m[0],lines:r.getClientRects().length}
          })
        })
      })))
      assert.ok(sizes.length>0)
      assert.ok(sizes.every(x=>x.width>=84),JSON.stringify(sizes))
      assert.ok(sizes.every(x=>x.words.every(w=>w.lines===1)),JSON.stringify(sizes))
      await shot(screenshot)
    }
    await pick.click()
    await properties.waitFor()
    await page.locator('.dg-gallery').waitFor({state:'hidden'})
  }
  try{
    const chart=await create('info','Blank infographic')
    await add('Data chart')
    await properties.getByLabel('Grid lines').check()
    const edit=byName('Edit data',properties)
    await shot('infographic')
    await edit.click()
    const d=page.locator('dialog.dg-data')
    const first=d.getByLabel('Value 1',{exact:true})
    await first.fill('99')
    await byName('Cancel',d).click()
    await edit.click()
    assert.equal(await first.inputValue(),'480')
    await first.fill('-1')
    assert.ok(await byName('Update chart',d).isDisabled())
    const upload=csv=>d.locator('input[type=file]').setInputFiles({name:'school.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
    await upload('label,value\nTrees,unknown')
    await d.getByText(/Use two columns/).waitFor()
    assert.equal(await first.inputValue(),'-1')
    await upload('Label,Value\n"School, West",510\nPark,320\nWorkshop,290')
    await d.getByText(/1,120/).waitFor()
    await byName('Add row',d).click()
    await d.getByLabel('Label 4').fill('Street')
    await d.getByLabel('Value 4').fill('100')
    await d.getByLabel('Source note').fill('Lomé • planting survey, sample')
    await shot('chartdata')
    await byName('Update chart',d).click()
    await label('Chart type').selectOption('columns')
    await saveLocal(page)
    const [{visual:g}]=await chart()
    assert.deepEqual(g.rows.map(r=>r.value),[510,320,290,100])
    assert.equal(g.layout,'columns')
    assert.ok(g.grid)
    await page.reload()
    await board.locator('canvas').first().waitFor()
    assert.deepEqual((await chart())[0].visual,g)
const diagram=await create('diagrams','Blank diagram')
    for(const [kind,name] of [['Start / end','Intake'],['Process','Inspect'],['Decision','Ready?']]){
      await add(kind,name==='Inspect'?'addblock':undefined)
      await label('Label').fill(name)
    }
    await shot('diagram')
    await add('Connector')
    await label('Label').fill('Review')
    await actionIcons(page.locator('.pe-inspect [data-setting=Content] .pe-summary'),['infographic'])
    await label('Arrows').selectOption('both')
    const from=label('From'),to=label('To')
    const node=await from.inputValue()
    assert.ok(await to.locator('option[value="'+node+'"]').isDisabled())
    const fromBounds=await board.locator('[data-layer="'+node+'"]').first().boundingBox()
    const toBounds=await board.locator('[data-layer="'+await to.inputValue()+'"]').first().boundingBox()
    const connectorBounds=await board.locator('.hit.picked[data-layer]').boundingBox()
    assert.ok(fromBounds&&toBounds&&connectorBounds)
    // Compose uses a 1080-unit scene, with 12 units of conservative line/
    // arrow padding at the default width. Compare that actual padding in
    // CSS pixels rather than an arbitrary fixed tolerance at different zooms.
    const sceneScale=await board.locator('.layer-surface').evaluate(el=>el.getBoundingClientRect().width/1080)
    const tolerance=12*sceneScale+1
    assert.ok(connectorBounds.x>=fromBounds.x+fromBounds.width-tolerance,
      JSON.stringify({message:'Connector overlaps source beyond actual route padding',fromBounds,toBounds,connectorBounds,tolerance}))
    assert.ok(connectorBounds.x+connectorBounds.width<=toBounds.x+tolerance,
      JSON.stringify({message:'Connector overlaps target beyond actual route padding',fromBounds,toBounds,connectorBounds,tolerance}))
    await shot('flow')
    await label('Routing').selectOption('direct')
    await from.selectOption({index:0})
    await saveLocal(page)
    const layers=await diagram()
    const blocks=layers.filter(l=>l.visual.kind==='block')
    assert.equal(blocks.length,3)
    const edge=layers.find(l=>l.visual.kind==='connector')
    assert.equal(edge.visual.path,'direct')
    assert.equal(edge.visual.arrow,'both')
    assert.equal(edge.visual.from,blocks[0].id)
    assert.equal(edge.visual.to,blocks[2].id)
    await page.reload()
    await board.locator('[data-layer="'+edge.id+'"]').first().waitFor()
    assert.deepEqual(await diagram(),layers)
    assert.deepEqual(errors,[])
  }catch(e){
    await shot('failure')
    throw e
  }finally{await page.close()}
}
}finally{await browser.close()}
