// Actual WebAudio preview graph, original source retention, durable track
// effect, and measured H.264 output. Original diagnostic tones only.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const file=out+'/Diagnostic.wav'
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=.08*(sin(2*PI*160*t)+sin(2*PI*1400*t)+sin(2*PI*6500*t)):s=48000:d=3',file])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const settings=[['Low',160,-9,2],['Mid',1400,5,3],['High',6500,-6,2]]
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},serviceWorkers:'block'})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(15000)
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await page.addInitScript(()=>{
   // Observe the genuine last filter in the real preview chain without
   // replacing it, its coefficients or destination. The analyser is a
   // parallel read-only branch, not a synthetic output.
   window.eqProbe=[]
   const create=AudioContext.prototype.createBiquadFilter
   AudioContext.prototype.createBiquadFilter=function(){
    const n=create.call(this),a=this.createAnalyser();a.fftSize=32768;n.connect(a);window.eqProbe.push({n,a,rate:this.sampleRate})
    return n
   }
  })
  const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
  await page.goto(base+'/#videos')
  await btn('Blank video',page.locator('.new-title')).click()
  await page.locator('.sv-modes [data-stage="video"]').click()
  await btn('Audio settings').click();await addAudio(page,'Voiceover')
  await page.getByLabel('Import audio file',{exact:true}).setInputFiles(file)
  await page.getByRole('checkbox',{name:/I own this recording/}).check()
  const original=page.locator('.pm-sound[aria-label$=" · Diagnostic.wav"]')
  await original.click()
  await openVideoGroups(page,'Audio source','Custom equalizer')
  const eq=page.locator('.pm-custom-eq')
  const read=()=>page.locator('.pm-audio-source audio').evaluate(async el=>{
   const bytes=await(await fetch(el.src)).arrayBuffer()
   return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')
  })
  const hash=await read()
  const sourceFold=page.locator('.pm-options details > summary[aria-label="Audio source"]')
  if(await sourceFold.evaluate(el=>el.parentElement.open))await sourceFold.click()
  await eq.getByLabel('Equalizer application',{exact:true}).selectOption('track')
  const apply=btn('Apply track EQ',eq)
  assert.ok(await apply.isDisabled())
  for(const [band,hz,db,q] of settings){
   await btn(band,eq).click()
   for(const [label,val] of [['Frequency value',hz],['Gain value',db],['Width (Q) value',q]]){
    const field=eq.getByRole('spinbutton',{name:label,exact:true});await field.fill(String(val));await field.press('Enter')
    assert.equal(Number(await field.inputValue()),val)
   }
  }
  await apply.click()
  await eq.getByText('Track EQ active',{exact:true}).waitFor()
  await original.waitFor()
  await openVideoGroups(page,'Audio source')
  assert.equal(await read(),hash)
  await btn('Undo').click()
  await eq.getByText('Track EQ active',{exact:true}).waitFor({state:'hidden'})
  await btn('Redo').click()
  await eq.getByText('Track EQ active',{exact:true}).waitFor()
  await saveLocal(page,false)
  await page.reload();await original.waitFor();await original.click()
  await openVideoGroups(page,'Custom equalizer')
  assert.equal(await eq.getByLabel('Equalizer application',{exact:true}).inputValue(),'track')
  for(const [band,hz,db,q] of settings){
   await btn(band,eq).click()
   for(const [label,val] of [['Frequency value',hz],['Gain value',db],['Width (Q) value',q]])
    assert.equal(Number(await eq.getByRole('spinbutton',{name:label,exact:true}).inputValue()),val)
  }
  await eq.scrollIntoViewIfNeeded()
  await page.screenshot({path:out+'/track-eq-'+theme+'.png',animations:'disabled'})
  await btn('Mixer').click()
  const mixer=page.locator('.vm-mixer')
  const gain=Number(await mixer.getByLabel('Gain · Voiceover',{exact:true}).inputValue())/100
  await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
  await btn('Play mix',mixer).click()
  await page.waitForFunction(()=>window.eqProbe?.some(x=>x.n.frequency.value===6500&&x.n.gain.value===-6))
  await page.waitForTimeout(1000)
  const probe=await page.evaluate(()=>{
   const item=window.eqProbe.findLast(x=>x.n.frequency.value===6500&&x.n.gain.value===-6)
   const samples=new Float32Array(item.a.fftSize);item.a.getFloatTimeDomainData(samples)
   const amplitude=f=>{let r=0,i=0;for(let n=0;n<samples.length;n++){r+=samples[n]*Math.cos(2*Math.PI*f*n/item.rate);i+=samples[n]*Math.sin(2*Math.PI*f*n/item.rate)}return Math.hypot(r,i)*2/samples.length}
   return [160,1400,6500].map(amplitude)
  })
  const expected=[.0284,.1405,.0402]
  for(let i=0;i<3;i++)assert.ok(Math.abs(probe[i]/expected[i]-1)<.2,JSON.stringify({probe,expected}))
  if(await btn('Pause',mixer).isVisible())await btn('Pause',mixer).click()
  await btn('Close mixer',mixer).click()
  await page.getByTitle('Export',{exact:true}).first().click()
  const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
  await resolution.waitFor();await resolution.selectOption(await resolution.locator('option').last().getAttribute('value'))
  await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
  const pending=page.waitForEvent('download',{timeout:90000});pending.catch(()=>{})
  await btn('Save MP4',output).click()
  const dl=await pending,path=out+'/live-eq-'+theme+'.mp4';await dl.saveAs(path)
  const pcm=execFileSync('ffmpeg',['-v','error','-ss','1','-i',path,'-t','1','-vn','-ac','1','-ar','48000','-f','f32le','-'])
  const amplitude=f=>{let r=0,i=0;for(let n=0;n<pcm.length/4;n++){const v=pcm.readFloatLE(n*4);r+=v*Math.cos(2*Math.PI*f*n/48000);i+=v*Math.sin(2*Math.PI*f*n/48000)}return Math.hypot(r,i)*2/(pcm.length/4)}
  const encoded=[160,1400,6500].map(amplitude)
  for(let i=0;i<3;i++)assert.ok(Math.abs(encoded[i]/(expected[i]*gain)-1)<.12,JSON.stringify({encoded,expected,gain}))
  assert.deepEqual(errors,[])
  console.log(theme,JSON.stringify({originalHash:hash,probe,encoded,gain}))
  await page.close()
 }
}finally{await browser.close()}
