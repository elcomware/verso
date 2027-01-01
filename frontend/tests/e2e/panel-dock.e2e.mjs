import {thinGrip} from '../helpers/resize-grips.mjs'
// Move the real side panels, then keep editing the same saved poster.
// Run with bash packaging/checks/acceptance.sh panel-dock.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/panel-dock'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,locale:'en-GB'})
page.setDefaultTimeout(9500)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const works=page.locator('.pe-work:visible')
const roleNames={outline:'Move pages and layers',inspector:'Move inspector'}
const handle=role=>works.getByRole('button',{name:roleNames[role],exact:true})
const panel=role=>works.locator(role==='outline'?':scope > :is(.pe-layers,.pm-bin)':':scope > :is(.sv-inspector,.pe-inspect,.pm-options)')
const grip=role=>works.locator(':scope > .ss-grip-'+role)
const stage=id=>page.locator('.sv-modes [data-stage="'+id+'"]')
const menu=page.locator('dialog.sv-panel-options[open]')
const shot=name=>page.screenshot({path:out+'/'+name+'.png',caret:'hide',animations:'disabled'})
const settle=()=>page.evaluate(async()=>{
  await document.fonts.ready
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
})
const near=(v,target,detail)=>assert.ok(Math.abs(v-target)<=2,detail+' expected '+target+', got '+v)
async function size(width,height){
  await page.setViewportSize({width,height})
  await settle()
}
async function at(role,slot){
  const h=handle(role),p=panel(role)
  await h.waitFor()
  await p.waitFor()
  await settle()
  for(const el of [h,p,grip(role)])assert.equal(await el.getAttribute('data-panel-slot'),slot,role+' placement')
  const [work,box,bar]=await Promise.all([works.boundingBox(),p.boundingBox(),h.boundingBox()])
  assert.ok(box.width>220&&box.height>65,role+' usable panel')
  assert.ok(bar.y>=work.y-1&&bar.y+bar.height<=work.y+work.height+1,role+' reachable handle')
  assert.ok(box.x>=work.x-1&&box.x+box.width<=work.x+work.width+1,role+' horizontal bounds')
  assert.ok(box.y>=work.y-1&&box.y+box.height<=work.y+work.height+1,role+' vertical bounds')
  if(slot==='left')near(box.x,work.x,role+' left edge')
  if(slot==='right')near(box.x+box.width,work.x+work.width,role+' right edge')
  const hit=await h.evaluate(el=>{
    const b=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  })
  assert.ok(hit,role+' handle covered')
  if(slot!=='float'&&await p.getAttribute('data-inline-dock')==='true'&&(await page.viewportSize()).width>=1120){
    assert.ok(bar.width<=26&&Math.abs(box.y-work.y)<=1,role+' uses shared inline pane docking')
    const heading=await p.locator('[data-panel-heading=true]').first().boundingBox()
    assert.ok(heading&&heading.y<=bar.y+bar.height+8,role+' docking grip is in actual header row')
    const controls=await p.locator('[data-panel-heading=true]').first().locator('button,select,input').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>0).map(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}}))
    assert.ok(controls.every(r=>r.right<=bar.x+.5||r.left>=bar.x+bar.width-.5||r.bottom<=bar.y||r.top>=bar.y+bar.height),role+' inline docking must not cover controls')
  }

  await thinGrip(grip(role),slot!=='float')
  return {x:bar.x-work.x,y:bar.y-work.y,width:box.width}
}
async function docked(reverse=false){
  await at('outline',reverse?'right':'left')
  await at('inspector',reverse?'left':'right')
  const [left,right]=await Promise.all([panel(reverse?'inspector':'outline').boundingBox(),panel(reverse?'outline':'inspector').boundingBox()])
  assert.ok(right.x-left.x-left.width>360,'both panels leave space for the canvas')
}
async function drag(role,destination,cancel=false){
  const h=handle(role),work=await works.boundingBox(),bar=await h.boundingBox()
  const surface=await panel(role).boundingBox()
  const inline=bar.width<=26&&surface.width>bar.width+1
  const ox=inline?bar.x-surface.x:0,oy=inline?bar.y-surface.y:0
  const x=typeof destination==='string'?work.x+(destination==='left'?12:work.width-12):work.x+destination.x+ox+bar.width/2
  const y=work.y+(destination.y??45)+oy+bar.height/2
  await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2)
  await page.mouse.down()
  await page.mouse.move(x,y,{steps:6})
  await settle()
  if(typeof destination==='string')assert.equal(await h.getAttribute('data-snap'),destination)
  if(cancel)await page.keyboard.press('Escape')
  await page.mouse.up()
  await settle()
  assert.equal(await menu.count(),0,'dragging should not open panel options')
}
async function option(role,name,keyboard=false){
  const h=handle(role)
  if(keyboard)await h.press('Enter')
  else await h.click()
  await menu.waitFor()
  await menu.getByRole('button',{name,exact:true}).click()
  await menu.waitFor({state:'hidden'})
}
async function resize(role,dx){
  await thinGrip(grip(role))
  const before=await panel(role).boundingBox(),r=await grip(role).boundingBox()
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
  await page.mouse.down()
  await page.mouse.move(r.x+r.width/2+dx,r.y+r.height/2,{steps:5})
  await page.mouse.up()
  await settle()
  const sign=await panel(role).getAttribute('data-panel-slot')==='right'?-1:1
  near((await panel(role).boundingBox()).width,before.width+dx*sign,role+' resize')
}
async function floating(role,target){
  const b=await at(role,'float')
  near(b.x,target.x,role+' x')
  near(b.y,target.y,role+' y')
  if(target.width)near(b.width,target.width,role+' width')
  return b
}
try{
  await page.goto(url+'/#posters')
  await page.locator('.new-title').getByRole('button',{name:'Blank poster',exact:true}).click()
  await stage('write').click()
  const title=page.getByRole('textbox',{name:'Headline',exact:true})
  await title.fill('The atlas of small discoveries')
  await saveLocal(page)
  await docked()
  await shot('default')
  await resize('outline',36)
  await resize('inspector',-24)
  await grip('outline').press('Enter')
  await grip('inspector').press('Enter')
  const a={x:162,y:42},b={x:900,y:56}
  await drag('outline',a)
  await floating('outline',a)
  await drag('inspector',b)
  await floating('inspector',b)
  await drag('outline',{x:400,y:99},true)
  await floating('outline',a)
  await handle('outline').press('Shift+ArrowRight')
  await handle('outline').press('ArrowDown')
  await resize('outline',32)
  const left=await floating('outline',{x:a.x+60,y:a.y+16})
  const right=await floating('inspector',b)
  await handle('outline').press('Enter')
  await menu.waitFor()
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  await floating('outline',left)
  await shot('floating')
  for(const id of ['design','video','publish','write']){
    await stage(id).click()
    await page.locator('.sv-modes [data-stage="'+id+'"][aria-current=step]').waitFor()
    await floating('outline',left)
    await floating('inspector',right)
  }
  await page.reload()
  await title.waitFor()
  assert.equal(await title.innerText(),'The atlas of small discoveries')
  await floating('outline',left)
  await floating('inspector',right)
  await size(1101,560)
  await at('outline','float')
  await at('inspector','float')
  await size(390,844)
  assert.equal(await page.locator('.sv-panel-handle:visible').count(),0)
  await stage('design').tap()
  await size(1440,900)
  await floating('outline',left)
  await floating('inspector',right)
  await handle('inspector').press('Home')
  await docked()
  await drag('outline','right')
  await docked(true)
  await resize('outline',-20)
  await resize('inspector',20)
  await shot('swapped')
  await drag('inspector','right')
  await docked()
  await drag('inspector','left')
  await docked(true)
  await drag('outline','left')
  await docked()
  await option('outline','Dock right')
  await docked(true)
  await option('outline','Dock left',true)
  await docked()
  await option('inspector','Float panel')
  await at('inspector','float')
  await option('inspector','Reset panel positions')
  await docked()
  for(const [mode,outline,inspector] of [['design',249,290],['video',245,282]]){
    await stage(mode).click()
    await docked()
    for(const [role,expected] of [['outline',outline],['inspector',inspector]]){
      await grip(role).press('End')
      await option(role,'Float panel')
      const corner=works.locator('.sv-panel-corner[data-dock-role="'+role+'"]')
      await corner.press('Enter')
      assert.equal(await grip(role).getAttribute('aria-valuenow'),String(expected),'Floating and docked reset use the same stage-specific default')
      await option(role,'Reset panel positions')
      await docked()
    }
  }
  await stage('write').click()
  assert.equal(await title.innerText(),'The atlas of small discoveries')
  assert.deepEqual(errors,[])
  console.log('Both panels drag, snap, swap and resize. Keyboard, cancellation, menus, four stages, saved poster, reload and phone recovery passed.')
}catch(error){
  await shot('failure')
  console.error(errors)
  throw error
}finally{await browser.close()}
