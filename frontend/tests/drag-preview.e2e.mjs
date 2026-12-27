// The preview must move real pixels, not just the selection rectangle.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { blankPage, createProject } from '../src/model.ts'
import { saveLocal } from './save-local.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1366,height:768}})
page.setDefaultTimeout(5500)
const errors = []
page.on('pageerror', e=>errors.push(e.message))
const project = createProject()
const rect = {id:'moving',kind:'box',x:.14,y:.26,w:.16,h:.10,ink:'#9c4d2d'}
project.pages = [{ ...blankPage(), layers:[rect] }]
const layer = page.locator('.pe-board [data-layer="moving"]')
const canvas = page.locator('.pe-board canvas').first()
async function full() {
  await page.locator('.pe-board canvas[width="1080"][height="1350"]').first().waitFor()
}
async function painted(x) {
  return canvas.evaluate((el,x)=>{
    const pixel=el.getContext('2d').getImageData(Math.round(el.width*x),Math.round(el.height*.31),1,1).data
    return pixel[0]===156 && pixel[1]===77 && pixel[2]===45
  },x)
}
const frames = ()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
try {
  await page.goto(base+'/#projects')
  await page.locator('.ss-projects input[accept*=".json"]').setInputFiles({
    name:'moving.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(project))
  })
  await full()
  const original=await layer.boundingBox()
  const x=original.x+original.width/2, y=original.y+original.height/2
  const dx=original.width*2
  assert.equal(await painted(.22),true)
  for(const action of ['Escape','pointercancel','lostpointercapture','blur','commit']) {
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y,{steps:9})
    await frames()
    assert.ok((await canvas.evaluate(el=>el.width))<1080)
    assert.ok(Math.abs((await layer.boundingBox()).x-original.x-dx)<1.5)
    assert.equal(await painted(.22),false)
    assert.equal(await painted(.54),true)
    if (action==='Escape') await page.keyboard.press(action)
    else if (action==='blur') await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    else if (action!=='commit') await layer.dispatchEvent(action,{pointerId:1,isPrimary:true})
    await page.mouse.up()
    await full()
    assert.equal(await painted(.22),action!=='commit',action)
    assert.equal(await painted(.54),action==='commit',action)
  }
  await page.keyboard.press('Control+z')
  await frames()
  assert.equal(await painted(.22),true)
  await page.keyboard.press('Control+Shift+z')
  await frames()
  assert.equal(await painted(.54),true)
  await saveLocal(page)
  const items = await (await page.request.get(base+'/api/projects')).json()
  const stored = await (await page.request.get(base+'/api/projects/'+items[0].id)).json()
  assert.ok(Math.abs(stored.pages[0].layers[0].x-.46)<.005)
  // Let the debounce expire with an older edit pending and a new preview
  // still live. Cancellation must preserve and save the last committed pose.
  const writes = []
  const put = r=>r.method()==='PUT' && r.url().includes('/api/projects/')
  page.on('request',r=>{if(put(r)) writes.push(r.postDataJSON())})
  await page.keyboard.press('Control+z')
  await frames()
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y,{steps:5})
  await page.waitForTimeout(870)
  assert.equal(await painted(.54),true)
  assert.equal(writes.length,0,'Autosave blocked a live drag')
  const saved = page.waitForResponse(r=>put(r.request()) && r.ok())
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await saved
  await full()
  assert.equal(writes.length,1)
  const reopened=await (await page.request.get(base+'/api/projects/'+items[0].id)).json()
  assert.ok(Math.abs(reopened.pages[0].layers[0].x-.14)<.005)
  assert.equal(await painted(.22),true)
  assert.deepEqual(errors,[])
  console.log('Real preview pixels, escape, cancel, lost capture, blur, full-size commit, single undo, redo, saved coordinates and deferred autosave passed.')
} finally {
  await browser.close()
}
