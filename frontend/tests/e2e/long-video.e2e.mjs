// Disposable local Ultimate preview only. Exercise the real server, editor,
// timeline, local save and MP4 preflight without encoding a 20-minute file.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { saveLocal } from '../helpers/save-local.mjs'

const origin='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1500,height:960},serviceWorkers:'block'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(25000)
const doc=createProject()
Object.assign(doc,{name:'Long format',videoProject:true,contentType:'video',format:'landscape'})
doc.pages=Array.from({length:150},(_,i)=>{
  const scene=blankPage()
  scene.en.title='Chapter '+(i+1)
  scene.layers=[{id:'title',kind:'text',field:'title',size:64,x:.1,y:.3,w:.8}]
  scene.duration=8
  scene.timing={...defaults,fps:30,keys:[]}
  return scene
})
doc.captions={burn:true,cues:[{start:1198600,end:1200000,text:'Final chapter'}]}
const api=origin+'/api/projects/'+doc.id
try {
  const saved=await page.request.put(api,{data:doc})
  assert.ok(saved.ok(),await saved.text())
  await page.goto(origin+'/#canvas')
  await page.locator('.sv-stage:visible [data-stage="video"]').click()
  const clips=page.locator('.pm-clip')
  await clips.last().waitFor()
  assert.equal(await clips.count(),150)
  await clips.last().click()
  assert.equal(await clips.last().getAttribute('aria-pressed'),'true')
  const ruler=page.getByRole('slider',{name:'Timeline playhead'})
  assert.equal(await ruler.getAttribute('aria-valuemax'),'36000')
  await saveLocal(page,false)
  const result=await (await page.request.get(api)).json()
  assert.equal(result.pages.length,150)
  assert.equal(result.pages.at(-1).id,doc.pages.at(-1).id)
  assert.deepEqual(result.captions,doc.captions)
  await page.getByRole('button',{name:'Export',exact:true}).click()
  await page.locator('.video-check strong').waitFor()
  assert.ok(await page.locator('.export-design').getByRole('button',{name:'Save MP4'}).isEnabled())
  assert.deepEqual(errors,[])
  console.log('150 scenes, 20 minutes, final scene selection, local save, captions and MP4 preflight passed.')
} catch(e){
  console.error(errors,(await page.locator('body').innerText()).slice(-620))
  throw e
} finally {await browser.close()}
