import {inspectorColour} from '../helpers/inspector-colour.mjs'
import {actionIcons} from '../helpers/category-icons.mjs'
import { isDeepStrictEqual } from 'node:util'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
      hasTouch:true,colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const title=name=>page.getByTitle(name,{exact:true}).first()
    const tool=name=>page.locator('.sv-tools').getByTitle(name,{exact:true}).first()
    const board=page.locator('.pe-board')
    const shot=async name=>{
      await page.mouse.move(1,1)
      await page.locator(".toast").waitFor({state:"hidden"})
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'/#create')
    await button('Official projects').click()
    await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),
      button('Use starter').click()
    ])
    assert.ok(response.ok(),await response.text())
    let {id}=await response.json()
    let api=root+'/api/projects/'+id
    const read=async()=> (await page.request.get(api)).json()
    // Waiting for actual saved values also covers autosaves that preceded Ctrl+S.
    const save=async check=>{
      await page.keyboard.press('Control+s')
      const end=Date.now()+12000
      do{
        const p=await read()
        if(check(p.pages[0]))return p.pages[0]
        await new Promise(resolve=>setTimeout(resolve,100))
      }while(Date.now()<end)
      assert.fail(check.toString())
    }
    await board.locator('canvas').first().waitFor()
    const original=(await read()).pages[0]
    const text=original.layers.find(l=>l.en==='Coastal')
    const inspect=page.locator('.pe-inspect')
    await title('Select Coastal').click()
    const hitText=board.locator('.hit[data-layer="'+text.id+'"]')
    const originalWidth=await hitText.boundingBox()
    const setting=inspect.locator('[data-setting="Text box"] .pe-summary')
    if(await setting.getAttribute('aria-expanded')==='false')await setting.click()
    await title('Fit text').click()
    const fitted=await save(pg=>pg.layers.find(l=>l.id===text.id).w===undefined)
    assert.equal(fitted.layers.find(l=>l.id===text.id).size,text.size)
    assert.ok((await hitText.boundingBox()).width<originalWidth.width*.65)
    assert.deepEqual(fitted.layers.filter(l=>l.id!==text.id),original.layers.filter(l=>l.id!==text.id))
    await button('Arrange',inspect.locator('.ss-tabs')).click()
    await inspectorColour(button('Arrange',inspect.locator('.ss-tabs')),'carousel',true)
    await actionIcons(inspect.locator('.pe-align'),['carousel'])
    const x=inspect.getByLabel('X',{exact:true})
    await x.waitFor()
    await shot('arrange')
    await title('Undo').click()
    const originalFrame=await save(pg=>pg.layers.find(l=>l.id===text.id).w===text.w)
    assert.deepEqual(originalFrame.layers,original.layers)
    await x.waitFor()
    const initialX=+await x.inputValue()
    await x.fill('73')
    await x.press('Enter')
    await save(pg=>Math.abs(pg.layers.find(l=>l.id===text.id).x-73/1080)<.001)
    await title('Undo').click()
    await save(pg=>Math.round(pg.layers.find(l=>l.id===text.id).x*1080)===initialX)

    // A second local poster has deliberately different widths, heights and
    // uneven gaps, so all six alignment options can be checked numerically.
    const project=await read()
    id=crypto.randomUUID().replaceAll('-','')
    const name='Alignment fixture '+theme
    const layers=[
      {id:'slate',name:'Slate',kind:'box',x:.09,y:.13,w:.12,h:.08,ink:'#57677A'},
      {id:'ochre',name:'Ochre',kind:'box',x:.33,y:.40,w:.15,h:.12,ink:'#CC842F'},
      {id:'rust',name:'Rust',kind:'box',x:.73,y:.78,w:.10,h:.11,ink:'#AF443B'},
    ]
    const fixture={...project,id,name,revision:undefined,pages:[{...original,layers}]}
    api=root+'/api/projects/'+id
    const result=await page.request.put(api,{data:fixture})
    assert.ok(result.ok(),await result.text())
    await page.goto(root+'/#projects')
    await page.locator('.ws-open').filter({hasText:name}).click()
    const hit=id=>board.locator('[data-layer="'+id+'"]')
    const arrange=page.getByRole('region',{name:'Arrange selection'})
    const count=async n=>{
      await page.waitForFunction(n=>document.querySelectorAll('.multi-picked').length===n,n)
      assert.equal(await page.locator('.pe-layer.chosen').count(),n)
    }
    const ctrl={modifiers:['Control']}
    await hit('slate').click()
    await hit('rust').click(ctrl)
    await count(2)
    await title('Select Ochre').click(ctrl)
    await count(3)
    await title('Select Rust').click(ctrl)
    await count(2)
    await title('Select Slate').click()
    await title('Select Rust').click({modifiers:['Control','Shift']})
    await count(3)
    assert.deepEqual((await read()).pages[0].layers,layers)
    await shot('arrange-multiple')
    const restore=async()=>{
      await title('Undo').click()
      await save(pg=>isDeepStrictEqual(pg.layers,layers))
      await count(3)
    }
    const close=(a,b)=>Math.abs(a-b)<.0001
    for(const scope of ['selection','page']){
      await arrange.getByRole('combobox',{name:'Align to'}).selectOption(scope)
      for(const [label,axis,key,edge] of [
        ['Align left','x','w',0],['Centre horizontally','x','w',.5],['Align right','x','w',1],
        ['Align top','y','h',0],['Centre vertically','y','h',.5],['Align bottom','y','h',1]]){
        const lo=Math.min(...layers.map(l=>l[axis]))
        const hi=Math.max(...layers.map(l=>l[axis]+l[key]))
        const target=scope==='page'?edge:lo+(hi-lo)*edge
        await button(label,arrange).click()
        await save(pg=>pg.layers.every(l=>close(l[axis]+edge*l[key],target)))
        await restore()
      }
    }
    for(const [axis,key] of [['x','w'],['y','h']]){
      await button('Distribute '+axis.toUpperCase(),arrange).click()
      await save(({layers:[a,b,c]})=>close(b[axis]-a[axis]-a[key],c[axis]-b[axis]-b[key]))
      await restore()
    }
    await page.keyboard.press('Shift+ArrowRight')
    await save(pg=>pg.layers.every((l,i)=>close(l.x,layers[i].x+10/1080)))
    await restore()
    const rect=await hit('ochre').boundingBox()
    await page.mouse.move(rect.x+20,rect.y+20)
    await page.mouse.down()
    await page.mouse.move(rect.x+45,rect.y+34,{steps:5})
    await page.mouse.up()
    await save(pg=>pg.layers.every((l,i)=>l.x>layers[i].x&&l.y>layers[i].y&&close(l.x-layers[i].x,pg.layers[0].x-layers[0].x)))
    await restore()
    await button('Duplicate',arrange).click()
    const copied=await save(pg=>pg.layers.length===6)
    assert.equal(new Set(copied.layers.map(l=>l.id)).size,6)
    await button('Delete',arrange).click()
    await save(pg=>pg.layers.length===3)
    await hit('slate').click()
    await hit('rust').click({modifiers:['Control','Shift']})
    await count(3)
    await button('Group selection',arrange).click()
    const grouped=await save(pg=>pg.layers.every(l=>!!l.folderId))
    assert.equal(new Set(grouped.layers.map(l=>l.folderId)).size,1)
    await title('Undo').click()
    await save(pg=>pg.layers.every(l=>!l.folderId))
    await title('Lock Ochre').click()
    await title('Select Slate').click()
    await title('Select Ochre').click(ctrl)
    await count(2)
    assert.ok(await button('Align left',arrange).isDisabled())
    await button('Clear selection',arrange).click()
    assert.equal(await board.locator('.multi-picked').count(),0)
    assert.deepEqual(errors,[])
    console.log(theme,'multi-select, twelve alignments, both distributions, nudge, drag, duplicate, delete, grouping, undo and locks passed')
    await page.close()
  }
}finally{await browser.close()}
