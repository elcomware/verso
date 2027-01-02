import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const file=out+'/Profile.wav'
// Original diagnostic signal; the first half-second is noise only.
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=0.035*sin(2*PI*3000*t)+if(gte(t\\,0.6)\\,0.25*sin(2*PI*1000*t)\\,0):s=48000:d=3',file])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 const page=await browser.newPage({viewport:{width:1480,height:960},serviceWorkers:'block'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(20000)
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
 await page.goto(base+'/#videos')
 await btn('Blank video',page.locator('.new-title')).click()
 await page.locator('.sv-modes [data-stage="video"]').click()
 await btn('Audio settings').click()
 await addAudio(page,'Voiceover')
 await page.getByLabel('Import audio file',{exact:true}).setInputFiles(file)
 await page.getByRole('checkbox',{name:/I own this recording/}).check()
 const original=page.locator('.pm-sound[aria-label$=" · Profile.wav"]')
 await original.click()
 await openVideoGroups(page,'Audio source','Audio processing')
 await btn('Mark noise-only range').click()
 const read=()=>page.locator('.pm-audio-source audio').evaluate(async el=>{
  const c=new AudioContext({sampleRate:48000})
  try{
   const b=await c.decodeAudioData(await(await fetch(el.src)).arrayBuffer()),s=b.getChannelData(0)
   const amplitude=f=>{let r=0,i=0;for(let n=48000;n<96000;n++){r+=s[n]*Math.cos(2*Math.PI*f*n/48000);i+=s[n]*Math.sin(2*Math.PI*f*n/48000)}return Math.hypot(r,i)*2/48000}
   return {duration:b.duration,noise:amplitude(3000),signal:amplitude(1000)}
  }finally{await c.close()}
 })
 const prior=await read()
 const playhead=page.getByRole('slider',{name:'Timeline playhead'})
 await playhead.press('Home');await playhead.press('i')
 for(let i=0;i<15;i++)await playhead.press('ArrowRight')
 await playhead.press('o')
 await btn('Reduce sampled noise').click()
 const processed=page.locator('.pm-sound[aria-label$=" · Profile · Sampled noise reduced.wav"]')
 await processed.waitFor()
 await openVideoGroups(page,'Audio source')
 const after=await read()
 assert.equal(after.duration,prior.duration)
 assert.ok(after.noise/prior.noise<.26&&after.signal/prior.signal>.94,JSON.stringify({prior,after}))
 await btn('Undo').click();await original.waitFor()
 await openVideoGroups(page,'Audio source')
 assert.ok(Math.abs((await read()).noise-prior.noise)<.001)
 await btn('Redo').click();await processed.waitFor()
 await saveLocal(page,false)
 await page.reload();await processed.waitFor()
 await processed.click();await openVideoGroups(page,'Audio source')
 assert.ok(Math.abs((await read()).noise-after.noise)<.001)
 await btn('Mixer').click()
 const mixer=page.locator('.vm-mixer')
 const gain=Number(await mixer.getByLabel('Gain · Voiceover',{exact:true}).inputValue())/100
 assert.ok(gain>0&&gain<=1)
 await btn('Close mixer',mixer).click()
 await page.getByTitle('Export',{exact:true}).first().click()
 const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
 await resolution.waitFor();const smallest=await resolution.locator('option').last().getAttribute('value');await resolution.selectOption(smallest)
 await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
 const download=page.waitForEvent('download',{timeout:90000});download.catch(()=>{})
 await output.getByRole('button',{name:'Save MP4',exact:true}).click()
 const dl=await download,path=out+'/'+dl.suggestedFilename();await dl.saveAs(path)
 const pcm=execFileSync('ffmpeg',['-v','error','-ss','1','-i',path,'-t','1','-vn','-ac','1','-ar','48000','-f','f32le','-'])
 const amplitude=f=>{let r=0,i=0;for(let n=0;n<pcm.length/4;n++){const v=pcm.readFloatLE(n*4);r+=v*Math.cos(2*Math.PI*f*n/48000);i+=v*Math.sin(2*Math.PI*f*n/48000)}return Math.hypot(r,i)*2/(pcm.length/4)}
 const encoded={noise:amplitude(3000),signal:amplitude(1000)}
 assert.ok(encoded.noise/(prior.noise*gain)<.30&&Math.abs(encoded.signal/(prior.signal*gain)-1)<.08,JSON.stringify({encoded,gain,prior}))
 assert.deepEqual(errors,[])
 console.log('Actual selected noise profile, original/derived and decoded H.264',JSON.stringify({prior,after,encoded}))
}finally{await browser.close()}
