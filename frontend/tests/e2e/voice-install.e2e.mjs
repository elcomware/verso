// POSIX + FFmpeg with the Flite filter. Use a disposable loopback host.
// Run the browser under the Go test so its temporary speech service and files
// have the same lifetime. No external requests, installed user voices or keys.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const root=process.env.STUDIO_VOICE_ROOT
if(!root){
  const result=spawnSync('go',['test','-count=1','-timeout=140s','-v','-run','^TestVoiceStudioCapture$','../internal/infrastructure/generation'],{
    stdio:'inherit',env:{...process.env,STUDIO_VOICE_CAPTURE:'1'}
  })
  if(result.error)throw result.error
  process.exit(result.status??1)
}
assert.equal(new URL(root).hostname,'127.0.0.1')
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,serviceWorkers:'block'})
  const errors=[],renders=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(12500)
  const submitFits=()=>page.evaluate(()=>{
    const dialog=document.querySelector('dialog:has(.vm-voice)'),box=dialog.getBoundingClientRect()
    return [...dialog.querySelectorAll('.gen-submit input[type=checkbox],.gen-submit button.gen-main')].map(el=>{
      const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return r.width>0&&r.height>0&&r.top>=Math.max(0,box.top)-1&&r.bottom<=Math.min(innerHeight,box.bottom)+1&&el.contains(hit)
    })
  })
  const capture=async id=>{
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme})
      await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
      })
      if(colorScheme==='dark'){
        const tones=await page.locator('dialog:has(.vm-voice)').evaluate(el=>({
          panel:getComputedStyle(el).backgroundColor,
          generated:getComputedStyle(el.querySelector('.gen')).getPropertyValue('--gen-bg').trim()
        }))
        assert.equal(tones.panel,'rgb(35, 39, 39)','Voice dialog shares neutral visual editor palette')
        assert.equal(tones.generated,'#232727','Voice library and generated results share the same palette')
      }
      if(id==='video-voice-setup')assert.deepEqual(await submitFits(),[true,true],'Consent and Generate must be visible and hit-testable without scrolling')
      await page.screenshot({path:out+'/'+id+'-'+colorScheme+'.png',animations:'disabled'})
      console.log(colorScheme,id)
    }
  }
  const api='/api/media/generation/'
  const headers={'X-Voice-Test':process.env.STUDIO_VOICE_TOKEN,'Content-Type':'application/json'}
  const engines=async()=> (await (await page.request.get(root+api+'engines',{headers})).json()).engines
  let attempts=0
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin!==base)return route.abort()
    if(!u.pathname.startsWith(api)||u.pathname===api+'online')return route.continue()
    if(u.pathname===api+'render')renders.push(req.postDataJSON())
    if(u.pathname===api+'voices/flite/install')attempts++
    // An install completed before the first status poll must still be selected.
    if(attempts===3&&u.pathname===api+'voices'){
      for(let tries=0;tries<100&&!(await engines()).length;tries++)await new Promise(r=>setTimeout(r,20))
    }
    const response=await page.request.fetch(root+u.pathname,{headers,method:req.method(),data:req.postDataBuffer()??undefined})
    return route.fulfill({response})
  })
  const button=(label,where=page)=>where.getByRole('button',{name:label,exact:true}).first()
  const tap=(label,where)=>button(label,where).click()
  const voice=page.getByRole('dialog',{name:'Voice studio'})
  const review=page.getByRole('dialog',{name:'Download voice'})
  await page.goto(base+'/#videos')
  await tap('Blank video',page.locator('.new-title'))
  await page.locator('.sv-modes [data-stage="video"]').click()
  await page.locator('.vm-modes').waitFor()
  await tap('Add scene')
  const scene=page.getByRole('dialog',{name:'Add scene',exact:true})
  const sceneTitle='Morning light'
  await scene.getByLabel('Scene title').fill(sceneTitle)
  await tap('Add scene',scene)
  await page.locator('.pm-clip[aria-pressed=true]').nth(0).waitFor()
  const playhead=page.getByRole('slider',{name:'Timeline playhead'})
  await playhead.press('PageUp')
  const positionRatio=Number(await playhead.getAttribute('aria-valuenow'))/Number(await playhead.getAttribute('aria-valuemax'))
  assert.ok(positionRatio>0&&positionRatio<1)
  await tap('Voiceover')
  await tap('Voice studio')
  const draft=voice.getByLabel('Voice-over script')
  await draft.waitFor()
  assert.equal(await draft.inputValue(),sceneTitle)
  await draft.fill('A narration draft prepared before installing a voice.')
  assert.ok(await voice.locator('button.gen-main').filter({hasText:'Generate'}).isDisabled())
  assert.equal(await voice.getByLabel('Installed offline voice',{exact:true}).count(),0)
  assert.equal(await voice.locator('.gen-result').isVisible(),false)
  const placement=voice.getByLabel('Insert at',{exact:true})
  const playOption=await placement.locator('option').filter({hasText:/^Playhead/}).getAttribute('value')
  assert.ok(Number(playOption)>0)
  await placement.selectOption('0')
  assert.equal(await placement.inputValue(),'0')
  await placement.selectOption(playOption)
  await capture('video-voice-draft')
  await tap('Browse and download voices',voice)
  await tap('Download SLT',voice)
  await review.getByText('Fixture only',{exact:true}).waitFor()
  await review.getByText(/Download size/).waitFor()
  await capture('video-install')
  await tap('Cancel',review)
  assert.equal(attempts,0)
  const install=async()=>{
    await tap('Download SLT',voice)
    await tap('Download voice',review)
  }
  await install()
  await voice.getByRole('progressbar').waitFor()
  await page.waitForFunction(()=>document.querySelector('.gen-provider progress')?.value>0)
  await tap('Stop download',voice)
  await button('Stop download',voice).waitFor({state:'hidden'})
  assert.deepEqual(await engines(),[])
  await install()
  await voice.getByText(/did not match the published one/).waitFor()
  assert.deepEqual(await engines(),[])
  await install()
  await voice.getByText(/is ready and selected/).waitFor()
  assert.deepEqual((await engines()).map(e=>e.id),['flite_slt'])
  await tap('Write your script',voice)
  const script=voice.getByLabel('Voice-over script')
  const consent=voice.getByLabel(/Send only the text above/)
  const generate=voice.locator('button.gen-main').filter({hasText:'Generate'})
  const text='The sun rises over the mountains. A new day begins.'
  assert.equal(await script.inputValue(),'A narration draft prepared before installing a voice.')
  const installed=voice.getByLabel('Installed offline voice',{exact:true})
  await installed.waitFor()
  const catalogue=await (await page.request.get(root+api+'voices',{headers})).json()
  const selected=catalogue.voices.find(v=>v.id==='flite_slt')
  const pack=catalogue.packs.find(p=>p.id===selected.pack)
  assert.equal(pack.installed,true)
  await installed.getByText(selected.name+' · '+selected.language,{exact:true}).waitFor()
  await installed.getByText(/Installed for offline use/).waitFor()
  assert.equal(await installed.getByRole('link',{name:'Model source'}).getAttribute('href'),pack.source)
  assert.equal(await installed.getByRole('link',{name:pack.licence}).getAttribute('href'),pack.licenceUrl)
  const advanced=voice.locator('.gen-pacing-advanced')
  assert.equal(await advanced.evaluate(el=>el.open),false)
  await capture('video-voice-setup')
  for(const viewport of [{width:390,height:844},{width:320,height:640}]){
    await page.setViewportSize(viewport)
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    assert.deepEqual(await submitFits(),[true,true],'Consent and Generate stay reachable at '+viewport.width)
  }
  await page.setViewportSize({width:1480,height:960})
  await advanced.locator(':scope > summary').click()
  await voice.getByRole('button',{name:'Insert pause of 0.5s',exact:true}).waitFor()
  await advanced.locator(':scope > summary').click()
  await script.fill('Keep this wording.')
  await tap('Use scene text',voice)
  assert.equal(await script.inputValue(),sceneTitle)
  await tap('Restore script',voice)
  assert.equal(await script.inputValue(),'Keep this wording.')
  await script.fill('')
  await consent.check()
  assert.ok(await generate.isDisabled())
  await script.fill(text)
  await page.waitForFunction(()=>!document.querySelector('.gen .gen-check input')?.checked)
  assert.equal(await consent.isChecked(),false)
  await consent.check()
  const draftDialog=await voice.boundingBox()
  assert.ok(draftDialog&&draftDialog.width<=660&&draftDialog.height<=900,'Compact actual narration draft')
  assert.deepEqual(await submitFits(),[true,true])
  await capture('video-voice')
  await generate.click()
  const audio=voice.locator('.gen-result audio')
  await audio.waitFor()
  await audio.evaluate(async el=>{
    await el.play()
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Audio did not advance')),3000)
      el.ontimeupdate=()=>{if(el.currentTime>0){el.pause();clearTimeout(timer);resolve()}}
    })
  })
  assert.ok(await audio.evaluate(el=>el.duration>1))
  assert.equal(renders.length,1)
  assert.equal(renders[0].prompt,text)
  assert.equal(renders[0].engine,'flite_slt')
  assert.equal(renders[0].confirm,true)
  assert.ok(await button('Add to timeline',voice).isDisabled())
  const resultDialog=await voice.boundingBox()
  assert.ok(resultDialog&&resultDialog.width<=875&&resultDialog.height<=900,'Compact actual selected result')
  await capture('video-voice-generated')
  await voice.getByLabel(/I checked the rights/).check()
  await tap('Add to timeline',voice)
  await voice.waitFor({state:'hidden'})
  await page.locator('.pm-track-name').waitFor()
  const wave=page.locator('.pm-sound[data-kind=voice] svg')
  await wave.waitFor()
  const inserted=await wave.evaluate(el=>parseFloat(el.style.left)/100)
  assert.ok(Math.abs(inserted-positionRatio)<.003,`Expected chosen playhead ${positionRatio}, got ${inserted}`)
  await tap('Voice studio')
  await voice.getByText(/Original voice track start/).waitFor()
  assert.equal(await voice.getByLabel('Insert at',{exact:true}).count(),0)
  await voice.getByLabel('Voice-over script').waitFor()
  await voice.getByLabel('Installed offline voice',{exact:true}).waitFor()
  assert.equal(await voice.locator('.gen-result').isVisible(),false,'New draft does not auto-select unrelated saved speech')
  await tap('History',voice)
  await voice.locator('.gen-result audio').waitFor()
  assert.ok(await button('Add to timeline',voice).isDisabled(),'History still requires fresh rights consent')
  await voice.locator('.gen-head').getByRole('button',{name:'Generate',exact:true}).click()
  assert.equal(await voice.locator('.gen-result').isVisible(),false)
  await tap('Browse and download voices',voice)
  await voice.getByText('On this computer',{exact:true}).waitFor()
  assert.equal(attempts,3)
  assert.deepEqual(errors,[])
  console.log('Confirmed stop, bad checksum, verified retry, local Flite speech, playback, rights, timeline insertion and retained voice.')
}finally{await browser.close()}
