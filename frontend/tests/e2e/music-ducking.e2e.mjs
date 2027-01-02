import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { addAudio } from '../helpers/audio-tracks.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try {
  const page=await browser.newPage({viewport:{width:1480,height:960},serviceWorkers:'block'})
  page.setDefaultTimeout(18000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  const btn=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
  const files={}
  for(const [label,expression] of [['Music','0.18*sin(2*PI*1000*t)'],['Voiceover','if(between(t,1,2),0.12*sin(2*PI*200*t),0)']]){
    const wav=out+'/'+label+'.wav'
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc='+expression.replaceAll(',','\\,')+':s=48000:d=4',wav])
    files[label]=wav
  }
  await page.goto(base+'/#videos')
  await btn('Blank video',page.locator('.new-title')).click()
  await page.locator('.sv-modes [data-stage="video"]').click()
  await btn('Audio settings').click()
  for(const label of ['Voiceover','Music']){
    await addAudio(page,label)
    await page.getByLabel('Import audio file',{exact:true}).setInputFiles(files[label])
    await page.getByRole('checkbox',{name:/I own this recording/}).check()
  }
  await btn('Mixer').click()
  const panel=page.locator('.vm-mixer'),field=name=>panel.getByLabel(name,{exact:true})
  await field('Gain · Music').fill('100');await field('Gain · Voiceover').fill('100')
  await btn('Inspect track · Voiceover',panel).click()
  await openVideoGroups(page,'Audio processing')
  const duck=page.getByRole('checkbox',{name:'Lower music during voiceover',exact:true})
  await duck.check()
  await page.getByRole('slider',{name:'Music reduction',exact:true}).fill('12')
  const seek=page.getByRole('slider',{name:'Timeline playhead'})
  await seek.press('Home')
  const peakAt=async(active)=>{
    await btn('Play mix',panel).click()
    await page.waitForFunction(active=>{
      const meter=document.querySelector('.vm-mixer meter[aria-label="Master peak"]')
      if(!meter)return false
      const db=parseFloat((meter.getAttribute('aria-valuetext')||'').replace('−','-'))
      const parts=(document.querySelector('.pm-elapsed')?.textContent||'').split(':').map(Number)
      const t=parts.reduce((sum,x)=>sum*60+x,0)
      return t>=1.35&&t<=1.90&&Number.isFinite(db)&&(active?db>=-17&&db<-12:db>=-12&&db<-8)
    },active)
    await btn('Pause',panel).click()
  }
  await peakAt(true)
  await duck.uncheck();await seek.press('Home');await peakAt(false)
  await duck.check();await page.getByRole('slider',{name:'Music reduction',exact:true}).fill('12')
  await btn('Close mixer',panel).click()
  await saveLocal(page,false)
  await page.getByTitle('Export',{exact:true}).first().click()
  const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
  await resolution.waitFor()
  const smallest=await resolution.locator('option').last().getAttribute('value')
  assert.ok(smallest);await resolution.selectOption(smallest)
  await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
  await output.getByLabel('File name',{exact:true}).fill('music-ducking')
  const download=page.waitForEvent('download',{timeout:90000});download.catch(()=>{})
  await output.getByRole('button',{name:'Save MP4',exact:true}).click()
  const dl=await download,path=out+'/'+dl.suggestedFilename();await dl.saveAs(path)
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path]))
  assert.ok(info.streams.some(s=>s.codec_type==='video'&&s.codec_name==='h264'))
  assert.ok(info.streams.some(s=>s.codec_type==='audio'))
  const component=(start,duration,frequency)=>{
    const pcm=execFileSync('ffmpeg',['-v','error','-ss',String(start),'-i',path,'-t',String(duration),'-vn','-ac','1','-ar','48000','-f','f32le','-'])
    const n=pcm.length/4;assert.ok(n>duration*48000*.95)
    let re=0,im=0;for(let i=0;i<n;i++){const sample=pcm.readFloatLE(i*4),phase=2*Math.PI*frequency*i/48000;re+=sample*Math.cos(phase);im+=sample*Math.sin(phase)}
    return 2*Math.hypot(re,im)/n
  }
  const before=component(.2,.4,1000),during=component(1.4,.4,1000),after=component(3,.4,1000),voice=component(1.4,.4,200)
  assert.ok(Math.abs(during/before-10**(-12/20))<.035,JSON.stringify({before,during,after,voice}))
  assert.ok(Math.abs(after/before-1)<.08&&Math.abs(voice/before-.12/.18)<.08,JSON.stringify({before,during,after,voice}))
  assert.deepEqual(errors,[])
  console.log('Actual WebAudio and decoded H.264 frequency-isolated ducking',JSON.stringify({before,during,after,voice}))
}finally{await browser.close()}
