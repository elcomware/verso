// Representative Review 03 compositions built from existing official in-app
// poster originals. Replace their static graphic primitives with genuine
// typed chart/flow data in disposable projects. Keep data-graphics as the
// independent creation/editing and round-trip regression test.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir,readFile } from 'node:fs/promises'
import { createProject,id } from '../../src/features/projects/model.ts'
import { example,validGraphic } from '../../src/features/datagraphics/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
async function original(name){
  const base=new URL('../../../assets/builtin/starters/posters/'+name+'/',import.meta.url)
  const manifest=JSON.parse(await readFile(new URL('manifest.json',base),'utf8'))
  assert.match(manifest.license,/editable in-app copy/)
  return JSON.parse(await readFile(new URL('project.json',base),'utf8')).pages[0]
}
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,locale:'en-GB',
      colorScheme:theme,serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const board=page.locator('.pe-board')
    const props=page.locator('.dg-properties')
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const shot=async name=>{
      await page.locator('.toast').waitFor({state:'hidden'})
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(1,1)
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    const open=async(name,type,pg)=>{
      const p={...createProject(),name,contentType:type,format:'portrait',pages:[pg],updated:new Date().toISOString()}
      const api=root+'/api/projects/'+p.id
      const response=await page.request.put(api,{data:p})
      assert.ok(response.ok(),await response.text())
      // The chosen project is authoritative even when another draft is newer.
      // Select the seeded project through the actual project library.
      await page.goto(root+'/#projects')
      const matching=page.locator('.ws-open').filter({has:page.getByText(name,{exact:true})})
      const loaded=page.waitForResponse(r=>r.url()===api&&r.request().method()==='GET'&&r.ok())
      await matching.first().click()
      await loaded
      await board.locator('canvas').first().waitFor()
      console.log('Explicitly selected project',p.id,name)
      return async()=> (await page.request.get(api)).json()
    }
    const select=async (layer)=>{
      // Select through the editable outline, avoiding hit-shape ambiguity with
      // connector routes or neighbouring diagram blocks.
      await page.getByTitle('Select '+layer.name,{exact:true}).first().click()
      await props.waitFor()
    }
    const green=await original('showcase-a-greener-city')
    const originalChartLayers=green.layers.filter(l=>/^(Site|Trees|Count) · /.test(l.name))
    assert.equal(originalChartLayers.length,12)
    const chart={id:id(),kind:'box',name:'Trees by site',x:.07,y:.495,w:.86,h:.24,ink:'#194C40',visual:example(false)}
    green.layers=green.layers.filter(l=>!originalChartLayers.includes(l))
    green.layers.push(chart)
    assert.ok(validGraphic(chart,green.layers))
    const readChart=await open('A greener city','infographic',green)
    const canonicalChart=(await readChart()).pages[0].layers.find(l=>l.id===chart.id).visual
    await select(chart)
    const chartSeries=props.getByRole('group',{name:'Chart series',exact:true})
    await chartSeries.getByText('1,200',{exact:true}).waitFor()
    assert.equal(await chartSeries.locator('.dg-series-colours button').count(),4)
    await shot('infographic')
    const chartDialog=page.locator('dialog.dg-data')
    // Swatches open the real row editor with the matching colour focused.
    await button('Edit colour for Parks',chartSeries).click()
    const colour=chartDialog.getByLabel('Colour 1',{exact:true})
    assert.ok(await colour.evaluate(el=>el===document.activeElement))
    await colour.fill('#224466')
    await button('Update chart',chartDialog).click()
    await saveLocal(page)
    const coloured=(await readChart()).pages[0]
    assert.equal(coloured.layers.find(l=>l.id===chart.id).visual.rows[0].colour,'#224466')
    assert.deepEqual(coloured.layers.filter(l=>l.id!==chart.id),green.layers.filter(l=>l.id!==chart.id))
    await page.getByTitle('Undo',{exact:true}).first().click()
    await saveLocal(page)
    assert.deepEqual((await readChart()).pages[0].layers.find(l=>l.id===chart.id).visual,canonicalChart)
    await button('Edit data',props).click()
    assert.equal(await chartDialog.getByLabel('Value 1',{exact:true}).inputValue(),'480')
    assert.ok(await chartDialog.getByText(/1,200/).isVisible())
    await shot('chartdata')
    await chartDialog.getByLabel('Value 1',{exact:true}).fill('490')
    await button('Update chart',chartDialog).click()
    await saveLocal(page)
    const saved=(await readChart()).pages[0]
    assert.equal(saved.layers.find(l=>l.id===chart.id).visual.rows[0].value,490)
    assert.deepEqual(saved.layers.filter(l=>l.id!==chart.id),green.layers.filter(l=>l.id!==chart.id))
    await page.getByTitle('Undo',{exact:true}).first().click()
    await saveLocal(page)
    const baseline=(await readChart()).pages[0].layers.find(l=>l.id===chart.id).visual
    assert.deepEqual(baseline.rows,canonicalChart.rows)
    const chartArtwork=page.locator('.pe-board canvas').first()
    const chartBeforeStyle=await chartArtwork.evaluate(el=>el.toDataURL())
    await props.getByText('Labels',{exact:true}).click()
    await props.getByLabel('Label size (px)',{exact:true}).fill('24')
    await props.getByLabel('Show category labels',{exact:true}).uncheck()
    await props.getByText('Axes',{exact:true}).click()
    await props.getByLabel('Show axis values',{exact:true}).check()
    await props.getByLabel('Use fixed maximum',{exact:true}).check()
    await props.getByLabel('Axis maximum',{exact:true}).fill('800')
    await saveLocal(page)
    await page.waitForFunction(previous=>document.querySelector('.pe-board canvas')?.toDataURL()!==previous,chartBeforeStyle)
    const styled=(await readChart()).pages[0].layers.find(l=>l.id===chart.id).visual
    assert.equal(styled.labelSize,24);assert.equal(styled.showLabels,false);assert.equal(styled.axisTicks,true);assert.equal(styled.axisMax,800)
    assert.deepEqual(styled.rows,baseline.rows)
    await props.getByLabel('Show category labels',{exact:true}).check()
    await saveLocal(page)
    for(const section of await props.locator('details.dg-detail[open]').all()){
      const rects=await section.locator('label').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {y:r.y,bottom:r.bottom}}))
      assert.ok(rects.every((r,i)=>!i||r.y>=rects[i-1].bottom+2),'Inspector controls are separate rows, not packed together')
    }
    await shot('infographic-axes')
    await button('Edit data',props).click()
    await chartDialog.getByLabel('Value 1',{exact:true}).fill('900')
    await chartDialog.getByText(/exceeds the fixed axis maximum/).waitFor()
    assert.equal(await button('Update chart',chartDialog).isEnabled(),false)
    await button('Cancel',chartDialog).click()
    assert.equal((await readChart()).pages[0].layers.find(l=>l.id===chart.id).visual.rows[0].value,480)
    // Use the original geometry and labels, while making nodes/edges genuinely
    // connected editable types (not independent line/box pixels).
    const flow=await original('showcase-from-brief-to-launch')
    const specs=[['Client brief','terminal','Client brief'],['Draft','process','First draft'],
      ['Revision','process','Revise'],['Approval decision','decision','Approved?'],['Publication','terminal','Publish']]
    const nodes=specs.map(([name,shape,label])=>{
      const l=flow.layers.find(l=>l.name===name)
      assert.ok(l,name)
      const {id,name:old,x,y,w,h,ink}=l
      // Typed decisions are full diamonds; retain the approved visual extents.
      return {id,kind:'box',name:label,x,y,w:shape==='decision'?.296:w,h:shape==='decision'?.105:h,
        ink,visual:{kind:'block',shape,label}}
    })
    // Keep the approval diamond centred under the previous and next node.
    nodes[3].x=(nodes[0].x+nodes[0].w/2)-nodes[3].w/2
    nodes[3].y=.56
    const edge=(name,a,b,label='')=>({id:id(),kind:'box',name,x:.34,y:.23,w:.09,h:.02,ink:'#628A78',
      visual:{kind:'connector',from:nodes[a].id,to:nodes[b].id,path:'elbow',arrow:'end',label}})
    const links=[edge('Brief to draft',0,1),edge('Draft to approval',1,3),edge('Approved to publish',3,4,'Yes'),
      edge('Revision path',3,2,'No'),edge('Return to draft',2,1)]
    const removeNames=new Set([...specs.map(s=>s[0]),'Brief to draft','Draft to approval','Approved to publish',
      'Revision path','Request changes','Return to draft'])
    flow.layers=flow.layers.filter(l=>!l.name.startsWith('Label · ')&&!removeNames.has(l.name))
    // Explicitly route the authored No branch out of the diamond's right
    // side, not its top entry shared with First draft. This is genuine native
    // port data on this isolated fixture, not baked reference artwork.
    Object.assign(links[3].visual,{fromPort:'right',toPort:'bottom',avoidShapes:true})
    flow.layers.push(...links,...nodes)
    assert.ok(flow.layers.every(l=>validGraphic(l,flow.layers)))
    const readFlow=await open('A better workflow','diagram',flow)
    const beforeFlow=(await readFlow()).pages[0]
    await select(nodes[3])
    assert.equal(await props.getByRole('combobox',{name:'Shape',exact:true}).inputValue(),'decision')
    const connected=props.getByRole('group',{name:'Connections',exact:true})
    assert.equal(await connected.getByRole('button').count(),3)
    for(const label of ['First draft','Publish','Revise'])await connected.getByText(label,{exact:true}).waitFor()
    const labelSize=props.getByLabel('Block label size (px)',{exact:true})
    await labelSize.fill('16');await labelSize.press('Enter')
    await saveLocal(page)
    assert.equal((await readFlow()).pages[0].layers.find(l=>l.id===nodes[3].id).visual.labelSize,16)
    await page.getByTitle('Undo',{exact:true}).first().click();await saveLocal(page)
    assert.deepEqual((await readFlow()).pages[0],beforeFlow)
    await props.getByText('Auto-layout',{exact:true}).click()
    const layout=props.locator('.dg-detail').filter({hasText:'Auto-layout'})
    await layout.locator('select').first().selectOption('vertical')
    await layout.locator('select').nth(1).selectOption('32')
    await shot('diagram')
    await button('Arrange connected blocks',props).click()
    await props.getByRole('status').getByText(/Layout applied/).waitFor()
    await saveLocal(page)
    const arranged=(await readFlow()).pages[0]
    const ids=new Set(nodes.map(n=>n.id))
    assert.deepEqual(arranged.layers.filter(l=>!ids.has(l.id)),beforeFlow.layers.filter(l=>!ids.has(l.id)))
    const prior=new Map(beforeFlow.layers.filter(l=>ids.has(l.id)).map(l=>[l.id,l]))
    assert.ok(arranged.layers.some(l=>ids.has(l.id)&&(l.x!==prior.get(l.id).x||l.y!==prior.get(l.id).y)))
    for(const l of arranged.layers.filter(l=>ids.has(l.id))){
      const {x,y,...rest}=l
      const {x:oldX,y:oldY,...original}=prior.get(l.id)
      assert.deepEqual(rest,original,'Only positions can change')
      assert.ok(x>=0&&y>=0&&x+l.w<=1&&y+l.h<=1)
    }
    await shot('diagram-layout')
    await page.getByTitle('Undo',{exact:true}).first().click()
    await saveLocal(page)
    assert.deepEqual((await readFlow()).pages[0],beforeFlow)
    await select(nodes[3])
    await button('Open connection: Revision path',connected).click()
    assert.equal(await props.getByRole('combobox',{name:'From',exact:true}).inputValue(),nodes[3].id)
    assert.equal(await props.getByRole('combobox',{name:'To',exact:true}).inputValue(),nodes[2].id)
    assert.deepEqual((await readFlow()).pages[0],beforeFlow)
    await select(nodes[3])
    await page.locator('.sv-tools [data-gallery=elements]').first().click()
    const menu=page.locator('.dg-gallery')
    await menu.waitFor()
    assert.ok(await button('Connector',menu).isEnabled())
    await page.locator('.ve-elements .ve-grid button').first().waitFor()
    await shot('addblock')
    await page.getByRole('button',{name:'Back to layers',exact:true}).click()
    await select(links[3])
    assert.equal(await props.getByRole('combobox',{name:'From',exact:true}).inputValue(),nodes[3].id)
    assert.equal(await props.getByRole('combobox',{name:'To',exact:true}).inputValue(),nodes[2].id)
    const start=props.getByRole('combobox',{name:'Start side',exact:true})
    const end=props.getByRole('combobox',{name:'End side',exact:true})
    // Exercise real changes to both ports, then restore the intended route.
    await start.selectOption('bottom')
    await end.selectOption('right')
    await saveLocal(page)
    const rerouted=(await readFlow()).pages[0].layers.find(l=>l.id===links[3].id).visual
    assert.equal(rerouted.fromPort,'bottom');assert.equal(rerouted.toPort,'right')
    await start.selectOption('right')
    await end.selectOption('bottom')
    await props.getByLabel('Route around blocks when possible',{exact:true}).check()
    const artCanvas=page.locator('.pe-board canvas').first()
    const beforeStyle=await artCanvas.evaluate(el=>el.toDataURL())
    await props.getByLabel('Line width (px)',{exact:true}).fill('2')
    await props.getByRole('combobox',{name:'Line style',exact:true}).selectOption('dashed')
    await props.getByLabel('Label size (px)',{exact:true}).fill('32')
    await saveLocal(page)
    await page.waitForFunction(previous=>document.querySelector('.pe-board canvas')?.toDataURL()!==previous,beforeStyle)

    const connectedFlow=(await readFlow()).pages[0]
    assert.equal(connectedFlow.layers.find(l=>l.id===links[3].id).visual.fromPort,'right')
    assert.equal(connectedFlow.layers.find(l=>l.id===links[3].id).visual.toPort,'bottom')
    assert.equal(connectedFlow.layers.find(l=>l.id===links[3].id).visual.avoidShapes,true)
    assert.equal(connectedFlow.layers.find(l=>l.id===links[3].id).visual.lineWidth,2)
    assert.equal(connectedFlow.layers.find(l=>l.id===links[3].id).visual.lineStyle,'dashed')
    assert.equal(connectedFlow.layers.find(l=>l.id===links[3].id).visual.labelSize,32)
    assert.deepEqual(connectedFlow.layers.filter(l=>l.id!==links[3].id),beforeFlow.layers.filter(l=>l.id!==links[3].id))
    await shot('flow')
    await props.getByLabel('Label',{exact:true}).fill('Revise')
    await saveLocal(page)
    const savedFlow=(await readFlow()).pages[0]
    assert.equal(savedFlow.layers.find(l=>l.id===links[3].id).visual.label,'Revise')
    assert.deepEqual(savedFlow.layers.filter(l=>l.id!==links[3].id),beforeFlow.layers.filter(l=>l.id!==links[3].id))
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
