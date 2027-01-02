import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
// Original local diagnostic speech, not a provider or a prerecorded voice.
const voice=out+'/spoken.wav'
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','flite=text=Mom and Bob. Please open the window.:voice=slt','-ar','48000',voice])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
  page.setDefaultTimeout(20000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
  await page.goto(base+'/#videos')
  await btn('Blank video',page.locator('.new-title')).click()
  await page.locator('.vm-modes [data-mode="3d"]').click()
  await page.locator('.pv-device:not([data-state="checking"])').waitFor()
  await btn('Two characters',page.locator('.pm-options')).click()
  const stage=page.locator('.stage3d-controls')
  await stage.getByLabel(/Quick direction/).selectOption('present')
  await page.getByLabel('Camera',{exact:true}).selectOption('pair')
  await page.getByLabel('Lip sync',{exact:true}).selectOption('nori')
  await btn('Voiceover').click()
  await page.getByLabel('Import audio file',{exact:true}).setInputFiles(voice)
  await page.getByLabel(/I own this recording/).check()
  await page.locator('.vm-modes [data-mode="edit"]').click()
  await page.locator('.vm-modes [data-mode="3d"]').click()
  await stage.waitFor()
  await btn('Match Voiceover',stage).click()
  await stage.getByText(/Match again after editing/).waitFor()
  await saveLocal(page,false)
  const id=await page.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
  const read=async()=> (await(await page.request.get(base+'/api/projects/'+id)).json()).pages[0].timing.stage
  const saved=await read()
  assert.equal(saved.speaker,'nori')
  assert.ok(saved.speechCurve.length>10&&saved.speechArticulation.length===saved.speechCurve.length)
  assert.ok(new Set(saved.speechArticulation).size>=3,'Actual recorded speech produces multiple articulation states')
  const playhead=page.getByRole('slider',{name:'Timeline playhead'})
  await playhead.press('Home')
  const canvas=page.locator('.pm-screen canvas[data-project]')
  const start=await canvas.evaluate(c=>c.toDataURL())
  await btn('Play').click()
  await page.waitForFunction(previous=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==previous,start)
  await btn('Pause').click()
  await page.screenshot({path:out+'/3d-speech-'+theme+'.png',animations:'disabled'})
  await page.reload()
  await page.locator('.pm-root').waitFor()
  const reopened=await read()
  assert.equal(reopened.speaker,'nori')
  for(const key of ['speechCurve','speechShape','speechArticulation','talkFrom','talkUntil'])assert.equal(reopened[key],saved[key])
  assert.deepEqual(errors,[])
  console.log(theme,'Actual 3D second actor speech match, painted frame and reopened source curve',new Set(saved.speechArticulation).size,'mouth states')
  await page.close()
 }
}finally{await browser.close()}
