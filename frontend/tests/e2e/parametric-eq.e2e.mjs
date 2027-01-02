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
// Original numerical signal of three isolated measurement frequencies.
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=.08*(sin(2*PI*160*t)+sin(2*PI*1400*t)+sin(2*PI*6500*t)):s=48000:d=3',file])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const settings=[['Low',160,-9,2],['Mid',1400,5,3],['High',6500,-6,2]]
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},serviceWorkers:'block'})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(15000)
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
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
  const eq=page.locator('.pm-custom-eq'),apply=btn('Apply EQ',eq)
  assert.ok(await apply.isDisabled(),'Unset flat EQ must not rewrite an asset')
  const read=()=>page.locator('.pm-audio-source audio').evaluate(async el=>{
   const c=new AudioContext({sampleRate:48000})
   try{
    const b=await c.decodeAudioData(await(await fetch(el.src)).arrayBuffer()),s=b.getChannelData(0)
    const amplitude=f=>{let r=0,i=0;for(let n=48000;n<96000;n++){r+=s[n]*Math.cos(2*Math.PI*f*n/48000);i+=s[n]*Math.sin(2*Math.PI*f*n/48000)}return Math.hypot(r,i)*2/48000}
    return {duration:b.duration,amplitudes:[160,1400,6500].map(amplitude)}
   }finally{await c.close()}
  })
  const previous=await read()
  const sourceFold=page.locator('.pm-options details > summary[aria-label="Audio source"]')
  if(await sourceFold.evaluate(el=>el.parentElement.open))await sourceFold.click()
  for(const [band,hz,db,q] of settings){
   await btn(band,eq).click()
   for(const [label,val] of [['Frequency value',hz],['Gain value',db],['Width (Q) value',q]]){
    const field=eq.getByRole('spinbutton',{name:label,exact:true});await field.fill(String(val));await field.press('Enter')
    assert.equal(Number(await field.inputValue()),val)
   }
  }
  const plot=eq.getByRole('img',{name:'Calculated EQ response before peak protection'})
  await eq.scrollIntoViewIfNeeded()
  await plot.scrollIntoViewIfNeeded()
  const chart=await plot.boundingBox(),action=await apply.boundingBox()
  assert.ok(chart&&action&&chart.y>=90&&action.y+action.height<900,'Visible response and Apply must share the inspector viewport: '+JSON.stringify({chart,action}))
  await page.screenshot({path:out+'/parametric-eq-'+theme+'.png',animations:'disabled'})
  const geometry=await eq.evaluate(e=>({inner:e.clientWidth,scroll:e.scrollWidth}))
  assert.ok(geometry.scroll<=geometry.inner+1,JSON.stringify(geometry))
  await apply.click()
  const processed=page.locator('.pm-sound[aria-label$=" · Diagnostic · Parametric EQ.wav"]')
  await processed.waitFor()
  await openVideoGroups(page,'Audio source')
  const after=await read()
  assert.equal(after.duration,previous.duration)
  for(let i=0;i<3;i++)assert.ok(Math.abs(20*Math.log10(after.amplitudes[i]/previous.amplitudes[i])-settings[i][2])<.4,JSON.stringify({after,previous}))
  await btn('Undo').click();await original.waitFor();await openVideoGroups(page,'Audio source')
  for(let i=0;i<3;i++)assert.ok(Math.abs((await read()).amplitudes[i]-previous.amplitudes[i])<.001)
  await btn('Redo').click();await processed.waitFor();await saveLocal(page,false)
  await page.reload();await processed.waitFor();await processed.click();await openVideoGroups(page,'Audio source')
  const reopened=await read();assert.deepEqual(reopened,after)
  await btn('Mixer').click()
  const mixer=page.locator('.vm-mixer'),gain=Number(await mixer.getByLabel('Gain · Voiceover',{exact:true}).inputValue())/100
  await btn('Close mixer',mixer).click()
  await page.getByTitle('Export',{exact:true}).first().click()
  const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
  await resolution.waitFor();await resolution.selectOption(await resolution.locator('option').last().getAttribute('value'))
  await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
  const download=page.waitForEvent('download',{timeout:90000});download.catch(()=>{})
  await btn('Save MP4',output).click()
  const dl=await download,path=out+'/eq-'+theme+'.mp4';await dl.saveAs(path)
  const pcm=execFileSync('ffmpeg',['-v','error','-ss','1','-i',path,'-t','1','-vn','-ac','1','-ar','48000','-f','f32le','-'])
  const amplitude=f=>{let r=0,i=0;for(let n=0;n<pcm.length/4;n++){const v=pcm.readFloatLE(n*4);r+=v*Math.cos(2*Math.PI*f*n/48000);i+=v*Math.sin(2*Math.PI*f*n/48000)}return Math.hypot(r,i)*2/(pcm.length/4)}
  const encoded=[160,1400,6500].map(amplitude)
  assert.ok(gain>0&&gain<=1)
  for(let i=0;i<3;i++)assert.ok(Math.abs(encoded[i]/(after.amplitudes[i]*gain)-1)<.12,JSON.stringify({encoded,after,gain}))
  assert.deepEqual(errors,[])
  console.log(theme,JSON.stringify({previous,after,encoded,gain}))
  await page.close()
 }
}finally{await browser.close()}
