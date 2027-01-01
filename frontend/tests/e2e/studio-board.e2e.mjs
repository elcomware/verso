import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {createProject,blankPage,id} from '../../src/features/projects/model.ts'
import {saveLocal} from '../helpers/save-local.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,locale:'en-GB',serviceWorkers:'block',hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(14000)
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const colours=['#e3ba9f','#e0d5ab','#a8cac1','#c1c4df','#d8b8c0']
  const pages=colours.map((fill,n)=>{
    const p=blankPage(),name='Board label '+(n+1)
    return {...p,fill,en:{...p.en,title:name},fr:{...p.fr,title:'Planche '+(n+1)},
      layers:[{id:id(),kind:'text',name,en:name,fr:'Planche '+(n+1),x:.1,y:.25,w:.8,size:72,ink:'#183026'}]}
  })
  const project={...createProject(),name:'Studio board · Five pages',contentType:'carousel',format:'portrait',pages}
  const api=root+'/api/projects/'+project.id
  const response=await page.request.put(api,{data:project})
  assert.ok(response.ok(),await response.text())
  const read=async()=> (await page.request.get(api)).json()
  await page.goto(root+'/#canvas');await page.reload()
  const focus=page.locator('.pe-board')
  await focus.locator('canvas').first().waitFor()
  const baseline=await read()
  const board=page.getByRole('dialog',{name:'Studio board',exact:true})
  const card=n=>board.locator('[data-board-page="'+pages[n].id+'"]')
  const viewport=board.locator('.studio-board-viewport')
  const button=(name,scope=board)=>scope.getByRole('button',{name,exact:true})
  const assertArtboards=async()=>{
    const geometries=await board.locator('[data-board-page]').evaluateAll(cards=>cards.map(card=>{
      const box=card.getBoundingClientRect(),label=card.querySelector('.studio-board-label'),art=card.querySelector('.studio-artboard'),img=art.querySelector('img')
      const a=art.getBoundingClientRect(),l=label.getBoundingClientRect(),im=img.getBoundingClientRect()
      return {cardWidth:box.width,artWidth:a.width,artHeight:a.height,labelWidth:l.width,labelBottom:l.bottom,artTop:a.top,
        imageWidth:im.width,imageHeight:im.height,scrollWidth:label.querySelector('strong').scrollWidth,clientWidth:label.querySelector('strong').clientWidth,
        display:getComputedStyle(card).display,outline:getComputedStyle(art).outlineWidth,selected:card.getAttribute('aria-pressed')}
    }))
    for(const [n,g] of geometries.entries()){
      assert.equal(g.display,'grid','Board page uses its own vertical layout, not the shared horizontal button')
      assert.ok(Math.abs(g.artWidth-g.cardWidth)<=1,'Artboard must occupy its whole tile width')
      assert.ok(Math.abs(g.labelWidth-g.artWidth)<=1&&g.labelBottom<=g.artTop,'Page name must sit above the artboard')
      assert.ok(Math.abs(g.artHeight/g.artWidth-1350/1080)<.01,'True portrait aspect ratio')
      assert.ok(Math.abs(g.imageWidth-g.artWidth)<=1&&Math.abs(g.imageHeight-g.artHeight)<=1,'Artwork occupies full frame without letterboxing')
      assert.ok(g.scrollWidth<=g.clientWidth+1,'This short actual page title must not be truncated')
      assert.equal(g.outline,g.selected==='true'?'2px':'1px')
      assert.equal(await card(n).locator('.studio-board-label strong').innerText(),(n+1)+' · Board label '+(n+1))
      assert.equal(await card(n).locator('.studio-board-label small').count(),0,'Same-format size is shown once, in the toolbar')
    }
  }
  const open=async()=>{
    await page.locator('.pe-pages > button').first().click()
    await board.waitFor()
  }
  await open()
  assert.equal(await board.locator('[data-board-page]').count(),5)
  for(let n=0;n<pages.length;n++){
    const preview=card(n).locator('img[data-rendered="'+pages[n].id+':en"]')
    await preview.waitFor()
    const actual=await preview.evaluate(img=>{
      const c=document.createElement('canvas');c.width=c.height=1
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0,img.naturalWidth/15,img.naturalHeight/15,0,0,1,1)
      return '#'+[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('')
    })
    assert.equal(actual,colours[n],'each tile is rendered from its real page')
  }
  await card(2).click()
  await assertArtboards()
  assert.equal(await card(2).getAttribute('aria-pressed'),'true')
  assert.equal(await board.locator('[data-board-page][aria-pressed=true]').count(),1)
  assert.deepEqual((await read()).pages,baseline.pages,'Browsing never changes document data')
  await page.screenshot({path:out+'/studio-board-'+theme+'.png',animations:'disabled'})
  const slider=board.getByLabel('Board magnification',{exact:true})
  await slider.fill('3')
  await page.waitForFunction(()=>document.querySelector('.studio-board-viewport').scrollWidth>document.querySelector('.studio-board-viewport').clientWidth)
  const r=await viewport.boundingBox()
  const before=await viewport.evaluate(el=>[el.scrollLeft,el.scrollTop])
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
  await page.mouse.down({button:'middle'})
  await page.mouse.move(r.x+r.width/2-120,r.y+r.height/2-100,{steps:6})
  await page.mouse.up({button:'middle'})
  assert.ok(await viewport.evaluate((el,b)=>el.scrollLeft>b[0]||el.scrollTop>b[1],before),'actual pointer pan moves viewport')
  await page.keyboard.press('Escape')
  await board.waitFor({state:'hidden'})
  assert.deepEqual((await read()).pages,baseline.pages)
  await open();assert.equal(await slider.inputValue(),'3')
  await button('Fit').click();assert.equal(await slider.inputValue(),'1')
  await card(1).focus();await card(1).press('ArrowRight')
  assert.equal(await card(2).getAttribute('aria-pressed'),'true')
  await button('Open in Focus').click()
  await board.waitFor({state:'hidden'})
  const layer=focus.locator('[data-layer="'+pages[2].layers[0].id+'"]')
  await layer.waitFor()
  await layer.dblclick()
  const editor=focus.locator('.direct-copy')
  await editor.waitFor()
  await page.keyboard.press('Control+a');await page.keyboard.insertText('Edited in Focus')
  await page.keyboard.press('Control+Enter')
  await saveLocal(page)
  const edited=await read()
  assert.deepEqual(edited.pages.map(p=>p.id),baseline.pages.map(p=>p.id))
  assert.equal(edited.pages[2].layers[0].en,'Edited in Focus')
  assert.deepEqual(edited.pages.filter((_,n)=>n!==2),baseline.pages.filter((_,n)=>n!==2))
  await page.getByTitle('Undo',{exact:true}).first().click();await saveLocal(page)
  assert.deepEqual((await read()).pages,baseline.pages)
  await page.getByTitle('Redo',{exact:true}).first().click();await saveLocal(page)
  assert.equal((await read()).pages[2].layers[0].en,'Edited in Focus')
  await page.reload();await focus.locator('canvas').first().waitFor()
  await open()
  await card(2).locator('img[data-rendered]').waitFor()
  assert.deepEqual((await read()).pages,edited.pages)
  for(const width of [390,320]){
    await page.setViewportSize({width,height:844})
    await button('Fit').click()
    await assertArtboards()
    assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await button('Open in Focus').isVisible())
    assert.ok(await button('Open in Focus').evaluate(el=>el.getBoundingClientRect().height>=44))
  }
  await page.screenshot({path:out+'/studio-board-phone-'+theme+'.png',animations:'disabled'})
  await card(4).click();await button('Open in Focus').click()
  await board.waitFor({state:'hidden'})
  await focus.locator('[data-layer="'+pages[4].layers[0].id+'"]').waitFor()
  assert.deepEqual((await read()).pages,edited.pages)
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
