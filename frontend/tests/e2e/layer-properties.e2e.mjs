import {designFolds} from '../helpers/design-folds.mjs'
// Run on a disposable profile, recording the actual saved layer and exported pixels.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import {saveLocal} from '../helpers/save-local.mjs'

const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const p=await browser.newPage({viewport:{width:1520,height:980}})
p.setDefaultTimeout(16000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const panel=p.locator('.vf-inspect')
const top=p.locator('.sv-band')
const button=(name,root=p)=>root.getByRole('button',{name,exact:true})
const click=(name,root)=>button(name,root).click()
const tab=name=>click(name,panel.locator('.ss-tabs'))
const setting=name=>panel.getByLabel(name,{exact:true})
const prop=name=>click(name,panel)
const value=async(name,v)=>{
  const field=setting(name)
  await field.fill(String(v))
  await field.press('Enter')
}
const canvas=p.locator('.pe-board canvas').first()
const frame=async()=>{
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForTimeout(450)
  return canvas.evaluate(c=>c.toDataURL())
}
const project=async()=>{
  const [summary]=await (await p.request.get(base+'/api/projects')).json()
  return (await p.request.get(base+'/api/projects/'+summary.id)).json()
}
try {
  await p.goto(base+'/#create')
  await click('Blank post')
  await p.locator('.sv-modes [data-stage="design"]').click()
  await canvas.waitFor()
  await designFolds(p,'Content')
  const headline=p.locator('.pe-board .hit[data-layer="title"]')
  await headline.and(p.getByTitle('Add a headline',{exact:true})).waitFor()
  assert.equal(await headline.textContent(),'','The hint must be separate from artwork')
  assert.equal(await setting('Selected text').inputValue(),'')
  assert.equal(await panel.locator('.ss-initials').count(),0)
  const topBefore=await headline.evaluate(el=>el.style.top)
  await headline.click()
  await headline.locator('.direct-copy').waitFor()
  await p.keyboard.insertText('Open market')
  await p.keyboard.press('Control+Enter')
  assert.equal(await setting('Selected text').inputValue(),'Open market')
  assert.equal(await headline.evaluate(el=>el.style.top),topBefore,'Headline moved on first input')
  assert.equal(await headline.getAttribute('data-text-prompt'),null)
  await setting('Layer name').fill('Event name')
  const row=p.locator('[data-outline-path="item-title"]')
  assert.equal(await row.innerText(),'Open market')
  assert.equal(await row.getAttribute('data-hint'),'Event name · Open market')
  await click('Shapes',top)
  await click('Rectangle',p.locator('.sv-gallery'))
  await click('Edit colours',p.locator('.ss-context'))
  await panel.locator('.ss-paint-expanded').waitFor()
  await click('Object settings',p.locator('.ss-context'))
  await setting('Corner radius').waitFor()
  assert.equal(await panel.locator('.ss-paint-expanded').count(),0,'Settings must replace the colour picker')
  await tab('Layout')
  await designFolds(p,'Position', 'Dimensions')
  await prop('Lock proportions')
  await prop('Resize limits')
  const w=Number(await setting('Width').inputValue())
  await value('Max width',w+40)
  await value('Width',w+120)
  assert.equal(Number(await setting('Width').inputValue()),w+40)
  await click('Gradient and texture',p.locator('.ss-context'))
  await prop('Add gradient')
  await prop('Texture · Grid')
  await value('Gradient angle',32)
  await designFolds(p,'Border', 'Shadow', 'Blending & visibility')
  await prop('Dashed')
  await prop('Medium')
  await setting('Blend mode').selectOption('multiply')
  await prop('Reset · Shadow')
  assert.equal(await button('None',panel).getAttribute('aria-pressed'),'true')
  await prop('Large')
  await tab('Motion')
  await panel.locator('summary[aria-label="Visibility window"]').click()
  await setting('Entrance').selectOption('pop')
  await value('Entrance delay',0.3)
  await click('Elements',top)
  await p.locator('.sv-gallery .ve-grid button').first().click()
  await tab('Appearance')
  await designFolds(p,'Border & corners', 'Shadow')
  await value('Frame corners',15)
  await prop('Dotted border')
  await prop('Small')
  await tab('Content')
  await designFolds(p,'Layer details')
  await panel.locator('.vf-source summary[aria-label="Callouts"]').click()
  await panel.getByRole('button',{name:'Brackets',exact:true}).click()
  await saveLocal(p)
  const doc=await project()
  const [rect,vector]=doc.pages[0].layers.slice(-2)
  assert.ok(rect.lockRatio && rect.gradientInk && rect.limits.maxW)
  assert.deepEqual([rect.gradientAngle,rect.texture,rect.shadow,rect.strokeStyle,rect.blendMode,rect.entrance,rect.entranceDelay],
    [32,'grid','large','dashed','multiply','pop',300])
  assert.deepEqual([vector.elementId,vector.frameRadius,vector.frameStyle,vector.shadow],[2,15,'dotted','small'])
  const before=await frame()
  await p.reload()
  await canvas.waitFor()
  await p.waitForFunction(()=>document.querySelector('.pe-board canvas')?.width===1080)
  assert.equal((await frame())===before,true,'saved frame differs on reload')
  await click('Export')
  await p.locator('.types button').first().click()
  const ready=p.waitForEvent('download')
  await click('Save PNG')
  const data=await readFile(await (await ready).path())
  const pixels=await p.evaluate(async encoded=>{
    const img=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),v=>v.charCodeAt(0))]))
    const c=new OffscreenCanvas(img.width,img.height).getContext('2d')
    c.drawImage(img,0,0)
    const board=document.querySelector('.pe-board canvas')
    if(board.width!==img.width||board.height!==img.height)return 1
    const screen=board.getContext('2d').getImageData(0,0,img.width,img.height).data
    const output=c.getImageData(0,0,img.width,img.height).data
    let count=0
    // The default export includes the Verso badge at bottom right. Neither
    // of our styled layers touches that corner. Compare the rest exactly.
    for(let i=0;i<screen.length;i++){
      const px=Math.floor(i/4)
      if(px%img.width>=img.width*.84 && Math.floor(px/img.width)>=img.height*.92)continue
      if(screen[i]!==output[i])count++
    }
    return count/screen.length
  },data.toString('base64'))
  assert.ok(pixels===0,'PNG differed from the restored artwork by '+pixels)
  await click('Shapes',top)
  await click('Line',p.locator('.sv-gallery'))
  await designFolds(p,'Dimensions', 'Position', 'Line')
  const lineFrame=()=>Promise.all(['Height','Y','Line thickness'].map(name=>setting(name).inputValue()))
  const original=await lineFrame()
  await prop('Start · Dot')
  await prop('End · Arrow')
  await value('Line thickness',12)
  assert.ok(Number(await setting('Height').inputValue())>Number(original[0]))
  await prop('Reset · Line')
  assert.deepEqual(await lineFrame(),original)
  assert.deepEqual(errors,[])
  console.log('Styled objects, reset, vector replacement, reload and PNG comparison passed.',pixels)
}finally{await browser.close()}
