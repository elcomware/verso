import {chromium} from 'playwright'
import {createProject,blankPage} from '../../src/features/projects/model.ts'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {reviewPhone,reviewShot} from '../helpers/review-shot.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT, out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,locale:'en-GB',hasTouch:true,serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
  const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
  const title=name=>page.getByTitle(name,{exact:true}).first()
  const board=page.locator('.pe-board'),canvas=board.locator('.artboard > canvas'),selected=board.locator('.hit.picked')
  const shot=async n=>{
    await page.locator('.toast').waitFor({state:'hidden'})
    await page.evaluate(()=>document.fonts.ready)
    await page.mouse.move(1,1)
    await reviewShot(page,{path:out+'/'+n+'-'+theme+'.png',animations:'disabled'})
  }
  const geometry=()=>selected.evaluate(el=>['left','top','width','height'].map(k=>parseFloat(el.style[k])))
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const box=async()=>{
    const summary=page.locator('[data-setting="Text box"] .pe-summary')
    if(await summary.getAttribute('aria-expanded')==='false')await summary.click()
  }
  // Preserve the explicit authored fixed widths; the user can convert a
  // genuine existing layer to Auto without changing its artwork or type size.
  await page.goto(base+'/#create')
  await btn('Official projects').click()
  await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
  const [res]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),btn('Use starter').click()])
  assert.ok(res.ok())
  const {id:coastalId}=await res.json()
  const read=async id=>(await page.request.get(base+'/api/projects/'+id)).json()
  const saved=async(id,check)=>{
    await page.keyboard.press('Control+s')
    for(let i=0;i<120;i++){
      const p=await read(id)
      if(check(p.pages[0]))return p.pages[0]
      await page.waitForTimeout(100)
    }
    throw Error('Expected actual saved geometry')
  }
  await board.locator('canvas').first().waitFor()
  const coastal=(await read(coastalId)).pages[0]
  const word=coastal.layers.find(l=>l.en==='Coastal')
  await title('Select Coastal').click()
  const old=await geometry()
  await shot('coastal-fixed')
  await box()
  await title('Auto width').click()
  const tight=await saved(coastalId,p=>p.layers.find(l=>l.id===word.id).w===undefined)
  const auto=await geometry()
  assert.ok(auto[2]<old[2]*.65)
  assert.equal(tight.layers.find(l=>l.id===word.id).size,word.size)
  assert.deepEqual(tight.layers.filter(l=>l.id!==word.id),coastal.layers.filter(l=>l.id!==word.id))
  const displayedSize=page.locator('.pe-text-tools input[aria-label="Font size"]:visible').first()
  assert.ok(await displayedSize.evaluate(input=>{
    const style=getComputedStyle(input),c=document.createElement('canvas').getContext('2d')
    c.font=style.font
    const available=input.clientWidth-parseFloat(style.paddingLeft||'0')-parseFloat(style.paddingRight||'0')
    return c.measureText(input.value).width<=available+.5
  }),'Complete three-digit font size must remain visible in the compact vertical stepper')
  await shot('coastal-auto')

  // A genuine empty editable design lets us compare rendered glyph pixels
  // against the exact actual selection bounds, independent of any photograph.
  const doc={...createProject(),name:'Text box measurement '+theme,contentType:'poster',format:'portrait',
    pages:[{...blankPage(),fill:'#FAF9F6',layers:[{id:'hidden-logo',kind:'brand',name:'Logo',hidden:true}]}]}
  assert.ok((await page.request.put(base+'/api/projects/'+doc.id,{data:doc})).ok())
  await page.goto(base+'/#projects')
  await page.locator('.ws-open').filter({hasText:doc.name}).click()
  await canvas.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForFunction(()=>document.querySelector('.artboard > canvas')?.getContext('2d').getImageData(0,0,1,1).data[3]===255)
  await canvas.evaluate(c=>{window.__blankPixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data})
  const measure=async()=>{
    await settle()
    return canvas.evaluate(c=>{
      const before=window.__blankPixels,after=c.getContext('2d').getImageData(0,0,c.width,c.height).data
      let x0=c.width,y0=c.height,x1=-1,y1=-1
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
        const i=(y*c.width+x)*4
        if(Math.max(Math.abs(after[i]-before[i]),Math.abs(after[i+1]-before[i+1]),Math.abs(after[i+2]-before[i+2]))>32){
          x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
        }
      }
      return {x:x0,y:y0,w:x1-x0+1,h:y1-y0+1}
    })
  }
  const edit=async text=>{
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(text)
    await page.keyboard.press('Control+Enter')
    await board.locator('.direct-copy').waitFor({state:'detached'})
  }
  const latest=p=>p.layers.at(-1)
  const save=check=>saved(doc.id,p=>check(latest(p))).then(latest)
  const undo=async check=>{await title('Undo').click();return save(check)}
  const drag=async (node,dx,dy)=>{
    const r=await node.boundingBox()
    assert.ok(r)
    const x=r.x+r.width/2,y=r.y+r.height/2
    await page.mouse.move(x,y);await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:8});await page.mouse.up()
  }
  const handle=dir=>board.locator('.grip-frame [data-grip='+dir+']')
  await title('Text').click()
  await edit('Lomé')
  const initial=await save(l=>l.en==='Lomé')
  const fitted=await geometry(), ink=await measure()
  await shot('new-text-tight')
  assert.equal(initial.w,undefined,'New free text should hug the actual measured line')
  assert.ok(ink.w>20&&fitted[2]>=ink.w-2&&fitted[2]-ink.w<=18,
    'Text frame '+fitted[2]+' vs actual rendered glyphs '+ink.w)
  assert.ok(fitted[0]<=ink.x+2&&fitted[0]+fitted[2]>=ink.x+ink.w-2)
  // Ordinary side grip changes the box width without changing type size or ink.
  await drag(handle('e'),45,0)
  const wide=await save(l=>l.w!==undefined)
  const enlarged=await geometry()
  assert.equal(wide.size,initial.size)
  assert.equal(wide.tracking,initial.tracking)
  assert.ok(enlarged[2]>fitted[2]+50&&Math.abs(enlarged[0]-fitted[0])<1)
  assert.deepEqual(await measure(),ink)
  await shot('new-text-width-drag')
  await drag(selected,40,-35)
  const moved=await save(l=>l.x!==wide.x&&l.y!==wide.y)
  assert.equal(moved.w,wide.w)
  assert.equal(moved.size,wide.size)
  const movedInk=await measure()
  assert.ok(movedInk.x>ink.x+30&&movedInk.y<ink.y-30)
  await undo(l=>l.x===wide.x&&l.y===wide.y)
  await undo(l=>l.w===undefined)
  assert.deepEqual(await geometry(),fitted)
  // Multiline auto fits the longest explicit line; setting a narrow fixed
  // width wraps instead of shrinking the rendered type.
  await selected.dblclick()
  await edit('Lomé\nWindow')
  const multi=await save(l=>l.en==='Lomé\nWindow')
  const multiline=await geometry(), wideInk=await measure()
  assert.ok(multiline[3]>fitted[3]*1.8)
  assert.ok(wideInk.w>ink.w&&multiline[2]-wideInk.w<=18)
  await shot('new-text-multiline')
  await selected.dblclick()
  await edit('Lomé Window')
  const line=await save(l=>l.en==='Lomé Window')
  const lineFrame=await geometry()
  const scale=(await canvas.boundingBox()).width/1080
  await drag(handle('e'),-lineFrame[2]*scale*.50,0)
  const wrapped=await save(l=>l.w!==undefined)
  assert.equal(wrapped.size,line.size)
  assert.ok((await geometry())[3]>lineFrame[3]*1.8)
  await shot('new-text-wrapped')
  await undo(l=>l.w===undefined)
  // Auto alignment follows true anchor, and Fixed freezes that exact box.
  const align=page.getByLabel('Text alignment',{exact:true})
  await align.selectOption('center')
  await save(l=>l.align==='center')
  const centred=await geometry()
  assert.ok(Math.abs(centred[0]+centred[2]/2-540)<1)
  await align.selectOption('right')
  await save(l=>l.align==='right')
  const right=await geometry()
  assert.ok(Math.abs(right[0]+right[2]-1080)<1)
  await align.selectOption('center')
  await save(l=>l.align==='center')
  await box()
  await title('Fixed width').click()
  await save(l=>l.w!==undefined)
  assert.deepEqual(await geometry(),centred)
  await title('Auto width').click()
  const phoneStart=await save(l=>l.w===undefined)
  // Physical phone touch drag on the actual side handle.
  await reviewPhone(page)
  await settle()
  const rect=await handle('e').boundingBox()
  assert.ok(rect&&rect.width>=20)
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+4*i,y}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  const phoneWidth=await save(l=>l.w!==undefined)
  assert.equal(phoneWidth.size,phoneStart.size)
  assert.ok(await board.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1))
  await shot('new-text-phone-drag')
  await undo(l=>l.w===undefined)
  assert.deepEqual(errors,[])
  console.log(theme,'Coastal old/auto:',old,auto,'glyph width',ink.w,'frame width',fitted[2], 'side, move, multiline, wrap, alignment, phone verified')
  await page.close()
}
}finally{await browser.close()}
