// Opt-in production voice proof. Install the pinned Cori and Siwis packs on
// a disposable local host beforehand. This suite refuses provider traffic.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
if(process.env.STUDIO_VOICE_PROOF!=='1')throw Error('Run only with an isolated production-voice installation')
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const item of [
    {id:'piper_cori',name:'Cori',lang:'en-GB',text:'Good work begins with a clear idea.',theme:'light'},
    {id:'piper_siwis',name:'Siwis',lang:'fr-FR',text:'Une idée claire améliore le travail.',theme:'dark'}
  ]){
    const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:item.theme,serviceWorkers:'block'})
    const errors=[],external=[]
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(25000)
    await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==base){external.push(new URL(r.request().url()).origin);return r.abort()}return r.continue()})
    const tap=(name,scope=p)=>scope.getByRole('button',{name,exact:true}).first().click()
    const voice=p.getByRole('dialog',{name:'Voice studio',exact:true})
    const engines=(await(await p.request.get(base+'/api/media/generation/engines')).json()).engines
    assert.ok(engines.some(e=>e.id===item.id&&e.provider==='Piper'&&e.language===item.lang))
    await p.goto(base+'/#videos')
    await tap('Blank video',p.locator('.new-title'))
    await tap('Add scene')
    const scene=p.getByRole('dialog',{name:'Add scene',exact:true})
    await scene.getByLabel('Scene title').fill('Voice proof · '+item.name)
    await tap('Add scene',scene)
    await tap('Voiceover')
    await tap('Voice studio')
    await voice.getByLabel('Voice-over script').fill(item.text)
    await voice.locator('select[data-access="action.ai.provider_model"]').selectOption(item.id)
    await voice.getByLabel('Installed offline voice').getByText(item.name+' · '+item.lang,{exact:true}).waitFor()
    await voice.getByText('No provider fee · Local only',{exact:true}).waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await p.screenshot({path:out+'/production-voice-setup-'+item.theme+'.png',animations:'disabled'})
    await voice.getByLabel(/Send only the text above/).check()
    await voice.locator('.gen-submit button.gen-main').click()
    const audio=voice.locator('.gen-result audio')
    await audio.waitFor({timeout:90000})
    await audio.evaluate(async el=>{
      await el.play()
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Local speech did not play')),5000)
        el.ontimeupdate=()=>{if(el.currentTime>0){el.pause();clearTimeout(timer);resolve()}}
      })
    })
    assert.ok(await audio.evaluate(el=>el.duration>1&&el.duration<10))
    await p.screenshot({path:out+'/production-voice-generated-'+item.theme+'.png',animations:'disabled'})
    await voice.getByLabel(/I checked the rights/).check()
    await tap('Add to timeline',voice)
    await voice.waitFor({state:'hidden'})
    const wave=p.locator('.pm-sound[data-kind=voice] svg path')
    await wave.waitFor()
    assert.ok(await wave.getAttribute('d'))
    assert.deepEqual(external,[])
    assert.deepEqual(errors,[])
    console.log(item.id,'local generation, decoded playback and actual timeline waveform passed',item.theme)
    await p.close()
  }
} finally {await browser.close()}
