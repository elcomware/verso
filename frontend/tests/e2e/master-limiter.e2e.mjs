import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { addAudio } from '../helpers/audio-tracks.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 const page=await browser.newPage({viewport:{width:1480,height:960},serviceWorkers:'block'})
 page.setDefaultTimeout(18000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const btn=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
 const wav=out+'/diagnostic.wav'
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=0.7*sin(2*PI*1000*t):s=48000:d=4',wav])
 await page.goto(base+'/#videos')
 await btn('Blank video',page.locator('.new-title')).click()
 await page.locator('.sv-modes [data-stage="video"]').click()
 await btn('Audio settings').click()
 for(const label of ['Voiceover','Music']){
  await addAudio(page,label)
  await page.getByLabel('Import audio file',{exact:true}).setInputFiles(wav)
  await page.getByRole('checkbox',{name:/I own this recording/}).check()
 }
 await btn('Mixer').click()
 const panel=page.locator('.vm-mixer'),field=name=>panel.getByLabel(name,{exact:true})
 await field('Gain · Music').fill('100');await field('Gain · Voiceover').fill('100')
 const peak=async(limited)=>{
  await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
  await btn('Play mix',panel).click()
  await page.waitForFunction(on=>{
   const v=document.querySelector('.vm-mixer meter[aria-label="Master peak"]')?.getAttribute('aria-valuetext')??''
   return on?v.includes('-1 dBFS')&&!v.includes('Clipping risk'):v.includes('Clipping risk')
  },limited)
  await btn('Pause',panel).click()
 }
 await peak(false)
 const limiter=field('Master peak limiter')
 await limiter.check()
 await peak(true)
 await btn('Undo').click()
 await page.waitForFunction(()=>document.querySelector('input[aria-label="Master peak limiter"]')?.checked===false)
 await btn('Redo').click()
 await page.waitForFunction(()=>document.querySelector('input[aria-label="Master peak limiter"]')?.checked)
 for(const theme of ['light','dark']){
  await page.emulateMedia({colorScheme:theme})
  await page.locator('html[data-theme='+theme+']').waitFor()
  const box=await limiter.boundingBox()
  assert.ok(box&&box.height>=12&&box.x>=0&&box.x+box.width<=1480,'Visible real limiter control')
  const controls=await panel.locator('.vm-limiter').evaluate(el=>[...el.children].map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,h:r.height,w:r.width}}))
  assert.ok(controls[0].x<controls[1].x&&controls[1].x<controls[2].x&&Math.max(...controls.map(c=>c.y+c.h/2))-Math.min(...controls.map(c=>c.y+c.h/2))<3,'Compact aligned limiter control')
  await page.screenshot({path:out+'/limiter-'+theme+'.png',animations:'disabled'})
 }
 await limiter.uncheck()
 await peak(false)
 await limiter.check()
 await btn('Close mixer',panel).click()
 await saveLocal(page,false)
 await page.reload()
 await page.locator('.pm-root').waitFor()
 await btn('Mixer').click()
 assert.ok(await field('Master peak limiter').isChecked())
 await peak(true)
 await btn('Close mixer',panel).click()
 await page.getByTitle('Export',{exact:true}).first().click()
 const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
 await resolution.waitFor()
 const smallest=await resolution.locator('option').last().getAttribute('value')
 assert.ok(smallest);await resolution.selectOption(smallest)
 await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
 await output.getByLabel('File name',{exact:true}).fill('master-limiter')
 const download=page.waitForEvent('download',{timeout:90000});download.catch(()=>{})
 await output.getByRole('button',{name:'Save MP4',exact:true}).click()
 const dl=await download,path=out+'/'+dl.suggestedFilename();await dl.saveAs(path)
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path]))
 assert.ok(info.streams.some(s=>s.codec_type==='video'&&s.codec_name==='h264'))
 assert.ok(info.streams.some(s=>s.codec_type==='audio'))
 const pcm=execFileSync('ffmpeg',['-v','error','-ss','0.4','-i',path,'-t','1.2','-vn','-ac','1','-ar','48000','-f','f32le','-'])
 assert.ok(pcm.length>48000*4)
 let energy=0;for(let i=0;i<pcm.length;i+=4)energy+=pcm.readFloatLE(i)**2
 const rms=Math.sqrt(energy/(pcm.length/4))
 // The diagnostic overlaps at 1.4 peak; fixed −1 dBFS limiter should
 // render near 0.63 RMS for the sustained sinusoid, not a clipped full mix.
 assert.ok(rms>.58&&rms<.68,'Actual limited H.264 RMS '+rms)
 assert.deepEqual(errors,[])
 console.log('Actual Worklet clipping/limited/bypass/reopen and H.264 decoded RMS',rms)
}finally{await browser.close()}
