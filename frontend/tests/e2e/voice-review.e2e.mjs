import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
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
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    await page.getByRole('slider',{name:'Timeline playhead'}).press('PageUp')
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
    const input=voice.getByLabel('Input',{exact:true})
    await input.locator('option[value="usb-test"]').waitFor({state:'attached'})
    assert.equal(await input.inputValue(),'')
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
    await button('Check microphone',voice).click()
    await checkMeter.waitFor()
    const checked=await page.evaluate(()=>window.micStreams.length-1)
    await button('Start recording', voice).click()
    await button('Cancel countdown', voice).waitFor()
    assert.deepEqual(await page.evaluate(()=>window.micConstraints.at(-1)),{audio:{deviceId:{exact:'usb-test'}}})
    assert.equal(await page.evaluate(i=>window.micStreams[i].getTracks()[0].readyState,checked),'ended','Starting recording releases the check stream first')
    await button('Cancel countdown', voice).click()
    assert.equal(await page.evaluate(() => window.testMic.getTracks()[0].readyState), 'ended')
    await voice.getByLabel('3-second countdown').uncheck()
    await button('Start recording', voice).click()
    await button('Stop recording', voice).waitFor()
    await voice.locator('meter').waitFor()
    await page.waitForFunction(() =>
      document.querySelector('.vm-take output')?.textContent.includes('1.'),
    )
    assert.equal(await voice.getAttribute('data-docked'),'')
    assert.ok(await voice.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await shot('video-record-active')
    await button('Stop recording', voice).click()
    await voice.locator('audio').waitFor()
    assert.equal(await page.evaluate(() => window.testMic.getTracks()[0].readyState), 'ended')
    await button('Discard take', voice).click()
    await button('Start recording', voice).click()
    await button('Stop recording', voice).waitFor()
    await page.waitForFunction(() =>
      document.querySelector('.vm-take output')?.textContent.includes('1.'),
    )
    await button('Stop recording', voice).click()
    await button('Insert recording', voice).click()
    await voice.waitFor({ state: 'hidden' })
    await page.locator('.pm-track-name').waitFor()
    const storedStart=await page.locator('.pm-sound[data-kind=voice] svg').evaluate(el=>parseFloat(el.style.left))
    assert.ok(storedStart>0,'Recording is actually placed after the beginning: '+storedStart)
    await button('Voice studio').click()
    await button('Record', voice).click()
    assert.equal(await voice.getByLabel('Start at',{exact:true}).count(),0,'Replacing an existing take preserves its original insertion start')
    await voice.getByText('00:01.00',{exact:true}).waitFor()
    await voice.getByText('Original voice track start',{exact:true}).waitFor()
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
