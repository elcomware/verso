// Test the inspector workflow independently from the timeline's drag edits.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { openVideoGroups } from '../helpers/video-folds.mjs'
const out = process.env.STUDIO_RESULTS || 'test-results/audio-cuts'
await mkdir(out, { recursive:true })
const testNames = ['First','Second','Third'].map((name, i) => {
  const path = out + '/' + name + '.wav'
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','anoisesrc=duration=2:amplitude=0.04:sample_rate=48000:seed='+(i+3),'-y',path])
  return path
})
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1366,height:824}})
page.setDefaultTimeout(15000)
const errors=[]
page.on('pageerror', e=>errors.push(e.message))
const mixer = page.locator('.pm-mixer')
const control = name => mixer.getByRole('button',{name,exact:true})
const lanes = n => page.waitForFunction(n=>document.querySelectorAll('.pm-sound').length===n,n)
const label = name => mixer.getByLabel(name,{exact:true})
const shot = file => page.screenshot({path:out+'/'+file+'.png',animations:'disabled'})
try {
  await page.goto('http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)+'/#motion')
  const upload = page.waitForEvent('filechooser')
  await page.locator('.sv-ribbon').getByRole('button',{name:'Import media',exact:true}).click()
  await page.getByRole('dialog',{name:'Import media',exact:true}).getByRole('button',{name:'Upload audio',exact:true}).click()
  await (await upload).setFiles(testNames.slice(0,2))
  await lanes(2)
  await page.locator('.pm-ruler').press('PageUp')
  assert.equal(await control('Split audio at playhead').count(),0)
  assert.equal(await control('Undo audio edit').count(),0)
  await page.locator('.pm-controls').getByRole('button',{name:'Split audio here',exact:true}).click()
  await lanes(3)
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await lanes(2)
  await control('Enter exact audio cut points').click()
  await label('From (s)').fill('0.25')
  await label('To (s)').fill('1.25')
  await shot('cut')
  await control('Remove 1 s').click()
  await mixer.getByText(/Second · Cut\.wav/).first().waitFor({state:'attached'})
  await control('Join audio').click()
  await shot('join')
  await control('Join into one track').click()
  await lanes(1)
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await lanes(2)
  await control('Join audio').click()
  await label('File to append').setInputFiles(testNames[2])
  const approve = label('I have permission to use this file.')
  await approve.waitFor()
  assert.equal(await control('Join into one track').isEnabled(), false)
  await approve.check()
  await control('Join into one track').click()
  await mixer.getByText(/Second · Cut · Joined\.wav/).first().waitFor({state:'attached'})
  await lanes(2)
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await mixer.getByText(/Second · Cut\.wav/).first().waitFor({state:'attached'})
  // Real derived processing on a deliberately quiet non-musical diagnostic
  // signal. Inspect the actual decoded source after each persisted operation.
  const diagnostic=out+'/Diagnostic.wav'
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','aevalsrc=0.03*sin(2*PI*10*t)+0.02*sin(2*PI*1000*t)+0.02*sin(2*PI*3000*t):s=48000:d=2','-y',diagnostic])
  const choose=page.waitForEvent('filechooser')
  await page.locator('.sv-ribbon').getByRole('button',{name:'Import media',exact:true}).click()
  await page.getByRole('dialog',{name:'Import media',exact:true}).getByRole('button',{name:'Upload audio',exact:true}).click()
  await (await choose).setFiles(diagnostic)
  await lanes(3)
  await page.locator('.pm-sound[aria-label$=" · Diagnostic.wav"]').click({position:{x:15,y:12}})
  await openVideoGroups(page,'Audio source','Audio processing')
  await page.getByRole('checkbox',{name:/I own this recording/}).check()
  const decode=()=>page.locator('.pm-audio-source audio').evaluate(async el=>{
    const response=await fetch(el.src)
    const bytes=await response.arrayBuffer()
    const context=new AudioContext({sampleRate:48000})
    try{
      const buffer=await context.decodeAudioData(bytes)
      const samples=buffer.getChannelData(0)
      let sum=0,lo=0,hi=0,midSin=0,midCos=0,peak=0
      for(let i=4800;i<samples.length;i++){
        sum+=samples[i]*samples[i]
        lo+=samples[i]*Math.sin(2*Math.PI*10*i/48000)
        hi+=samples[i]*Math.sin(2*Math.PI*1000*i/48000)
        midSin+=samples[i]*Math.sin(2*Math.PI*3000*i/48000)
        midCos+=samples[i]*Math.cos(2*Math.PI*3000*i/48000)
        peak=Math.max(peak,Math.abs(samples[i]))
      }
      return {duration:buffer.duration,rms:Math.sqrt(sum/(samples.length-4800)),lo:Math.abs(lo),hi:Math.abs(hi),presence:Math.hypot(midSin,midCos),peak}
    }finally{await context.close()}
  })
  const source=await decode()
  await control('Normalize recording').click()
  await mixer.getByText(/Diagnostic · Normalized RMS\.wav/).first().waitFor({state:'attached'})
  const normalized=await decode()
  assert.ok(Math.abs(normalized.duration-source.duration)<.01)
  assert.ok(Math.abs(normalized.rms-.1)<.005,JSON.stringify(normalized))
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await mixer.getByText('Diagnostic.wav',{exact:true}).first().waitFor({state:'attached'})
  assert.ok(Math.abs((await decode()).rms-source.rms)<.001)
  await page.getByRole('button',{name:'Redo',exact:true}).first().click()
  await mixer.getByText(/Diagnostic · Normalized RMS\.wav/).first().waitFor({state:'attached'})
  await openVideoGroups(page,'Audio processing')
  await control('Low cut · 80 Hz').click()
  await mixer.getByText(/Diagnostic · Normalized RMS · Low cut 80 Hz\.wav/).first().waitFor({state:'attached'})
  const filtered=await decode()
  assert.ok(filtered.lo/normalized.lo<.04,JSON.stringify({filtered,normalized}))
  assert.ok(filtered.hi/normalized.hi>.96&&filtered.hi/normalized.hi<1.04)
  assert.equal(await page.getByRole('checkbox',{name:/I own this recording/}).isChecked(),true)
  await shot('audio-processing')
  await control('My audio').click()
  await mixer.locator('.pm-recording').filter({hasText:'Diagnostic.wav'}).first().waitFor()
  assert.ok(await mixer.locator('.pm-recording').filter({hasText:'Diagnostic.wav'}).first().getByRole('button',{name:'Remove from My audio'}).isVisible(),'Original retained transactionally in the local library')
  await control('My audio').click()
  await page.reload()
  await page.locator('.pm-sound[aria-label$=" · Diagnostic · Normalized RMS · Low cut 80 Hz.wav"]').click({position:{x:15,y:12}})
  await openVideoGroups(page,'Audio source')
  const reopened=await decode()
  assert.ok(Math.abs(reopened.rms-filtered.rms)<.0001,'Actual processed source survives reload')
  await openVideoGroups(page,'Audio processing')
  await control('EQ · 3 kHz −3 dB').click()
  const eqName=/Diagnostic · Normalized RMS · Low cut 80 Hz · EQ 3 kHz −3 dB\.wav/
  await mixer.getByText(eqName).first().waitFor({state:'attached'})
  const equalized=await decode()
  const presenceRatio=equalized.presence/reopened.presence
  assert.ok(presenceRatio>.69&&presenceRatio<.73,'Actual derived 3 kHz response: '+presenceRatio)
  assert.ok(equalized.hi/reopened.hi>.88&&equalized.hi/reopened.hi<1.02,'Preserve the adjacent lower band')
  assert.ok(equalized.peak<=1&&Math.abs(equalized.duration-reopened.duration)<.001)
  assert.equal(await page.getByRole('checkbox',{name:/I own this recording/}).isChecked(),true)
  await shot('audio-eq')
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await mixer.getByText(/Diagnostic · Normalized RMS · Low cut 80 Hz\.wav/).first().waitFor({state:'attached'})
  assert.ok(Math.abs((await decode()).presence-reopened.presence)<.05,'Undo restores the immediately previous real source')
  await page.getByRole('button',{name:'Redo',exact:true}).first().click()
  await mixer.getByText(eqName).first().waitFor({state:'attached'})
  assert.ok(Math.abs((await decode()).presence-equalized.presence)<.05,'Redo restores the exact derived frequency response')
  await page.reload()
  await page.locator('.pm-rows').getByRole('button',{name:eqName}).click({position:{x:15,y:12}})
  await openVideoGroups(page,'Audio source')
  const restoredEQ=await decode()
  assert.ok(Math.abs(restoredEQ.presence-equalized.presence)<.05,'Persisted equalized recording survives reload')
  console.log('Derived audio RMS, low-frequency and fixed EQ response',JSON.stringify({source,normalized,filtered,equalized,presenceRatio}))

  assert.deepEqual(errors,[])
  console.log('Multiple audio imports, split, ripple cut, two join modes, upload permission and undo passed.')
} catch(e) {
  await shot('failure')
  console.error(errors,(await page.locator('body').innerText()).slice(-1100))
  throw e
} finally {
  await browser.close()
}
