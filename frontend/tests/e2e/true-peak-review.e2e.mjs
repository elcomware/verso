// Real browser project, signal-derived intersample estimate from actual
// AudioWorklet output, saved mode, exact original and decoded MP4 measurement.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from 'fflate'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
import {truePeakMeter} from '../../src/features/video/truePeak.ts'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const file=out+'/Intersample diagnostic.wav'
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=0.5656854*sin(2*PI*12000*t+PI/4):s=48000:d=3',file])
const bytes=await readFile(file),hash=createHash('sha256').update(bytes).digest('hex'),ceiling=10**(-1/20)
function estimate(values){const meter=truePeakMeter();for(const v of values)meter.push(v);return meter.finish()}
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{for(const theme of ['light','dark']){
 const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},serviceWorkers:'block'})
 page.setDefaultTimeout(20000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 await page.addInitScript(()=>{
  window.limiterProbes=[]
  const Worklet=window.AudioWorkletNode
  window.AudioWorkletNode=class extends Worklet{
   constructor(context,name,options){
    super(context,name,options)
    if(!name.includes('peak-limiter'))return
    const analyser=context.createAnalyser();analyser.fftSize=4096;this.connect(analyser)
    window.limiterProbes.push({name,analyser})
   }
  }
 })
 const btn=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
 await page.goto(base+'/#videos');await btn('Blank video',page.locator('.new-title')).click()
 await page.locator('.sv-modes [data-stage="video"]').click();await btn('Write a title').click();await page.getByLabel('Scene text',{exact:true}).fill('True peak diagnostic')
 await btn('Audio settings').click()
 for(const label of ['Voiceover','Music']){
  await addAudio(page,label);await page.getByLabel('Import audio file',{exact:true}).setInputFiles(file);await page.getByRole('checkbox',{name:/I own this recording/}).check()
 }
 await btn('Mixer').click()
 const panel=page.locator('.vm-mixer'),field=name=>panel.getByLabel(name,{exact:true}),head=page.getByRole('slider',{name:'Timeline playhead'})
 await field('Gain · Music').fill('100');await field('Gain · Voiceover').fill('100')
 await field('Master peak limiter').check()
 const mode=field('Peak detection')
 await mode.waitFor({timeout:5000})
 assert.equal(await mode.inputValue(),'sample')
 const probe=async(name)=>{
  await head.press('Home');await btn('Play mix',panel).click()
  await page.waitForFunction(value=>window.limiterProbes.some(p=>p.name===value),name)
  await page.waitForTimeout(500)
  const data=await page.evaluate(value=>{const p=window.limiterProbes.findLast(p=>p.name===value),a=new Float32Array(p.analyser.fftSize);p.analyser.getFloatTimeDomainData(a);return Array.from(a)},name)
  await btn('Pause',panel).click()
  return {estimated:estimate(data),sample:Math.max(...data.map(Math.abs)),energy:Math.sqrt(data.reduce((s,v)=>s+v*v,0)/data.length)}
 }
 const sample=await probe('verso-sample-peak-limiter')
 assert.ok(sample.sample<ceiling&&sample.estimated>ceiling,JSON.stringify(sample))
 await mode.selectOption('true-peak')
 assert.equal(await mode.inputValue(),'true-peak')
 const guarded=await probe('verso-true-peak-limiter')
 assert.ok(guarded.estimated<=ceiling+.0003&&guarded.energy>.12&&guarded.energy<sample.energy,JSON.stringify({sample,guarded}))
 await btn('Undo').click();assert.equal(await mode.inputValue(),'sample')
 await btn('Redo').click();assert.equal(await mode.inputValue(),'true-peak')
 await mode.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/true-peak-'+theme+'.png',animations:'disabled'})
 await page.setViewportSize({width:390,height:844})
 await mode.scrollIntoViewIfNeeded();const box=await mode.boundingBox()
 assert.ok(box&&box.x>=0&&box.x+box.width<=390);await page.screenshot({path:out+'/true-peak-phone-'+theme+'.png',animations:'disabled'})
 await page.setViewportSize({width:1480,height:960})
 await btn('Close mixer',panel).click();await saveLocal(page,false);await page.reload();await page.locator('.pm-root').waitFor();await btn('Mixer').click()
 assert.equal(await mode.inputValue(),'true-peak')
 await btn('Close mixer',panel).click()
 await page.getByTitle('Export',{exact:true}).first().click()
 const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
 await resolution.waitFor();await resolution.selectOption(await resolution.locator('option').last().getAttribute('value'))
 await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
 const pending=page.waitForEvent('download',{timeout:90000});pending.catch(()=>{})
 await btn('Save MP4',output).click();const dl=await pending,path=out+'/true-peak-'+theme+'.mp4';await dl.saveAs(path)
 const pcm=execFileSync('ffmpeg',['-v','error','-ss','0.5','-i',path,'-t','1','-vn','-ac','1','-ar','48000','-f','f32le','-'])
 const values=[];for(let i=0;i<pcm.length;i+=4)values.push(pcm.readFloatLE(i))
 assert.ok(values.length>=47000)
 const decoded={estimated:estimate(values),energy:Math.sqrt(values.reduce((s,v)=>s+v*v,0)/values.length)}
 assert.ok(decoded.energy>.08&&decoded.energy<sample.energy,JSON.stringify(decoded))
 await page.getByRole('dialog',{name:'Video exported'}).getByRole('button',{name:'Done',exact:true}).click()
 await page.getByTitle('Export',{exact:true}).first().click()
 const format=page.getByRole('button',{name:'MP4 motion · Format',exact:true}),backup=page.getByRole('button',{name:/^Portable backup/})
 await format.or(backup).first().waitFor();if(await format.isVisible())await format.click();await backup.click()
 const event=page.waitForEvent('download');await btn('Save backup').click();const archive=out+'/true-peak-'+theme+'.verso';await(await event).saveAs(archive)
 const zip=unzipSync(new Uint8Array(await readFile(archive)))
 assert.deepEqual(Buffer.from(zip['media/voice']),bytes);assert.deepEqual(Buffer.from(zip['media/audio']),bytes)
 assert.equal(JSON.parse(Buffer.from(zip['project.json'])).masterLimiterMode,'true-peak')
 assert.deepEqual(errors,[])
 console.log(theme,JSON.stringify({sample,guarded,decoded,hash}))
 await page.close()
}}finally{await browser.close()}
