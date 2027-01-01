import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'

const out=process.env.STUDIO_RESULTS||'test-results/video-modes'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'dark',locale:'en-GB'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(12000)
const clip=page.locator('.pm-clip')
const button=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
const inspector=page.locator('.pm-options')
const stage=page.locator('.stage3d-controls')
const attr=(label)=>stage.getByRole('combobox',{name:label,exact:true})
async function shot(name){
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(550)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
}
async function choose(mode){
  const size=await clip.count()
  const before=await page.locator('.pm-ruler').getAttribute('aria-valuenow')
  const tab=page.locator('.vm-modes [data-mode="'+mode+'"]')
  await tab.click()
  assert.equal(await tab.getAttribute('aria-pressed'),'true')
  assert.equal(await clip.count(),size)
  assert.equal(await page.locator('.pm-ruler').getAttribute('aria-valuenow'),before)
  if(mode!=='edit')await page.locator('.pv-device:not([data-state="checking"])').waitFor()
}
try{
  await page.goto(url+'/#videos')
  await button('Blank video',page.locator('.new-title')).click()
  await page.locator('.sv-modes [data-stage="video"]').click()
  await page.locator('.vm-modes').waitFor()
  assert.equal(await clip.count(),1)
  await choose('3d')
  await shot('start')
  await button('Two characters',inspector).click()
  await stage.waitFor()
  await stage.getByLabel(/Quick direction/).selectOption('present')
  assert.equal(await attr('Character 1').inputValue(),'maya')
  assert.equal(await attr('Character 2').inputValue(),'leo')
  assert.equal(await attr('Lip sync').inputValue(),'pip')
  assert.equal(await clip.count(),1)
  // Both visible lists must include the actors, not a plain paper tile.
  await page.waitForFunction(()=>['.pm-clip canvas','.ss-scene-thumb canvas'].every(selector=>{
    const canvas=document.querySelector(selector)
    if(!canvas?.dataset.rendered || !canvas.width)return false
    const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
    return pixels.some((value,index)=>index%4===0&&value>pixels[index+2]+60)
  }))
  await shot('duo')
  await page.locator('.pv-device').click()
  await page.getByText('Minimum',{exact:true}).waitFor()
  await shot('device')
  await button('Continue',page.locator('.pv-device-body')).click()
  await button('Voiceover').click()
  const wav=out+'/Welcome.wav'
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','flite=text=Welcome to the studio. This is Maya speaking.:voice=slt','-ar','48000','-y',wav])
  await page.getByLabel('Import audio file',{exact:true}).setInputFiles(wav)
  await page.getByLabel(/I own this recording/).check()
  await button('Save to My audio').click()
  await page.getByText('Remove from My audio').waitFor()
  await choose('3d')
  await button('Match Voiceover',stage).click()
  await stage.getByText(/Match again after editing/).waitFor()
  await shot('voice')
  await attr('Camera').selectOption('pip')
  await choose('edit')
  await shot('edit')
  await choose('3d')
  await attr('Camera').selectOption('pair')
  await choose('doodle')
  await button('Draw an illustration',inspector).click()
  const gallery=page.locator('.pm-draw-gallery')
  await gallery.getByRole('searchbox').fill('moon')
  await gallery.getByRole('button',{name:/Crater moon/i}).first().click()
  const quick=page.getByRole('group',{name:'Quick effects'})
  await button('Place by hand',quick).click()
  await shot('doodle')
  await choose('animate')
  await button('Pop',quick).click()
  assert.equal(await button('Pop',quick).getAttribute('aria-pressed'),'true')
  await shot('animate')
  await choose('3d')
  assert.equal(await attr('Character 1').inputValue(),'maya')
  await saveLocal(page,false)
  await page.reload()
  await page.locator('.pm-root').waitFor()
  await choose('3d')
  await openVideoGroups(page,'3D stage')
  assert.equal(await attr('Character 2').inputValue(),'leo')
  assert.equal(await attr('Lip sync').inputValue(),'pip')
  await stage.getByText(/Match again after editing/).waitFor()
  await choose('animate')
  assert.equal(await button('Pop',quick).getAttribute('aria-pressed'),'true')
  await page.setViewportSize({width:390,height:844})
  await shot('mobile')
  await page.setViewportSize({width:320,height:640})
  await page.locator('.vm-modes [data-mode="3d"]').click()
  await stage.waitFor()
  await shot('drawer')
  await button('Done',inspector).click()
  assert.equal(await page.locator('.vm-band').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  await page.setViewportSize({width:1440,height:900})
  await choose('animate')
  await button('Add element',inspector).click()
  await gallery.getByRole('searchbox').fill('teacher')
  await gallery.getByRole('button',{name:/Teacher with pencil/i}).first().click()
  await button('Rise',quick).waitFor()
  assert.equal(await button('Rise',quick).getAttribute('aria-pressed'),'true')
  await choose('edit')
  await button('Browse sample clips').click()
  await button('Add Crossing clip').click()
  await clip.nth(1).waitFor()
  await choose('3d')
  await button('Solo presenter',inspector).click()
  await clip.nth(2).waitFor()
  await stage.getByLabel(/Quick direction/).selectOption('greet')
  await page.getByRole('slider',{name:'Timeline playhead'}).press('PageUp')
  await shot('presenter')
  // The wave extends left of the head. At a 9:16 crop, the left edge
  // must show the cool studio backdrop throughout the raised arm area.
  const hand=await page.locator('.pm-screen canvas').evaluate(canvas=>{
    const {width:w,height:h}=canvas
    const data=canvas.getContext('2d').getImageData(0,0,w,h).data
    let left=w, handPixels=0
    for(let y=Math.floor(.12*h);y<.58*h;y++)for(let x=0;x<.34*w;x++){
      const pos=4*(y*w+x)
      if(data[pos]>data[pos+2]+45){left=Math.min(x,left);handPixels++}
    }
    return {edge:left/w,portion:handPixels/(w*h)}
  })
  assert.ok(hand.portion>.0001&&hand.edge>.035,'The wave should be visible inside the portrait crop')
  await saveLocal(page,false)
  const [row]=await (await page.request.get(url+'/api/projects')).json()
  const doc=await (await page.request.get(url+'/api/projects/'+row.id)).json()
  assert.ok(doc.pages[0].timing.stage.speechCurve.length>5)
  assert.ok(doc.pages[1].timing.source.asset)
  assert.equal(doc.pages[2].timing.stage.pipModel,'maya')
  assert.equal(doc.pages[2].timing.stage.pip,'wave')

  await choose('animate')
  // Simulate loss of the drawing context for a local capability check.
  // Existing editor surfaces are untouched and a successful retry recovers.
  await page.evaluate(()=>{
    const original=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(!this.isConnected&&this.width===640&&this.height===360&&type==='2d'){
        HTMLCanvasElement.prototype.getContext=original
        return null
      }
      return original.call(this,type,...args)
    }
  })
  await page.locator('.pv-device').click()
  await button('Test again',page.locator('.pv-device-body')).click()
  await page.locator('.pv-device[data-state="unavailable"]').waitFor()
  await page.locator('.pv-device-body').getByText('Minimum',{exact:true}).waitFor()
  await shot('unavailable')
  await button('Test again',page.locator('.pv-device-body')).click()
  await page.locator('.pv-device:is([data-state="ready"],[data-state="slow"])').waitFor()
  await button('Continue',page.locator('.pv-device-body')).click()
  assert.equal(await clip.count(),3)
  const free=await browser.newPage({viewport:{width:1280,height:780},colorScheme:'light'})
  free.setDefaultTimeout(10000)
  free.on('pageerror',e=>errors.push(e.message))
  await free.route('**/api/billing**',r=>r.fulfill({json:{tier:'free',configured:true,sandbox:true,activated:false}}))
  await free.goto(url+'/#videos')
  await button('Blank video',free.locator('.new-title')).click()
  await free.locator('.sv-modes [data-stage="video"]').click()
  const modes=free.locator('.vm-modes')
  for(const key of ['doodle','3d']){
    await modes.locator('[data-mode="'+key+'"]').click()
    const plan=free.locator('dialog.sv-plan-lock')
    await plan.waitFor()
    assert.match(await plan.locator('#locked-reason').innerText(),/Ultimate/)
    await button('Go back',plan).click()
    assert.equal(await modes.locator('[aria-pressed="true"]').getAttribute('data-mode'),'edit')
  }
  await modes.locator('[data-mode="animate"]').click()
  await free.locator('.pm-root[data-video-mode="animate"]').waitFor()
  await free.screenshot({path:out+'/free.png',animations:'disabled'})
  await free.close()
  assert.deepEqual(errors,[])
  console.log('Shared timeline, character controls, mode presets, save and reload passed')
}catch(e){
  await shot('failed')
  console.log(errors)
  throw e
}finally{await browser.close()}
