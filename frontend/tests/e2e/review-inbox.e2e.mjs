// Private manual queue, synthetic silent clip, no connected providers.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/review-inbox'
await mkdir(out,{recursive:true})
const clip = out + '/inbox.mp4'
execFileSync('ffmpeg',['-y','-loglevel','error','-f','lavfi','-i','testsrc2=size=360x240:rate=25:duration=4','-an','-c:v','libx264','-threads','2',clip])
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1280,height:800},hasTouch:true})
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', e=>errors.push(e.message))
const get = async path => (await page.request.get(base+'/api/'+path)).json()
const click = (name,root=page) => root.getByRole('button',{name,exact:true}).click()
const dialog = page.getByRole('dialog',{name:'Review inbox'})
const touch = await page.context().newCDPSession(page)
async function swipe(sign) {
  const {x,y,width,height}=await dialog.locator('.ri-stage').boundingBox()
  const point = f=>[{x:x+width*f,y:y+height/2}]
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(sign<0?0.8:0.2)})
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(sign<0?0.2:0.8)})
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
}
try {
  await page.goto(base+'/#motion')
  await click('Write a title')
  await page.getByLabel('Scene text',{exact:true}).fill('Atelier photo')
  await click('Video settings')
  await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
  await openVideoGroups(page, 'Clip timing')
  await page.getByLabel('Trim start',{exact:true}).waitFor()
  await saveLocal(page)
  const [summary] = await get('projects')
  const key = 'projects/'+summary.id
  const doc = await get(key)
  assert.equal(doc.pages.length,2)
  const start = Math.round(1000*doc.pages[0].duration)
  const cues = text => ({burn:false,cues:[{start,end:start+3000,text}]})
  doc.captions=cues('Open for enrolment')
  doc.captionsFr=cues('Inscriptions ouvertes')
  doc.name='Atelier photo'
  const write = await page.request.put(base+'/api/'+key,{data:doc})
  assert.ok(write.ok(),await write.text())
  const source=await get(key)
  const image=await page.locator('.pm-screen canvas').evaluate(c=>c.toDataURL('image/jpeg'))
  const row=await page.request.post(base+'/api/deliveries',{data:{
    id:'privateproof',project:doc.name,channel:'linkedin',caption:'Workshop',alt:'Film cover',image,auto:false,
    review:{projectId:doc.id,pageId:doc.pages[0].id,revision:source.revision,audience:'public'}
  }})
  assert.ok(row.ok(),await row.text())
  assert.equal((await get('deliveries'))[0].status,'awaiting')
  await page.goto(base+'/#planner')
  await page.reload()
  await page.setViewportSize({width:390,height:844})
  await click('Review inbox')
  await dialog.getByText('Due',{exact:true}).waitFor()
  await dialog.getByText(doc.name,{exact:true}).click()
  const rendered = (i,lang) => dialog.locator('canvas[data-page="'+doc.pages[i].id+'"][data-language="'+lang+'"]').waitFor()
  await rendered(0,'en')
  await swipe(-1)
  await rendered(1,'en')
  await dialog.getByText('Open for enrolment').waitFor()
  await click('Play preview',dialog)
  await page.waitForFunction(n=>Number(document.querySelector('.ri-stage canvas')?.dataset.frame)>n,start/1000*30+3)
  await click('Pause',dialog)
  await click('FR',dialog)
  await rendered(1,'fr')
  await dialog.getByText('Inscriptions ouvertes').waitFor()
  for (const [width,height] of [[390,844],[320,640],[800,380],[768,1024],[1440,900]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'width '+width)
    if (height === 380) assert.ok((await dialog.locator(".ri-row").last().boundingBox()).y + 44 <= height)
    await page.screenshot({path:out+'/review-'+width+'.png'})
  }
  await page.setViewportSize({width:390,height:844})
  await swipe(1)
  await rendered(0,'fr')
  await dialog.locator('.ri-stage').press('ArrowRight')
  await rendered(1,'fr')
  assert.deepEqual(await get(key),source)
  const newer=await page.request.put(base+'/api/'+key,{data:{...source,name:'Changed offline'}})
  assert.ok(newer.ok())
  await page.evaluate(()=>window.dispatchEvent(new Event('studio:queuechange')))
  await dialog.getByText('This request has changed.').waitFor()
  assert.equal(await dialog.locator('canvas').count(),0)
  assert.equal((await get('deliveries'))[0].status,'held')
  assert.deepEqual(errors,[])
  console.log('Due review, touch swipes, keyboard, captioned MP4 playback, read-only EN/FR and stale revision removal passed.')
} catch(e) {
  console.log((await page.locator('body').innerText()).slice(-510),errors)
  await page.screenshot({path:out+'/failed.png'})
  throw e
} finally {await browser.close()}
