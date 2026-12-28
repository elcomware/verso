// The preview must move real pixels, not just the selection rectangle.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'
import { dragPhoto } from '../helpers/drag-photo.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1366,height:768}})
page.setDefaultTimeout(5500)
const errors = []
page.on('pageerror', e=>errors.push(e.message))
const project = createProject()
const rect = {id:'moving',kind:'box',x:.14,y:.26,w:.16,h:.10,angle:31,ink:'#9c4d2d'}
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
  const dx=(await canvas.boundingBox()).width*.32 // Axis-aligned displacement despite rotation.
  assert.equal(await painted(.22),true)
  for(const action of ['Escape','pointercancel','lostpointercapture','blur','commit']) {
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y,{steps:9})
    await frames()
    assert.ok((await canvas.evaluate(el=>el.width))<1080)
    const moved = await layer.boundingBox()
    const grips = await page.locator('.pe-board .grip-frame').boundingBox()
    assert.ok(Math.abs(moved.x-original.x-dx)<1.5)
    for (const axis of ['x','y','width','height'])
      assert.ok(Math.abs(moved[axis]-grips[axis])<1, 'Rotated grips drifted from the moving layer')
    assert.equal(await painted(.22),false)
    assert.equal(await painted(.54),true)
    if (action==='pointercancel') {
      const box = await canvas.boundingBox()
      await page.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2 - 3)
      await frames()
      assert.equal(await page.locator('.layer-surface .snap:visible').count(), 2)
      const centered = await layer.boundingBox()
      assert.ok(Math.abs(centered.x + centered.width / 2 - box.x - box.width / 2) < 1)
      assert.ok(Math.abs(centered.y + centered.height / 2 - box.y - box.height / 2) < 1)
    }
    if (action==='Escape') {
      await canvas.evaluate(el=>{
        const baseline = el.toDataURL()
        const ctx = el.getContext('2d')
        const copy = ctx.drawImage
        const fractions = []
        let resets = 0
        const changes = new MutationObserver(list => { resets += list.length })
        changes.observe(el,{attributeFilter:['width','height']})
        ctx.drawImage = function(...args) {
          copy.apply(this,args)
          fractions.push(args.length===9 ? args[3]*args[4]/(el.width*el.height) : 1)
        }
        window.finishProbe = () => {
          changes.disconnect()
          delete ctx.drawImage
          return {resets,fractions,same:el.toDataURL()===baseline}
        }
      })
      // A rotated rectangle needs its corners restored, even at fractional scale.
      await page.mouse.move(x+dx*.45,y+10,{steps:5})
      await frames()
      assert.equal(await painted(.54),false)
      await page.mouse.move(x+dx,y,{steps:5})
      await frames()
      const {resets,fractions,same}=await page.evaluate(()=>window.finishProbe())
      assert.equal(resets,0,'A drag resized the same backing store')
      assert.equal(same,true,'Restoring the rotated layer left stale pixels')
      assert.ok(fractions.length>=2 && fractions.every(f=>f>0 && f<.1),'Expected small dirty rectangles')
      console.log('Stage copies',fractions.length,'peak area',Math.max(...fractions).toFixed(3))
      await page.keyboard.press(action)
    }
    else if (action==='blur') await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    else if (action!=='commit') await layer.dispatchEvent(action,{pointerId:1,isPrimary:true})
    await page.mouse.up()
    await full()
    assert.equal(await page.locator('.layer-surface .snap:visible').count(), 0, action)
    assert.equal(await layer.evaluate(el => el.style.translate || ''), '', 'Preview offset survived ' + action)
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
  // Move a rotated object beneath a translucent layer. Check an overlap
  // and an untouched region, then return along the same path.
  await page.goto(base+'/#projects')
  const layered = createProject()
  layered.pages = Array.from({ length: 20 }, () => ({ ...blankPage(), layers: [
    rect, { id:'overlay', kind:'box', x:.44, y:.13, w:.27, h:.45, ink:'#0055ff', opacity:.55 },
  ] }))
  await page.locator('.ss-projects input[accept*=".json"]').setInputFiles({
    name:'layered.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(layered))
  })
  await full()
  const tiles = page.locator('.pe-tile canvas')
  const visibleTiles = () => tiles.evaluateAll(all => all.filter(c => c.dataset.rendered).length)
  await page.locator('.pe-tile canvas[data-rendered]').first().waitFor()
  assert.ok(await visibleTiles() < 20, 'off-screen pages retained backing stores')
  await tiles.last().scrollIntoViewIfNeeded()
  await page.waitForFunction(() => !![...document.querySelectorAll('.pe-tile canvas')].at(-1)?.dataset.rendered)
  assert.ok(await visibleTiles() < 20)
  const sample = () => canvas.evaluate(el => {
    const ctx = el.getContext('2d')
    return [.54, .67].map(x => [...ctx.getImageData(Math.round(el.width*x), Math.round(el.height*.31), 1, 1).data])
  })
  const from = await layer.boundingBox()
  const left = from.x + from.width / 2, top = from.y + from.height / 2
  const travel = (await canvas.boundingBox()).width * .32
  await page.mouse.move(left, top)
  await page.mouse.down()
  await page.mouse.move(left + travel * .25, top, {steps:3})
  await frames()
  const [plain, stationary] = await sample()
  for (let step = 0; step < 2; step++) {
    await page.mouse.move(left + travel, top, {steps:8})
    await frames()
    const [overlap, fixed] = await sample()
    assert.notDeepEqual(overlap, plain)
    assert.ok(Math.abs(overlap[0] - 156 * .45) < 3 && Math.abs(overlap[2] - 255 * .55 - 45 * .45) < 3)
    assert.deepEqual(fixed, stationary)
    await page.mouse.move(left + travel * .25, top, {steps:7})
    await frames()
    assert.deepEqual(await sample(), [plain, stationary])
  }
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await full()
  assert.equal(await painted(.22),true)
  assert.equal(await painted(.22),true)
  await dragPhoto(page,base)
  assert.deepEqual(errors,[])
  console.log('Real preview pixels, escape, cancel, lost capture, blur, full-size commit, single undo, redo, saved coordinates and deferred autosave passed.')
} finally {
  await browser.close()
}
