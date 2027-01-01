// Verify that the workspace preference survives changing editors without
// obstructing modes, panel controls or the compact mobile toolbar.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { createProject } from '../../src/features/projects/model.ts'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/stage-dock'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true})
page.setDefaultTimeout(9000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const dock=page.locator('.sv-stage:visible')
const handle=dock.locator('.sv-grab')
const labels=dock.locator('.sv-labels')
const stage=id=>dock.locator('[data-stage="'+id+'"]')
const settle=()=>page.evaluate(async()=>{
  await document.fonts.ready
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
})
const capture=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
async function size(width,height){
  await page.setViewportSize({width,height})
  await settle()
}
async function check(id,mode) {
  await dock.locator('[data-stage="'+id+'"][aria-current=step]').waitFor()
  await settle()
  const phone=['row','split'].includes(mode)
  assert.equal(await handle.isVisible(),!phone)
  assert.equal(await labels.isVisible(),!phone)
  if(phone)assert.ok(await stage(id).evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>0))
  if(!['row','split'].includes(mode))assert.equal(await dock.getAttribute('data-dock'),mode)
  const bad=await dock.evaluate((el,mode)=>{
    const r=el.getBoundingClientRect()
    const ribbon=el.closest('.sv-workspace').querySelector('.sv-ribbon').getBoundingClientRect()
    const bad=[]
    if(innerWidth>1100){
      const work=el.closest('.sv-workspace').querySelector('.pe-work')
      const box=selectors=>work.querySelector(':scope > :is('+selectors+')')?.getBoundingClientRect()
      const properties=box('.pe-inspect,.pm-options,.sv-inspector,#wr-properties')
      const canvas=box('.pe-centre,.pm-monitor,.sv-papers,.ar-story')
      const outline=box('.pe-layers,.pm-bin,.sv-outline,.wr-outline')
      if(!canvas?.width||!properties?.width||!outline?.width||
          outline.right>canvas.left+1||properties.left<canvas.right-1)bad.push('panel order')
    }
    if(r.x<0||r.y<0||r.right>innerWidth+1||r.bottom>innerHeight+1)bad.push('outside viewport')
    if(mode==='left'){
      const owner=el.closest('.ar-window,.sv-workspace')
      const bounds=owner.getBoundingClientRect()
      const heading=owner.querySelector('.ar-top,.pe-head').getBoundingClientRect()
      const modes=[...el.querySelectorAll('.sv-modes button[data-stage]')].map(b=>b.getBoundingClientRect())
      if(r.x!==bounds.left||r.right>ribbon.left+1||Math.abs(r.top-heading.bottom)>1)bad.push('left alignment')
      if(r.height<bounds.bottom-heading.bottom-2||r.height<=r.width*3||
          !modes.every((box,i)=>!i||(Math.abs(box.x-modes[0].x)<2&&box.top>modes[i-1].top)))
        bad.push('Expected a full-height vertical stage rail in every desktop workspace')
    }
    if(mode==='split'&&Math.abs(r.right-ribbon.left)>1)bad.push('split alignment')
    if(mode==='row'&&(r.bottom>ribbon.top+1||r.width<ribbon.width-1))bad.push('row alignment')
    for(const b of el.querySelectorAll('button')){
      const rect=b.getBoundingClientRect()
      if(!rect.width||!rect.height)continue
      if(!b.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))||
        b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1)bad.push(b.title)
    }
    return bad
  },mode)
  assert.deepEqual(bad,[],id+' '+mode+' '+JSON.stringify(bad))
}
async function move(x,y,release=true) {
  const r=await handle.boundingBox()
  const origin=await dock.boundingBox()
  await page.mouse.move(r.x+10,r.y+10)
  await page.mouse.down()
  await page.mouse.move(x+r.x-origin.x+10,y+r.y-origin.y+10,{steps:8})
  if(release)await page.mouse.up()
  await settle()
}
async function near(x,y) {
  const r=await dock.boundingBox()
  assert.ok(Math.abs(r.x-x)<7&&Math.abs(r.y-y)<7,JSON.stringify({r,x,y}))
}
try {
  const project=createProject()
  assert.ok((await page.request.put(url+'/api/projects/'+project.id,{data:project})).ok())
  await page.goto(url+'/#projects')
  await page.locator('.ws-project .ws-designs .ws-open').first().click()
  await check('design','left')
  await capture('design')
  const expanded=(await dock.boundingBox()).width
  await dock.getByRole('button',{name:'Hide tool labels'}).click()
  await check('design','left')
  assert.ok((await dock.boundingBox()).width<expanded)
  assert.equal(await stage('write').getAttribute('aria-label'),'Write')
  const hint=page.getByRole('tooltip').filter({hasText:'Write'})
  await stage('write').hover()
  await hint.waitFor()
  await page.mouse.move(0,0)
  await hint.waitFor({state:'hidden'})
  await handle.focus()
  await page.keyboard.press('Tab')
  await hint.waitFor()
  await page.keyboard.press('Escape')
  await hint.waitFor({state:'hidden'})
  await capture('icons')
  await move(410,165)
  await check('design','float')
  await near(410,165)
  await handle.press('Shift+ArrowRight')
  await handle.press('ArrowDown')
  await near(474,181)
  await move(700,267,false)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await near(474,181)
  await capture('floating')
  await size(1101,520)
  await check('design','float')
  await labels.click()
  await check('design','float')
  await labels.click()
  await size(1440,900)
  await near(474,181)
  const turn=()=>dock.locator('.sv-turn').click()
  await turn()
  await check('design','float')
  const row=await dock.boundingBox()
  assert.ok(row.width>row.height*4)
  await capture('horizontal')
  for(const id of ['write','video','publish','design']){
    assert.equal(await dock.getAttribute('data-axis'),'row')
    await stage(id).click()
    await check(id,'float')
    await near(474,181)
  }
  await move(1400,760)
  await size(1024,650)
  await check('design','float')
  await size(390,844)
  await check('design','row')
  await stage('video').tap()
  for(const [w,h] of [[568,320],[915,412]]){
    await size(w,h)
    await check('video','split')
    const clips=await page.locator('.sv-ribbon .sv-mini-name:visible').evaluateAll(labels=>labels.map(label=>{
      const r=label.getBoundingClientRect(),band=label.closest('.sv-band').getBoundingClientRect()
      return r.bottom<=band.bottom+1&&r.top>=band.top-1&&label.clientWidth>=label.scrollWidth-1
    }))
    assert.deepEqual(clips,[true,true,true,true,true,true])
  }
  await size(390,844)
  await stage('write').tap()
  await check('write','row')
  await size(915,412)
  await check('write','row')
  await size(1440,900)
  await check('write','float')
  assert.equal(await labels.getAttribute('aria-label'),'Show tool labels')
  await labels.click()
  await turn()
  await check('write','float')
  const column=await dock.boundingBox()
  assert.ok(column.height>column.width*3)
  await capture('vertical')
  await move(2,180)
  await check('write','left')
  await handle.press('Enter')
  await page.locator('[data-layout-command=column]').click()
  await check('write','float')
  await handle.press('Home')
  await check('write','left')
  await page.emulateMedia({colorScheme:'dark'})
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
  for(const id of ['design','write','video','publish']){
    await stage(id).click()
    for(const [w,h] of [[811,520],[1024,650],[1101,740],[1366,768]]) {
      await size(w,h)
      await check(id,'left')
      if(w===1024)await capture(id+'-laptop')
    }
  }
  await labels.click()
  await move(485,120)
  await page.reload()
  await dock.waitFor()
  await check('publish','float')
  await near(485,120)
  assert.equal(await labels.getAttribute('aria-label'),'Show tool labels')
  await labels.click()
  await handle.click()
  await page.locator('[data-layout-command=left]').click()
  await check('publish','left')
  await page.goto(url+'/#books')
  await page.getByRole('button',{name:'New book',exact:true}).click()
  await check('write','left')
  await stage('write').hover()
  await page.locator('dialog[open]').getByRole('tooltip').filter({hasText:'Write'}).waitFor()
  await move(240,215)
  await stage('design').click()
  await check('design','float')
  await near(240,215)
  await handle.press('Home')
  await check('design','left')
  await capture('book')
  assert.deepEqual(errors,[])
  console.log('Dock, label preference, hover and focus hints, pointer release, Escape, keyboard, stage and reload persistence, viewport recovery and book workspace passed.')
} catch(e) {
  await capture('failure')
  throw e
} finally {
  await browser.close()
}
