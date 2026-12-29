import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'

const out=process.env.STUDIO_RESULTS||'test-results/guided-video'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const desktop={width:1440,height:900}
const page=await browser.newPage({viewport:desktop,colorScheme:'dark',locale:'en-GB',reducedMotion:'no-preference'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(15000)
const button=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
const maker=page.locator('.lm-maker')
const clips=page.locator('.pm-clip')
const preview=maker.locator('.lm-preview canvas')
const slider=name=>maker.getByRole('slider',{name,exact:true})
const marked=slider('Marked slices')
const title=maker.getByRole('textbox',{name:'Heading',exact:true})
const text=maker.getByRole('textbox',{name:'Lesson text',exact:true})
const customTitle='Share the pizza'
const customBody='Count the slices on the plate. Which ones are marked?'
const edit=button('Edit lesson',page.locator('.lm-actions:visible'))
const explain=button('Explain',maker)
const steps=['ask','show','check']
async function shot(name){
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(350)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
}
async function showTopic(topic,name,control){
  const play=button('Play preview',maker)
  if(await play.isVisible())await play.click()
  await button(topic,maker).click()
  await slider(control).waitFor()
  assert.equal(await explain.getAttribute('aria-pressed'),'true')
  if(topic==='Fractions'){
    assert.equal(await slider('Equal slices').inputValue(),'8')
    await marked.press('ArrowRight')
    assert.equal(await marked.inputValue(),'4')
    await title.fill(customTitle)
    await text.fill(customBody)
  }
  // The diagrams unfold over six seconds. Capture the illustrated stage
  // after the values have appeared, before the loop restarts.
  await page.waitForTimeout(4250)
  await button('Pause preview',maker).click()
  await play.waitFor()
  assert.equal(await maker.getByRole('alert').count(),0)
  assert.equal(await preview.getAttribute('aria-label'),topic)
  const painted=await preview.evaluate(canvas=>{
    const {width:w,height:h}=canvas
    const pixels=canvas.getContext('2d').getImageData(0,Math.floor(.3*h),w,Math.floor(.4*h)).data
    for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]&&pixels[i+1]<180)return true
    return false
  })
  assert.ok(painted,topic+' should display an illustration')
  await shot(name)
  const still=await preview.evaluate(canvas=>[canvas.width,canvas.height,canvas.toDataURL('image/png')])
  assert.equal(Math.max(still[0],still[1]),900,'Pausing restores the detailed preview')
  await writeFile(out+'/'+name+'-scene.png',Buffer.from(still[2].split(',')[1],'base64'))
}
async function checkTimeline(){
  await clips.nth(2).waitFor()
  assert.equal(await clips.count(),3)
  assert.equal(await clips.nth(1).locator('.pm-scene-title').textContent(),customTitle)
  assert.equal(await page.getByRole('slider',{name:'Timeline playhead'}).getAttribute('aria-valuemax'),'540')
}
async function openExplanation(value){
  await clips.nth(1).click()
  await edit.click()
  await maker.getByText('Editing three scenes',{exact:true}).waitFor()
  assert.equal(await explain.getAttribute('aria-pressed'),'true')
  assert.equal(await marked.inputValue(),String(value))
  assert.equal(await title.inputValue(),customTitle)
  assert.equal(await text.inputValue(),customBody)
}
let project
async function checkSaved(value){
  if(!project){
    const [row]=await (await page.request.get(url+'/api/projects')).json()
    project=url+'/api/projects/'+row.id
  }
  const response=await page.request.get(project)
  assert.ok(response.ok())
  const {pages}=await response.json()
  assert.equal(pages.length,3,'The blank scene should be replaced')
  for(const [i,g] of pages.entries()){
    assert.deepEqual(g.timing.lesson,{topic:'fractions',step:steps[i],value,total:8})
    assert.equal(g.duration,6)
    for(const field of ['title','body'])assert.ok(g.layers.some(l=>l.kind==='text'&&l.field===field))
  }
  assert.equal(pages[1].en.title,customTitle)
  assert.equal(pages[1].en.body,customBody)
  assert.match(pages[2].en.body,new RegExp(value+' slices out of 8'))
  assert.match(pages[2].fr.body,new RegExp(value+' parts sur 8'))
  return pages.map(g=>g.id)
}
try{
  await page.goto(url+'/#videos')
  await button('Blank video',page.locator('.new-title')).click()
  await page.locator('.sv-modes [data-stage="video"]').click()
  await button('Animated lesson',page.locator('.pm-start-scene')).click()
  await maker.waitFor()
  await showTopic('Pendulum','01-pendulum','String length (cm)')
  await showTopic('Price & demand','02-market','Price')
  await showTopic('Cells & tissues','03-cells','Cells')
  await showTopic('Fractions','04-fractions','Marked slices')
  await page.setViewportSize({width:390,height:844})
  assert.ok(await maker.evaluate(el=>el.closest('dialog').scrollWidth<=el.closest('dialog').clientWidth+1))
  await shot('05-mobile')
  await page.setViewportSize(desktop)
  await button('Check',maker).click()
  assert.match(await text.inputValue(),/4 slices out of 8/)
  await explain.click()
  assert.equal(await title.inputValue(),customTitle)
  assert.ok(!(await maker.getByRole('checkbox',{name:'This scene only'}).isChecked()))
  await button('Add lesson',maker).click()
  await maker.waitFor({state:'hidden'})
  await checkTimeline()
  await saveLocal(page,false)
  const ids=await checkSaved(4)
  await openExplanation(4)
  await marked.press('ArrowRight')
  assert.equal(await marked.inputValue(),'5')
  await button('Check',maker).click()
  assert.match(await text.inputValue(),/5 slices out of 8/)
  await explain.click()
  assert.equal(await text.inputValue(),customBody)
  await button('Apply changes',maker).click()
  await maker.waitFor({state:'hidden'})
  await checkTimeline()
  await saveLocal(page,false)
  assert.deepEqual(await checkSaved(5),ids)
  // One history entry covers the complete three-scene edit.
  await button('Undo').click()
  await saveLocal(page,false)
  assert.deepEqual(await checkSaved(4),ids)
  await button('Redo').click()
  await saveLocal(page,false)
  assert.deepEqual(await checkSaved(5),ids)
  await page.reload()
  await checkTimeline()
  assert.deepEqual(await checkSaved(5),ids)
  await clips.nth(1).click()
  await page.getByRole('slider',{name:'Timeline playhead'}).press('PageUp')
  await shot('06-timeline')
  await openExplanation(5)
  await page.waitForTimeout(4250)
  await button('Pause preview',maker).click()
  await shot('07-reopened')
  assert.deepEqual(errors,[])
  console.log('Four lesson previews, three editable scenes, synced values, custom copy, undo, redo and reload passed')
}catch(error){
  await shot('failed')
  console.error(errors)
  throw error
}finally{await browser.close()}
