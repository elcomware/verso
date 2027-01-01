import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {build} from 'esbuild'
import {createProject,blankPage} from '../../src/features/projects/model.ts'
import {mkdir} from 'node:fs/promises'
import {reviewPhone,reviewShot} from '../helpers/review-shot.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const pause=(page,ms=260)=>page.waitForTimeout(ms)
async function verticalSteps(scope,minimum=1) {
  const stacks=await scope.locator('.numeric-step-stack').evaluateAll(nodes=>nodes
    .filter(node=>node.getClientRects().length).map(node=>{
      const up=node.querySelector('.num-increase'),down=node.querySelector('.num-decrease')
      const box=n=>{const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y,top:r.top,bottom:r.bottom,width:r.width,height:r.height}}
      return {up:box(up),down:box(down),parent:box(node),label:up.getAttribute('aria-label')}
    }))
  assert.ok(stacks.length>=minimum,'Actual adjustment stacks exist')
  for(const {up,down,parent,label} of stacks){
    assert.ok(Math.abs(up.x-down.x)<=.5,label+' shares a vertical centre line')
    assert.ok(up.bottom<=down.top+.5&&up.y<down.y,label+' places Increase above Decrease without overlap')
    assert.ok(up.width>=28-.5&&down.width>=28-.5&&up.height>=16&&down.height>=16,label+' retains independent hit areas')
    assert.ok(up.top>=parent.top-.5&&down.bottom<=parent.bottom+.5,label+' remains within its step column')
  }
  return stacks.map(stack=>stack.label)
}
async function pressHold(page,button,ms=800,release=true){
  await button.scrollIntoViewIfNeeded()
  const r=await button.boundingBox()
  assert.ok(r&&r.width>10&&r.height>10)
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
  await page.mouse.down()
  await pause(page,ms)
  if(release)await page.mouse.up()
}
try{
  // Render the actual shared components in isolation so release, cancellation
  // and unmount can be tested deterministically independent of network saves.
  const bundle=await build({stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`
    import {createRoot} from 'react-dom/client'
    import {useState} from 'react'
    import {Num} from './src/ui/NumberField'
    import {StepControl} from './src/ui/StepControl'
    import {PolicyContext,policy} from './src/app/Policy'
    const root=createRoot(document.body)
    window.changes=[]
    function App(){
      const [n,set]=useState(50)
      const [slider,adjust]=useState(50)
      const [show,visible]=useState(true)
      window.hide=()=>visible(false)
      return <PolicyContext.Provider value={policy('Ultimate')}>
        {show&&<Num text="Test value" value={n} min={0} max={100} change={x=>{window.changes.push(x);set(x)}}/>}
        <StepControl name="Test slider" min={0} max={100} value={slider} change={adjust}>
          <input type="range" aria-label="Test slider" min={0} max={100} value={slider} onChange={e=>adjust(+e.target.value)}/>
        </StepControl>
      </PolicyContext.Provider>
    }
    root.render(<App/>)
  `},bundle:true,jsx:'automatic',write:false,outdir:'memory'})
  const harness=await browser.newPage()
  await harness.setContent('<style>button{width:40px;height:40px}button svg{width:20px;height:20px}</style><body></body>')
  for(const file of bundle.outputFiles){
    if(file.path.endsWith('.css'))await harness.addStyleTag({content:file.text})
    else await harness.addScriptTag({content:file.text})
  }
  const field=harness.getByRole('spinbutton',{name:'Test value'})
  const inc=harness.getByRole('button',{name:'Increase test value',exact:true})
  const dec=harness.getByRole('button',{name:'Decrease test value',exact:true})
  await inc.waitFor()
  await verticalSteps(harness,2)
  await inc.click()
  assert.equal(await field.inputValue(),'51','a pointer click changes exactly once')
  await pressHold(harness,inc)
  const held=Number(await field.inputValue())
  assert.ok(held>=54,'held adjustment should repeat beyond the first step')
  await pause(harness,400)
  assert.equal(Number(await field.inputValue()),held,'release stops all ticks')
  await field.fill('99');await field.press('Enter')
  await pressHold(harness,inc)
  assert.equal(await field.inputValue(),'100')
  assert.ok(await inc.isDisabled())
  await pause(harness)
  assert.equal(await field.inputValue(),'100')
  await dec.focus();await dec.press('Enter')
  assert.equal(await field.inputValue(),'99')
  await field.press('Shift+ArrowDown')
  assert.equal(await field.inputValue(),'89')
  await pressHold(harness,dec,550,false)
  await harness.evaluate(()=>window.dispatchEvent(new Event('blur')))
  const onBlur=await field.inputValue()
  await pause(harness,400);await harness.mouse.up()
  assert.equal(await field.inputValue(),onBlur,'window blur cancels repeat')
  await pressHold(harness,dec,550,false)
  await dec.dispatchEvent('lostpointercapture')
  const onLost=await field.inputValue()
  await pause(harness,400);await harness.mouse.up()
  assert.equal(await field.inputValue(),onLost,'lost capture cancels repeat')
  await harness.evaluate(()=>document.addEventListener('pointerdown',e=>window.lastPointer=e.pointerId,{once:true,capture:true}))
  await pressHold(harness,dec,550,false)
  await harness.evaluate(()=>window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:window.lastPointer})))
  const onCancel=await field.inputValue()
  await pause(harness,400);await harness.mouse.up()
  assert.equal(await field.inputValue(),onCancel,'pointer cancellation stops repeat')
  await pressHold(harness,dec,550,false)
  await harness.evaluate(()=>window.hide())
  const changes=await harness.evaluate(()=>window.changes.length)
  await pause(harness,400);await harness.mouse.up()
  assert.equal(await harness.evaluate(()=>window.changes.length),changes,'unmount cancels repeat')
  const range=harness.getByRole('slider',{name:'Test slider'})
  await pressHold(harness,harness.getByRole('button',{name:'Increase test slider',exact:true}))
  const sliderValue=Number(await range.inputValue())
  assert.ok(sliderValue>=53)
  await pause(harness,400)
  assert.equal(Number(await range.inputValue()),sliderValue)
  await harness.close()
  console.log('Shared numeric controls: hold, release, boundary, keyboard, blur, lost capture, unmount passed')

  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,hasTouch:true,colorScheme:theme,serviceWorkers:'block'})
    page.setDefaultTimeout(12000)
    const errors=[];page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const layer={id:'numeric-text',kind:'text',name:'Numeric sample',en:'Adjust continuously',fr:'Ajuster en continu',x:.12,y:.26,w:.7,size:64,leading:1.2,tracking:0,opacity:.55}
    const doc={...createProject(),name:'Numeric adjustments '+theme,contentType:'poster',format:'portrait',pages:[{...blankPage(),layers:[layer]}]}
    assert.ok((await page.request.put(root+'/api/projects/'+doc.id,{data:doc})).ok())
    await page.goto(root+'/#projects')
    await page.locator('.ws-open').filter({hasText:doc.name}).click()
    await page.locator('.pe-board canvas').first().waitFor()
    // The actual outline intentionally displays the current translated text,
    // not the underlying layer name. Select by its stable saved identity.
    const outline=page.locator('[data-outline-path="item-'+layer.id+'"]')
    await outline.waitFor()
    assert.equal(await outline.getAttribute('title'),'Select '+layer.en)
    await outline.click()
    assert.equal(await page.locator('.pe-board .hit.picked').getAttribute('data-layer'),layer.id)
    const inspector=page.locator('.pe-inspect.vf-inspect'),typography=inspector.locator('[data-setting=Typography]')
    const size=typography.getByRole('spinbutton',{name:'Layer type size',exact:true})
    await size.waitFor()
    const up=typography.getByRole('button',{name:'Increase layer type size',exact:true})
    const down=typography.getByRole('button',{name:'Decrease layer type size',exact:true})
    assert.equal(await up.locator('svg.lucide-chevron-up').count(),1)
    assert.equal(await down.locator('svg.lucide-chevron-down').count(),1)
    await verticalSteps(inspector,4)
    const saved=async check=>{
      await page.keyboard.press('Control+s')
      for(let i=0;i<100;i++){
        const p=await (await page.request.get(root+'/api/projects/'+doc.id)).json()
        const l=p.pages[0].layers.find(x=>x.id===layer.id)
        if(check(l))return l
        await pause(page,100)
      }
      throw Error('Expected actual saved numeric adjustment')
    }
    const from=Number(await size.inputValue())
    await up.click()
    assert.equal(Number(await size.inputValue()),from+1)
    await pressHold(page,up)
    const grown=Number(await size.inputValue())
    assert.ok(grown>=from+4)
    await pause(page,400)
    assert.equal(Number(await size.inputValue()),grown)
    await saved(l=>l.size===grown)
    await page.locator('.pe-head').getByTitle('Undo',{exact:true}).click()
    assert.equal(Number(await size.inputValue()),from+1,'One hold is one undoable gesture')
    await saved(l=>l.size===from+1)
    await page.locator('.pe-head').getByTitle('Redo',{exact:true}).click()
    await saved(l=>l.size===grown)
    assert.equal(Number(await size.inputValue()),grown)
    const leading=typography.getByRole('spinbutton',{name:'Line height',exact:true})
    await pressHold(page,typography.getByRole('button',{name:'Increase line height',exact:true}))
    const lh=Number(await leading.inputValue())
    assert.ok(lh>=123)
    await saved(l=>Math.abs(l.leading-lh/100)<.0001)
    const tracking=typography.getByRole('spinbutton',{name:'Tracking',exact:true})
    await pressHold(page,typography.getByRole('button',{name:'Decrease tracking',exact:true}))
    const tr=Number(await tracking.inputValue())
    assert.ok(tr<=-.3)
    await saved(l=>Math.abs(l.tracking-tr)<.0001)
    const opacity=inspector.locator('.vf-fill').getByRole('spinbutton',{name:'Opacity',exact:true})
    await opacity.fill('99');await opacity.press('Enter')
    await pressHold(page,inspector.locator('.vf-fill').getByRole('button',{name:'Increase opacity',exact:true}))
    assert.equal(await opacity.inputValue(),'100')
    await saved(l=>l.opacity===1||l.opacity===undefined)
    await pause(page,400)
    assert.equal(await opacity.inputValue(),'100')
    const toolbar=page.locator('.pe-text-tools').filter({has:page.getByRole('spinbutton',{name:'Font size',exact:true})}).first()
    await verticalSteps(toolbar)
    const font=toolbar.getByRole('spinbutton',{name:'Font size',exact:true})
    await font.fill('72');await font.press('Enter')
    await saved(l=>l.size===72)
    await font.press('Shift+ArrowUp')
    await saved(l=>l.size===82)
    const fontUp=toolbar.getByRole('button',{name:'Increase size',exact:true})
    assert.equal(await fontUp.getAttribute('data-access'),'action.canvas.increase_size')
    await pressHold(page,fontUp)
    const final=Number(await font.inputValue())
    assert.ok(final>=85)
    await saved(l=>l.size===final)
    assert.equal(await page.locator('.hit.picked').getAttribute('data-layer'),layer.id)
    await page.locator('.toast').waitFor({state:'hidden'})
    await reviewShot(page,{path:out+'/numeric-inspector-'+theme+'.png',animations:'disabled'})
    await reviewPhone(page)
    // Existing phone inspector opens the same real selected layer.
    if(!await inspector.isVisible())await page.getByTitle('Open inspector',{exact:true}).first().tap()
    await size.waitFor()
    // Phone deliberately renders Style without the desktop-only TypeFill.
    // Check every actual type adjustment rather than count an absent field.
    const phoneStacks=await verticalSteps(typography,3)
    for(const label of ['Increase layer type size','Increase line height','Increase tracking'])
      assert.ok(phoneStacks.includes(label),label+' is present and vertically stacked on phone')
    const previous=Number(await size.inputValue())
    await up.tap()
    await saved(l=>l.size===previous+1)
    const touch=await page.context().newCDPSession(page)
    await up.scrollIntoViewIfNeeded()
    const box=await up.boundingBox()
    const point={x:box.x+box.width/2,y:box.y+box.height/2}
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
    await pause(page,800)
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    const touched=Number(await size.inputValue())
    assert.ok(touched>=previous+4,'a physical phone hold repeats')
    await pause(page,400)
    assert.equal(Number(await size.inputValue()),touched)
    await saved(l=>l.size===touched)
    // The phone opacity control is the genuine range slider under Effects,
    // not the desktop numeric Fill field; exercise its actual saved value.
    await inspector.getByRole('button',{name:'Effects',exact:true}).tap()
    const visibility=inspector.locator('[data-setting=Visibility]')
    const disclosure=visibility.locator('.pe-summary')
    if(await disclosure.getAttribute('aria-expanded')!=='true')await disclosure.tap()
    const phoneOpacity=visibility.getByRole('slider',{name:'Layer opacity',exact:true})
    await phoneOpacity.waitFor()
    assert.equal(await phoneOpacity.inputValue(),'100')
    await phoneOpacity.focus()
    await phoneOpacity.press('ArrowLeft')
    assert.equal(await phoneOpacity.inputValue(),'99')
    await saved(l=>Math.abs((l.opacity??1)-.99)<.0001)
    assert.equal(await page.locator('.hit.picked').getAttribute('data-layer'),layer.id)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
