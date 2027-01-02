import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
import { addAudio } from '../helpers/audio-tracks.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
// Deterministic non-musical noise as a separate real imported film input.
const frames=48000*4.5
const bed=Buffer.alloc(44+frames*2)
bed.write('RIFF');bed.writeUInt32LE(bed.length-8,4);bed.write('WAVEfmt ',8)
bed.writeUInt32LE(16,16);bed.writeUInt16LE(1,20);bed.writeUInt16LE(1,22)
bed.writeUInt32LE(48000,24);bed.writeUInt32LE(96000,28);bed.writeUInt16LE(2,32);bed.writeUInt16LE(16,34)
bed.write('data',36);bed.writeUInt32LE(frames*2,40)
let noiseSeed=372
for(let i=0;i<frames;i++){noiseSeed=(noiseSeed*1664525+1013904223)>>>0;bed.writeInt16LE(Math.round((noiseSeed/0xffffffff-.5)*8000),44+i*2)}
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(18000)
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, root = page) => root.getByRole('button', { name, exact: true }).first()
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.addInitScript(() => {
      const m = navigator.mediaDevices
      const ask = m.getUserMedia.bind(m)
      window.micRequests = 0
      window.micConstraints = []
      window.micStreams = []
      window.captureRequests = 0
      window.filmStarts=[]
      const sourceStart=AudioBufferSourceNode.prototype.start,sourceStop=AudioBufferSourceNode.prototype.stop
      const entries=new WeakMap()
      AudioBufferSourceNode.prototype.start=function(...args){
        const entry={duration:this.buffer?.duration,offset:args[1]??0,stopped:false}
        entries.set(this,entry)
        window.filmStarts.push(entry)
        return sourceStart.apply(this,args)
      }
      AudioBufferSourceNode.prototype.stop=function(...args){
        const entry=entries.get(this)
        if(entry&&args.length===0)entry.stopped=true
        return sourceStop.apply(this,args)
      }
      window.takeURLs = new Set()
      window.revokedTakeURLs = new Set()
      const createURL=URL.createObjectURL.bind(URL),revokeURL=URL.revokeObjectURL.bind(URL)
      URL.createObjectURL=value=>{
        const url=createURL(value)
        if(value instanceof File&&value.name==='Voice.wav')window.takeURLs.add(url)
        return url
      }
      URL.revokeObjectURL=url=>{
        if(window.takeURLs.has(url))window.revokedTakeURLs.add(url)
        return revokeURL(url)
      }
      window.MediaRecorder = new Proxy(window.MediaRecorder,{construct(target,args){
        window.captureRequests++
        return Reflect.construct(target,args)
      }})
      // Deterministic exposed device metadata; Chromium still produces the
      // real fake-microphone MediaStream and recording for the UI exercise.
      m.enumerateDevices = async()=>[
        {kind:'audioinput',deviceId:'',label:''},
        {kind:'audioinput',deviceId:'usb-test',label:'USB test microphone'},
        {kind:'audiooutput',deviceId:'speaker',label:'Speaker'}
      ]
      m.getUserMedia = (o) => {
        window.micRequests++
        window.micConstraints.push(o)
        // The synthetic ID is test metadata, not a physical device identifier.
        return ask({audio:true}).then((stream) => {
          window.testMic = stream
          window.micStreams.push(stream)
          return stream
        })
      }
    })
    await page.context().grantPermissions(['microphone','camera'],{origin:base})
    await page.goto(base+'/#settings')
    await button('Permissions',page.locator('.ws-sections')).click()
    const deviceInput=page.getByLabel('Preferred microphone',{exact:true})
    await deviceInput.locator('option[value="usb-test"]').waitFor({state:'attached',timeout:4000})
    await deviceInput.selectOption('usb-test')
    assert.equal(await page.evaluate(()=>window.micRequests),0,'Selecting a preferred microphone must not activate the device')
    await shot('settings-device-input')
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    await page.getByRole('slider',{name:'Timeline playhead'}).press('PageUp')
    await button('Voiceover').click()
    await addAudio(page,'Music')
    await page.getByLabel('Import audio file',{exact:true}).setInputFiles({name:'Monitor test noise.wav',mimeType:'audio/wav',buffer:bed})
    await page.getByLabel(/I own this recording/).check()
    await page.locator('.pm-sound[data-kind=soundtrack] svg').waitFor()
    await button('Voiceover').click()
    await button('Voice studio').click()
    const voice = page.getByRole('dialog', { name: 'Voice studio' })
    await button('Generate', voice).first().waitFor()
    await button('Browse and download voices', voice).waitFor()
    await shot('video-voice')
    await button('Browse and download voices', voice).click()
    await button('All languages',voice).waitFor()
    assert.equal(await button('All languages',voice).getAttribute('aria-pressed'),'true')
    const search=voice.getByRole('searchbox',{name:'Search voices'})
    await search.fill('siwis')
    await button('Download Siwis · Kokoro',voice).waitFor()
    await button('Download Siwis · Piper',voice).waitFor()
    await voice.getByText(/One download includes 10 voices/).waitFor()
    await button('French',voice).click()
    await search.fill('Piper siwis')
    await button('Download Siwis · Piper',voice).waitFor()
    assert.equal(await button('Download Siwis · Kokoro',voice).count(),0)
    await page.setViewportSize({width:360,height:805})
    assert.ok(await voice.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return el.scrollWidth<=el.clientWidth+1&&r.width<=innerWidth&&r.height<=innerHeight
    }))
    const done=button('Done',voice)
    await done.scrollIntoViewIfNeeded()
    assert.ok(await done.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1))
    await search.scrollIntoViewIfNeeded()
    await page.setViewportSize({width:1480,height:960})
    await search.fill('')
    const library=voice.locator('.gen-voices[data-compact=true]')
    assert.equal(await voice.locator('.vm-sources').isVisible(),false)
    assert.ok(await voice.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.width<=650&&r.height<=735
    }),'Standalone compact narration library')
    assert.equal(await library.locator('.gen-voice').count(),4)
    const visible=await library.locator('.gen-voice-list').evaluate(el=>{
      const r=el.getBoundingClientRect()
      return [...el.querySelectorAll('.gen-voice')].map(row=>{
        const box=row.getBoundingClientRect()
        return box.top>=r.top-1&&box.bottom<=r.top+el.clientHeight+1
      })
    })
    assert.deepEqual(visible,[true,true,true,true],'All four actual French voice rows fit in compact catalogue')
    assert.ok(await done.isVisible())
    const premium=button('Premium online voices · ElevenLabs Show',voice)
    await premium.click()
    await voice.getByLabel('ElevenLabs API key',{exact:true}).waitFor()
    await button('Premium online voices · ElevenLabs Hide',voice).click()
    assert.equal(await voice.getByLabel('ElevenLabs API key',{exact:true}).count(),0)
    const assertPinnedNavigation=async()=>{
      const pinned=await library.evaluate(el=>{
        const r=el.getBoundingClientRect(),d=el.closest('dialog').getBoundingClientRect()
        const bounds=q=>el.querySelector(q).getBoundingClientRect()
        const title=bounds('.voice-library-title'),footer=bounds('.gen-voice-footer')
        const top=Math.max(0,r.top,d.top),bottom=Math.min(innerHeight,r.bottom,d.bottom)
        return title.top>=top-1&&title.bottom<=bottom+1&&footer.top>=top-1&&footer.bottom<=bottom+1
      })
      assert.ok(pinned,'Back and Done must remain inside the visible voice catalogue')
    }
    await assertPinnedNavigation()
    // All three provider panels can be expanded; even at the final row the
    // navigation stays available and the offline search can be revisited.
    const providers=library.locator('.gen-premium-toggle')
    assert.equal(await providers.count(),3)
    for(const size of [{width:1480,height:960},{width:390,height:844}]){
      await page.setViewportSize(size)
      for(let i=0;i<3;i++)if(await providers.nth(i).getAttribute('aria-expanded')==='false')await providers.nth(i).click()
      await library.evaluate(el=>{el.scrollTop=el.scrollHeight})
      await assertPinnedNavigation()
      await search.scrollIntoViewIfNeeded()
      assert.ok(await search.evaluate(el=>{
        const body=el.closest('.gen-voices'),r=el.getBoundingClientRect()
        return r.top>=body.querySelector('.voice-library-title').getBoundingClientRect().bottom-1&&
          r.bottom<=body.querySelector('.gen-voice-footer').getBoundingClientRect().top+1
      }),'Search must not be obscured by pinned navigation')
    }
    await page.setViewportSize({width:1480,height:960})
    for(let i=0;i<3;i++)if(await providers.nth(i).getAttribute('aria-expanded')==='true')await providers.nth(i).click()
    await library.evaluate(el=>{el.scrollTop=0})
    await assertPinnedNavigation()
    await shot('video-voices')
    const installs = []
    await page.route('**/voices/*/install', (r) => {
      installs.push(r.request().url())
      return r.abort()
    })
    await button('Download Siwis · Piper',voice).click()
    const install = page.getByRole('dialog', { name: 'Download voice', exact: true })
    await install.waitFor()
    assert.equal(await page.locator('dialog:has(.vm-voice)').evaluate(el=>getComputedStyle(el).visibility),'hidden')
    assert.equal(await install.evaluate(el=>getComputedStyle(el).visibility),'visible')
    assert.ok(await install.evaluate(el=>el.contains(document.activeElement)))
    await install.getByText('Piper ·',{exact:false}).waitFor()
    const pack=await page.evaluate(async()=>(await (await fetch('/api/media/generation/voices')).json()).packs.find(p=>p.id==='siwis'))
    await install.getByText('Download size: '+Math.max(1,Math.round(pack.bytes/1e6))+' MB',{exact:true}).waitFor()
    await shot('video-install')
    await button('Cancel', install).click()
    await voice.waitFor()
    assert.equal(await voice.evaluate(el=>getComputedStyle(el).visibility),'visible')
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Download Siwis · Piper')
    assert.deepEqual(installs, [])
    await button('Back',voice).click()
    assert.ok(await button('Record',voice).isVisible())
    await button('Record', voice).click()
    assert.equal(await page.evaluate(() => window.micRequests), 0)
    await voice.getByRole('heading', { name: 'Script' }).waitFor()
    await voice.getByLabel('3-second countdown').waitFor()
    const headphones=voice.getByLabel('Monitor film audio (headphones)',{exact:true})
    assert.equal(await headphones.isChecked(),false,'Playback during capture is opt-in')
    const input=voice.getByLabel('Input',{exact:true})
    await input.locator('option[value="usb-test"]').waitFor({state:'attached'})
    assert.equal(await input.inputValue(),'usb-test','Preferred settings device initially selected in Voice Studio')
    assert.equal(await input.locator('option').count(),2)
    assert.equal(await page.evaluate(()=>window.micRequests),0)
    const placement=voice.getByLabel('Start at',{exact:true})
    await placement.selectOption({label:'Playhead · 00:01.00'})
    await input.selectOption('usb-test')
    assert.equal(await voice.getByLabel('3-second countdown').isChecked(), true)
    await voice.getByText('Microphone off. Check the level before recording.',{exact:true}).waitFor()
    await shot('video-record')
    const checkMeter=voice.getByRole('meter',{name:'Input check level'})
    await button('Check microphone',voice).click()
    await checkMeter.waitFor()
    await page.waitForFunction(()=>document.querySelector('.vm-input-check meter')?.value>0)
    assert.deepEqual(await page.evaluate(()=>window.micConstraints[0]),{audio:{deviceId:{exact:'usb-test'}}})
    assert.equal(await page.evaluate(()=>window.captureRequests),0,'Checking the mic does not start a recorder')
    await voice.getByText('Listening only. No audio is saved or played.',{exact:true}).waitFor()
    await shot('video-record-check')
    await page.setViewportSize({width:360,height:805})
    const stopCheck=button('Stop check',voice)
    await stopCheck.scrollIntoViewIfNeeded()
    assert.ok(await stopCheck.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.width>=32&&r.height>=30&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }))
    await stopCheck.click()
    assert.equal(await page.evaluate(()=>window.micStreams[0].getTracks()[0].readyState),'ended')
    await page.setViewportSize({width:1480,height:960})
    await button('Check microphone',voice).click()
    await checkMeter.waitFor()
    await input.selectOption('')
    assert.equal(await page.evaluate(()=>window.micStreams.at(-1).getTracks()[0].readyState),'ended','Changing device releases the check stream')
    await button('Check microphone',voice).click()
    await checkMeter.waitFor()
    await button('Import',voice).click()
    assert.equal(await page.evaluate(()=>window.micStreams.at(-1).getTracks()[0].readyState),'ended','Leaving Record releases the check stream')
    await button('Record',voice).click()
    await input.selectOption('usb-test')
    await placement.selectOption({label:'Playhead · 00:01.00'})
    await headphones.check()
    const beforeCapture=await page.evaluate(()=>window.filmStarts.length)
    await button('Check microphone',voice).click()
    await checkMeter.waitFor()
    assert.equal(await page.evaluate(()=>window.filmStarts.length),beforeCapture,'Microphone check must not start film playback')
    const checked=await page.evaluate(()=>window.micStreams.length-1)
    await button('Start recording', voice).click()
    await button('Cancel countdown', voice).waitFor()
    assert.equal(await page.evaluate(()=>window.filmStarts.length),beforeCapture,'Countdown does not start film playback')
    assert.deepEqual(await page.evaluate(()=>window.micConstraints.at(-1)),{audio:{deviceId:{exact:'usb-test'}}})
    assert.equal(await page.evaluate(i=>window.micStreams[i].getTracks()[0].readyState,checked),'ended','Starting recording releases the check stream first')
    await button('Cancel countdown', voice).click()
    assert.equal(await page.evaluate(() => window.testMic.getTracks()[0].readyState), 'ended')
    await voice.getByLabel('3-second countdown').uncheck()
    await button('Start recording', voice).click()
    await button('Stop recording', voice).waitFor()
    await voice.getByText('Film audio monitor active. Microphone is not played.',{exact:true}).waitFor()
    let started=await page.evaluate(i=>window.filmStarts.slice(i),beforeCapture)
    assert.equal(started.length,1,'Only the real imported film bed is scheduled')
    assert.ok(Math.abs(started[0].duration-4.5)<.02&&Math.abs(started[0].offset-1)<.02,JSON.stringify(started))
    await voice.locator('meter').waitFor()
    assert.equal(await voice.getAttribute('data-docked'),'')
    assert.ok(await voice.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    // Take capture evidence before waiting for the short recording target.
    // A large screenshot after the timer reaches 1s lengthens this take.
    await shot('video-record-active')
    await page.waitForFunction(()=>parseFloat(document.querySelector('.vm-take output')?.textContent??'0')>=1)
    await button('Stop recording', voice).click()
    await voice.locator('audio').waitFor()
    assert.equal(await page.evaluate(i=>window.filmStarts[i].stopped,beforeCapture),true,'Stop releases the film source immediately')
    assert.equal(await page.evaluate(() => window.testMic.getTracks()[0].readyState), 'ended')
    const takePlayer=voice.getByLabel('Review take',{exact:true})
    await page.waitForFunction(()=>document.querySelector('audio[aria-label="Review take"]')?.duration>0)
    const first=await takePlayer.evaluate(el=>({duration:el.duration,url:el.src}))
    assert.ok(first.duration>=.8&&first.duration<2)
    await voice.getByText('Previous takes · 1',{exact:true}).waitFor()
    await button('Record another take',voice).click()
    assert.ok(await page.evaluate(url=>window.revokedTakeURLs.has(url),first.url),'Retake releases old preview URL')
    await placement.selectOption({label:'Beginning · 00:00.00'})
    await button('Start recording', voice).click()
    await button('Stop recording', voice).waitFor()
    await page.waitForFunction(()=>parseFloat(document.querySelector('.vm-take output')?.textContent??'0')>=3)
    await button('Stop recording', voice).click()
    await voice.getByText('Previous takes · 2',{exact:true}).waitFor()
    await page.waitForFunction(()=>document.querySelector('audio[aria-label="Review take"]')?.duration>2.7)
    const second=await takePlayer.evaluate(el=>({duration:el.duration,url:el.src}))
    console.log(theme,'Actual recorded durations',JSON.stringify({first:first.duration,second:second.duration,distinctSources:first.url!==second.url}))
    assert.notEqual(second.url,first.url,'Two actual recordings have distinct preview sources')
    assert.ok(second.duration>first.duration+.5,'Second actual recording is longer by at least 0.5s: '+JSON.stringify({first:first.duration,second:second.duration}))
    const recordedCount=await page.evaluate(()=>window.captureRequests)
    await button('Review take 1',voice).click()
    await page.waitForFunction(expected=>{
      const audio=document.querySelector('audio[aria-label="Review take"]')
      return !!audio&&Math.abs(audio.duration-expected)<.02
    },first.duration)
    assert.ok(await page.evaluate(url=>window.revokedTakeURLs.has(url),second.url))
    assert.equal(await button('Review take 1',voice).getAttribute('aria-pressed'),'true')
    assert.match(await voice.locator('.vm-take-selection').textContent(),/Take 1.*00:01.00/)
    assert.equal(await page.evaluate(()=>window.captureRequests),recordedCount,'Reviewing an earlier take never opens a recorder')
    assert.equal(await page.locator('.pm-sound[data-kind=voice]').count(),0,'No audio is inserted before explicit confirmation')
    await takePlayer.evaluate(async el=>{
      await el.play()
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('Preview did not advance')),3000)
        el.ontimeupdate=()=>{if(el.currentTime>0){el.pause();clearTimeout(timeout);resolve()}}
      })
    })
    await shot('video-record-takes')
    const priorURL=await takePlayer.evaluate(el=>el.src)
    await button('Import',voice).click()
    assert.ok(await page.evaluate(url=>window.revokedTakeURLs.has(url),priorURL),'Leaving Record releases the preview URL but not the actual take')
    assert.equal(await page.evaluate(()=>window.testMic.getTracks()[0].readyState),'ended')
    await button('Record',voice).click()
    await voice.getByText('Previous takes · 2',{exact:true}).waitFor()
    await button('Review take 2',voice).click()
    await button('Discard take',voice).click()
    await voice.getByText('Previous takes · 1',{exact:true}).waitFor()
    assert.equal(await button('Review take 2',voice).count(),0)
    await button('Review take 1',voice).click()
    await page.waitForFunction(expected=>Math.abs(document.querySelector('audio[aria-label="Review take"]')?.duration-expected)<.02,first.duration)
    const chosenURL=await takePlayer.evaluate(el=>el.src)
    await button('Insert recording', voice).click()
    await voice.waitFor({ state: 'hidden' })
    assert.ok(await page.evaluate(url=>window.revokedTakeURLs.has(url),chosenURL),'Insertion closes and revokes the final preview URL')
    await page.locator('.pm-track-name').waitFor()
    const storedStart=await page.locator('.pm-sound[data-kind=voice] svg').evaluate(el=>parseFloat(el.style.left))
    assert.ok(storedStart>0,'Recording is actually placed after the beginning: '+storedStart)
    await button('Voice studio').click()
    await button('Record', voice).click()
    await voice.getByText('Previous takes · 0',{exact:true}).waitFor()
    assert.equal(await voice.getByLabel('Start at',{exact:true}).count(),0,'Replacing an existing take preserves its original insertion start')
    await voice.getByText('00:01.00',{exact:true}).waitFor()
    await voice.getByText('Original voice track start',{exact:true}).waitFor()
    assert.equal(await headphones.isChecked(),false,'A new studio never starts with monitoring on')
    await headphones.check()
    await voice.getByLabel('3-second countdown').uncheck()
    const beforeReplace=await page.evaluate(()=>window.filmStarts.length)
    await button('Start recording',voice).click()
    await voice.getByText('Film audio monitor active. Microphone is not played.',{exact:true}).waitFor()
    started=await page.evaluate(i=>window.filmStarts.slice(i),beforeReplace)
    assert.equal(started.length,1,'Existing selected voice is excluded during replacement monitoring')
    assert.ok(Math.abs(started[0].duration-4.5)<.02&&Math.abs(started[0].offset-1)<.02,JSON.stringify(started))
    await button('Import',voice).click()
    assert.equal(await page.evaluate(i=>window.filmStarts[i].stopped,beforeReplace),true,'Leaving Record immediately stops the monitor')
    await button('Record',voice).click()
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException('Denied', 'NotAllowedError'))
    })
    await button('Check microphone',voice).click()
    await voice.getByText(/Microphone check unavailable/).waitFor()
    assert.equal(await checkMeter.count(),0)
    await button('Start recording', voice).click()
    await voice.getByText(/Recording unavailable/).waitFor()
    await button('Import', voice).click()
    await voice.locator('input[type=file]').first().waitFor({ state: 'attached' })
    await page.keyboard.press('Escape')
    await voice.waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
