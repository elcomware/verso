import {checkDesignPhoneRibbon} from '../helpers/design-phone-ribbon.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:3,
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
      await page.locator('.toast').waitFor({state:'hidden'})
      await page.mouse.move(1,1)
      await page.evaluate(()=>document.fonts.ready)
      const png=await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1170,2532])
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
    const {id}=await response.json()
    const api=root+'/api/projects/'+id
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
    const portrait=original.layers.find(l=>l.name==='Coastal portrait')
    assert.equal(portrait.kind,'image')
    const text=original.layers.find(l=>l.en==='Coastal')
    const edited=pg=>pg.layers.find(l=>l.id===text.id)
    await checkDesignPhoneRibbon(page)
    const phone=await page.context().newCDPSession(page)
    await page.setViewportSize({width:390,height:844})
    await phone.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:3,mobile:true})
    const hit=board.locator('[data-layer="'+text.id+'"]')
    const inspector=page.locator('.pe-inspect')
    const layers=page.locator('.pe-layers')
    const done=async panel=>{
      await button('Done',panel).tap()
      await panel.waitFor({state:'hidden'})
    }
    await inspector.waitFor({state:'hidden'})
    await hit.tap()
    await inspector.waitFor()
    const size=inspector.getByLabel('Layer type size',{exact:true})
    await size.waitFor()
    const splitClearance=async panel=>{
      await page.waitForFunction(()=>document.querySelector('.pe-root').dataset.layout==='split')
      // Let the stage ResizeObserver finish fitting after the panel opens.
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      const panelBounds=await panel.boundingBox()
      const fitted=await board.boundingBox()
      assert.ok(panelBounds.y>=420,'Tall phone drawer should preserve the upper canvas; actual '+panelBounds.y)
      assert.ok(fitted.width>=260,'Tall phone split must leave room for artwork; actual '+fitted.width)
      assert.ok(fitted.y+fitted.height<=panelBounds.y,'Artwork should not run underneath drawer')
    }
    await splitClearance(inspector)
    // The first typography view must expose the typeface, size and emphasis at
    // once, without relying on locator auto-scroll or covered controls.
    const quick=inspector.locator('[data-setting=Typography]')
    const inputs=quick.locator('select[aria-label="Typeface"],button[aria-label="Browse fonts"],input[aria-label="Layer type size"],button[aria-label="Decrease layer type size"],button[aria-label="Increase layer type size"],[aria-label="Emphasis"] button')
    assert.equal(await inputs.count(),8)
    const clipped=await inputs.evaluateAll(elements=>elements.flatMap(el=>{
      const r=el.getBoundingClientRect()
      const body=el.closest('.ss-inspector-body').getBoundingClientRect()
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
      return r.top<body.top||r.bottom>body.bottom+.5||r.left<body.left||r.right>body.right||!el.contains(hit)
        ?[el.getAttribute('aria-label')]:[]
    }))
    assert.deepEqual(clipped,[],'Initial typography controls covered by drawer')
    await shot('type-mobile')
    const firstLayer=edited(await read().then(p=>p.pages[0]))
    const bold=quick.getByRole('button',{name:'Bold text',exact:true})
    const pressed=await bold.getAttribute('aria-pressed')
    await bold.tap()
    await save(pg=>JSON.stringify(edited(pg))!==JSON.stringify(firstLayer))
    assert.notEqual(await bold.getAttribute('aria-pressed'),pressed)
    await title('Undo').tap()
    await save(pg=>JSON.stringify(edited(pg))===JSON.stringify(firstLayer))
    assert.equal(await bold.getAttribute('aria-pressed'),pressed)
    const previousSize=Number(await size.inputValue())
    await quick.getByRole('button',{name:'Increase layer type size',exact:true}).tap()
    await save(pg=>edited(pg).size===previousSize+1)
    await title('Undo').tap()
    await save(pg=>JSON.stringify(edited(pg))===JSON.stringify(firstLayer))
    await size.fill('173')
    await size.press('Enter')
    await save(pg=>edited(pg).size===173)
    await button('Spacing',inspector).tap()
    const padding=inspector.getByLabel('Padding top',{exact:true})
    await padding.fill('10')
    await padding.press('Enter')
    await save(pg=>edited(pg).padding?.top>0)
    await button('Effects',inspector).tap()
    await button('Small',inspector).tap()
    const styled=await save(pg=>edited(pg).shadow==='small')
    assert.deepEqual(styled.layers.filter(l=>l.id!==text.id),original.layers.filter(l=>l.id!==text.id))
    await button('Style',inspector).tap()
    assert.equal(await size.inputValue(),'173')
    await done(inspector)
    assert.equal(await board.locator('.hit.picked').getAttribute('data-layer'),text.id)
    // A phone should reserve its narrow display for the real artwork by default.
    // Rulers remain a user-controlled precision overlay, and can reclaim their
    // normal clearance when explicitly enabled.
    assert.equal(await page.locator('.sv-rulers').count(),0,'Phone starts without optional rulers')
    const fitWidth=(await board.boundingBox()).width
    assert.ok(fitWidth>=344,'Fitted portrait should use at least the approved 344px of 390px; actual '+fitWidth)
    await shot('canvas-mobile')
    await button('Canvas view').tap()
    const rulerToggle=page.locator('.ss-view-menu').getByTitle('Rulers',{exact:true})
    assert.equal(await rulerToggle.getAttribute('aria-pressed'),'false')
    await rulerToggle.tap()
    await page.locator('.sv-rulers').waitFor()
    await page.waitForFunction(w=>document.querySelector('.pe-board').getBoundingClientRect().width<w-15,fitWidth)
    await rulerToggle.tap()
    await page.locator('.sv-rulers').waitFor({state:'hidden'})
    await page.keyboard.press('Escape')
    await page.waitForFunction(w=>Math.abs(document.querySelector('.pe-board').getBoundingClientRect().width-w)<1,fitWidth)
    await tool('Open inspector').tap()
    await size.waitFor()
    await done(inspector)
    await tool('Layers').tap()
    await title('Select Coastal').tap()
    await splitClearance(layers)
    await shot('layers-mobile')
    await title('Lock Coastal').tap()
    await save(pg=>edited(pg).locked)
    await title('Unlock Coastal').tap()
    await title('Hide Coastal').tap()
    await save(pg=>edited(pg).hidden&&!edited(pg).locked)
    await title('Show Coastal').tap()
    await title('Select Coastal').tap()
    const order=pg=>pg.layers.map(l=>l.id)
    const before=order(styled)
    const up=layers.locator('button[title^="Move selection up"]')
    await up.tap()
    const moved=await save(pg=>order(pg).indexOf(text.id)===before.indexOf(text.id)+1)
    assert.deepEqual(order(moved).filter(x=>x!==text.id),before.filter(x=>x!==text.id))
    await done(layers)
    await title('Undo').tap()
    await save(pg=>JSON.stringify(before)===JSON.stringify(order(pg)))
    await tool('Layers').tap()
    await button('Add layer').tap()
    const chooser=page.getByRole('dialog',{name:'Add layer'})
    await button('Shapes',chooser).tap()
    await button('Rectangle',page.locator('.sv-gallery')).tap()
    await save(pg=>pg.layers.length===original.layers.length+1)
    await title('Undo').tap()
    await save(pg=>pg.layers.length===original.layers.length)
    await button('Add').tap()
    await button('Close',chooser).tap()
    // A pinch starting on content is a viewport action, never a move or resize.
    const start=await board.boundingBox()
    const mid={x:start.x+start.width/2,y:start.y+start.height/2}
    const pair=gap=>[{id:1,x:mid.x-gap,y:mid.y},{id:2,x:mid.x+gap,y:mid.y}]
    const touch=async(type,touchPoints)=>{
      await phone.send('Input.dispatchTouchEvent',{type,touchPoints})
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    }
    await touch('touchStart',pair(43))
    await touch('touchMove',pair(89))
    await touch('touchEnd',[])
    assert.ok((await board.boundingBox()).width>1.8*start.width)
    const pan=async()=>page.locator('.pe-stage').evaluate(el=>el.scrollLeft)
    const offset=await pan()
    await touch('touchStart',[{id:3,...mid}])
    await touch('touchMove',[{id:3,x:mid.x-47,y:mid.y}])
    await touch('touchEnd',[])
    assert.ok((await pan())>offset+30)
    assert.ok(!await inspector.isVisible())
    assert.deepEqual((await read()).pages[0].layers,styled.layers)
    await button('Canvas view').tap()
    await title('Fit canvas').tap()
    await page.keyboard.press('Escape')
    await page.waitForFunction(w=>Math.abs(document.querySelector('.pe-board').getBoundingClientRect().width-w)<1,start.width)
    const bounds=await page.locator('.pe-stage').boundingBox()
    await page.touchscreen.tap(bounds.x+7,bounds.y+bounds.height/2)
    await inspector.locator('[data-setting=Background] .pe-summary').tap()
    await button('Choose background',inspector).waitFor()
    await title('Close panel').tap()
    await tool("Layers").tap()
    await title("Hide Lower gradient").tap()
    await done(layers)
    await board.locator('[data-layer="'+portrait.id+'"]').tap({position:{x:185,y:145}})
    await inspector.locator('.photo-adjustments').waitFor()
    await done(inspector)
    await hit.tap()
    assert.equal(await size.inputValue(),'173')
    await done(inspector)
    // The tall-phone split is deliberately not applied to short displays,
    // where a larger drawer is needed for its scrollable controls.
    for(const [width,height] of [[320,640],[360,740]]){
      await page.setViewportSize({width,height})
      await phone.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:3,mobile:true})
      await tool('Open inspector').tap()
      await size.waitFor()
      const rowRatio=await page.locator('.pe-work').evaluate(el=>{
        const [stage,drawer]=getComputedStyle(el).gridTemplateRows.split(' ').map(parseFloat)
        return stage/drawer
      })
      assert.ok(Math.abs(rowRatio-.8)<.03,'Short phone should keep room for editing; actual '+rowRatio)
      await size.scrollIntoViewIfNeeded()
      await size.tap()
      assert.equal(await size.inputValue(),'173')
      await done(inspector)
    }
    assert.deepEqual(errors,[])
    await page.close()
    console.log(theme,'text, layers, add, gestures, blank canvas and image tools passed')
  }
}finally{
  await browser.close()
}
