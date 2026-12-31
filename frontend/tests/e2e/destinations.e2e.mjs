import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, {recursive:true})
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({ viewport:{width:360,height:806}, hasTouch:true })
const at = s => page.locator(s)
const button = name => page.getByRole('button',{name,exact:true}).first()
const tool = name => page.getByTitle(name,{exact:true}).first()
const trigger = at('.platform-trigger')
const platform = page.getByLabel('Design platform',{exact:true})
const pick = size => at('.platform-settings [data-size="'+size+'"]')
const apply = () => at('.platform-settings footer button').tap()
const errors = []
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(5000)
async function saved() {
  await saveLocal(page)
  const [p] = await (await page.request.get(base+'/api/projects')).json()
  return (await page.request.get(base+'/api/projects/'+p.id)).json()
}
async function visible(el) {
  await el.waitFor()
  const problem = await el.evaluate(node => {
    const {x,y,width,height,right,bottom} = node.getBoundingClientRect()
    const hit = document.elementFromPoint(x+width/2,y+height/2)
    if(x < -1 || y < -1 || right > innerWidth+1 || bottom > innerHeight+1 || !node.contains(hit))
      return {x,y,width,height,hit:hit?.tagName,name:node.className}
  })
  assert.equal(problem,undefined)
}
async function clearOf(panel,board='.pe-board') {
  await at(panel).first().waitFor()
  await page.waitForTimeout(180)
  const a = await at(board).first().boundingBox()
  const b = await at(panel).first().boundingBox()
  const {width,height} = page.viewportSize()
  assert.ok(a && b && a.width>35 && a.height>30 && a.y>=-1 && a.x>=-1 &&
    a.x+a.width<=width+1 && a.y+a.height<=height+1 &&
    (a.x+a.width <= b.x+1 || a.y+a.height <= b.y+1 || a.x>=b.x+b.width-1 || a.y>=b.y+b.height-1),
    JSON.stringify({width,height,board,panel,a,b}))
}
const shot = name => page.screenshot({path:out+'/'+name+'.png'})
const dimensions = (w,h) => page.waitForFunction(([w,h])=>{
  const c=document.querySelector('.pe-board canvas')
  return c && c.width===w && c.height===h
},[w,h])
async function video() {
  await button('Video editor').tap()
  await at('.pm-screen canvas').waitFor()
  await visible(trigger)
  await trigger.tap()
}
async function linkedIn() {
  await trigger.tap()
  assert.equal(await platform.inputValue(),'YouTube')
  await platform.selectOption('LinkedIn')
  await pick('wide').tap()
  await dimensions(1200,630)
}
try {
  const seed=createProject()
  seed.pages.push(blankPage(),blankPage())
  assert.ok((await page.request.put(base+'/api/projects/'+seed.id,{data:seed})).ok())
  await page.goto(base+'/#projects')
  await page.locator('.ws-project .ws-open').first().tap()
  await at('.pe-board canvas[width="1080"]').waitFor()
  const before = await saved()
  assert.ok(before.pages.length>1)
  await trigger.tap()
  assert.equal(await platform.locator('option').count(),13)
  await platform.selectOption('TikTok')
  await pick('story').tap()
  await apply()
  await dimensions(1080,1920)
  await button('Video editor').tap()
  await at('.pm-screen canvas').waitFor()
  const tiktok = await saved()
  assert.equal(tiktok.platform,'TikTok')
  await trigger.tap()
  assert.equal(await platform.inputValue(),'TikTok')
  await platform.selectOption('YouTube')
  assert.equal(await pick('story').getAttribute('aria-pressed'),'true')
  assert.match(await pick('story').innerText(),/Shorts/)
  await clearOf('.tool-sheet','.pm-screen>div')
  await shot('shorts')
  await apply()
  assert.match(await trigger.getAttribute('aria-label'),/YouTube/)
  await button('Back to canvas').tap()
  await dimensions(1080,1920)
  const youtube = await saved()
  assert.equal(youtube.platform,'YouTube')
  assert.deepEqual(youtube.pages,tiktok.pages)
  await page.reload()
  await dimensions(1080,1920)
  assert.match(await trigger.getAttribute('aria-label'),/YouTube/)
  for(const [width,height] of [[320,640],[360,806],[806,360],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080],[2560,1440]]) {
    console.log(width,height)
    await page.setViewportSize({width,height})
    await page.waitForTimeout(200)
    await visible(trigger)
    await linkedIn()
    await clearOf('.tool-sheet')
    await visible(at('.platform-settings footer button'))
    await shot(width+'-destination')
    await button('Close tools').tap()
    await dimensions(1080,1920)
    assert.match(await trigger.getAttribute('aria-label'),/YouTube/)
    if(width<=1024) {
      if(await tool('Inspector').isVisible()) {
        await tool('Inspector').tap()
        await clearOf('.pe-inspect')
        await tool('Close inspector').tap()
      }
      if(await button('Layers').isVisible() && !(await at('.pe-layers').isVisible())) {
        await button('Layers').tap()
        await clearOf('.pe-layers')
        await tool('Collapse panel').tap()
      }
    }
    await video()
    await platform.selectOption('Instagram')
    await clearOf('.tool-sheet','.pm-screen>div')
    if(width<=360){
      const preview=await at('.pm-screen canvas').boundingBox()
      assert.ok(preview.width>=90&&preview.height>=160, JSON.stringify({width,height,preview}))
      await shot(width+'-video-destination')
    }
    await visible(at('.platform-settings footer button'))
    await button('Close tools').tap()
    await button('Back to canvas').tap()
    await dimensions(1080,1920)
  }
  assert.deepEqual((await saved()).pages, youtube.pages)
  await linkedIn()
  await apply()
  await dimensions(1200,630)
  await tool('Undo').click()
  await dimensions(1080,1920)
  assert.match(await trigger.getAttribute('aria-label'),/YouTube/)
  await tool('Redo').click()
  await dimensions(1200,630)
  const last = await saved()
  assert.equal(last.platform,'LinkedIn')
  assert.deepEqual(last.pages.map(p=>p.id),before.pages.map(p=>p.id))
  assert.deepEqual(await (await page.request.get(base+'/api/deliveries')).json()||[],[])
  assert.deepEqual(errors,[])
  console.log('Destination, reflow, cancellation, persistence, video, undo and adaptive panels passed')
} catch(e) {
  await shot('failed')
  throw e
} finally {
  await browser.close()
}
