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

  // Independent diagnostic square wave, not musical material: quiet opening,
  // loud middle and quiet release. Write an actual 16-bit PCM WAV fixture.
  // Mute the other existing lanes through their real controls so this source
  // alone contributes to the actual film's preview and exported audio.
  while(await page.locator('.pm-lane-name button[aria-label^="Mute · "]').count())await page.locator('.pm-lane-name button[aria-label^="Mute · "]').first().click()
  await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
  const wave=Buffer.alloc(44+3*48000*2)
  wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8)
  wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22)
  wave.writeUInt32LE(48000,24);wave.writeUInt32LE(96000,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34)
  wave.write('data',36);wave.writeUInt32LE(wave.length-44,40)
  for(let i=0;i<3*48000;i++)wave.writeInt16LE((i%96<48?1:-1)*(i>=24000&&i<72000?16384:2048),44+2*i)
  const importDynamic=page.waitForEvent('filechooser')
  await page.locator('.sv-ribbon').getByRole('button',{name:'Import media',exact:true}).click()
  await page.getByRole('dialog',{name:'Import media',exact:true}).getByRole('button',{name:'Upload audio',exact:true}).click()
  await (await importDynamic).setFiles({name:'Dynamics diagnostic.wav',mimeType:'audio/wav',buffer:wave})
  await lanes(4)
  const newLane=page.locator('.pm-sound[aria-label$=" · Dynamics diagnostic.wav"]')
  await newLane.click({position:{x:15,y:12}})
  await openVideoGroups(page,'Audio source','Audio processing','Track timing')
  const owner=page.getByRole('checkbox',{name:/I own this recording/})
  if(!(await owner.isChecked()))await owner.check()
  const slot=await newLane.getAttribute('data-slot')
  const lane=page.locator('.pm-sound[data-slot="'+slot+'"]')
  const position=()=>lane.locator('.pm-audio-clip').evaluate(el=>[Number(el.dataset.start),Number(el.dataset.end)])
  const originalInterval=await position()
  assert.ok(Math.abs(originalInterval[0])<.01&&Math.abs(originalInterval[1]-3)<.01,JSON.stringify(originalInterval))
  const dynamics=()=>page.locator('.pm-audio-source audio').evaluate(async el=>{
    const context=new AudioContext({sampleRate:48000})
    try {
      const buffer=await context.decodeAudioData(await (await fetch(el.src)).arrayBuffer())
      const samples=buffer.getChannelData(0)
      const rms=(a,b)=>{let sum=0;for(let i=a*48000;i<b*48000;i++)sum+=samples[i]**2;return Math.sqrt(sum/((b-a)*48000))}
      return {duration:buffer.duration,quiet:rms(.1,.4),loud:rms(.9,1.3),recovered:rms(2.5,2.9)}
    }finally {await context.close()}
  })
  const before=await dynamics()
  await control('Compress recording · 3:1').click()
  const compressedName='Dynamics diagnostic · Compression 3-1.wav'
  await lane.locator('.pm-audio-clip').getByText(compressedName,{exact:true}).waitFor()
  await openVideoGroups(page,'Audio source')
  const compressed=await dynamics()
  const expectedGain=(.5/(10**(-18/20)))**(-2/3)
  assert.ok(Math.abs(compressed.loud/before.loud-expectedGain)<.015,JSON.stringify({before,compressed,expectedGain}))
  assert.ok(Math.abs(compressed.quiet-before.quiet)<.001)
  assert.ok(Math.abs(compressed.recovered-before.recovered)<.001)
  assert.deepEqual(await position(),originalInterval)
  assert.ok(await owner.isChecked())
  await shot('audio-compression')
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await newLane.waitFor()
  await openVideoGroups(page,'Audio source')
  assert.ok(Math.abs((await dynamics()).loud-before.loud)<.001)
  await page.getByRole('button',{name:'Redo',exact:true}).first().click()
  const compressedLane=page.locator('.pm-sound[aria-label$=" · '+compressedName+'"]')
  await compressedLane.waitFor()
  await openVideoGroups(page,'Audio source')
  assert.ok(Math.abs((await dynamics()).loud-compressed.loud)<.001)
  await page.reload()
  await compressedLane.click({position:{x:15,y:12}})
  await openVideoGroups(page,'Audio source')
  assert.ok(Math.abs((await dynamics()).loud-compressed.loud)<.001)
  assert.deepEqual(await position(),originalInterval)
  // Encoder proof: the actual MP4 must retain the same dynamics between
  // steady quiet/loud windows, allowing codec loss and uniform track gain.
  await page.getByTitle('Export',{exact:true}).first().click()
  const output=page.locator('dialog.export-design')
  const resolution=output.getByLabel('Resolution',{exact:true})
  await resolution.waitFor()
  const smallest=await resolution.locator('option').last().getAttribute('value')
  assert.ok(smallest)
  await resolution.selectOption(smallest)
  await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
  await output.getByLabel('File name',{exact:true}).fill('linked-compression')
  const downloaded=page.waitForEvent('download',{timeout:90000});downloaded.catch(()=>{})
  await output.getByRole('button',{name:'Save MP4',exact:true}).click()
  const file=await downloaded,mp4=out+'/'+file.suggestedFilename()
  await file.saveAs(mp4)
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',mp4])).streams
  assert.ok(streams.some(stream=>stream.codec_type==='video'&&stream.codec_name==='h264'))
  assert.ok(streams.some(stream=>stream.codec_type==='audio'&&['aac','opus'].includes(stream.codec_name)))
  const exportedRms=(start,duration)=>{
    const pcm=execFileSync('ffmpeg',['-v','error','-ss',String(start),'-i',mp4,'-t',String(duration),'-vn','-ac','1','-ar','48000','-f','f32le','-'])
    assert.ok(pcm.length>=duration*48000*4*.95)
    let sum=0;for(let i=0;i<pcm.length;i+=4)sum+=pcm.readFloatLE(i)**2
    return Math.sqrt(sum/(pcm.length/4))
  }
  const encodedRatio=exportedRms(.95,.3)/exportedRms(.12,.25),sourceRatio=compressed.loud/compressed.quiet
  assert.ok(Math.abs(encodedRatio/sourceRatio-1)<.12,JSON.stringify({encodedRatio,sourceRatio}))
  console.log('Actual linked compression and decoded H.264 audio dynamics',JSON.stringify({before,compressed,encodedRatio,sourceRatio}))
  await page.getByRole('dialog',{name:'Video exported'}).getByRole('button',{name:'Done',exact:true}).click()

  assert.deepEqual(errors,[])
  console.log('Multiple audio imports, split, ripple cut, two join modes, upload permission and undo passed.')
} catch(e) {
  await shot('failure')
  console.error(errors,(await page.locator('body').innerText()).slice(-1100))
  throw e
} finally {
  await browser.close()
}
