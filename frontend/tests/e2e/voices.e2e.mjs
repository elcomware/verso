// Voices inside Verso. The host's routes are simulated: nothing is downloaded
// and no outside service is contacted.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/voices'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--autoplay-policy=no-user-gesture-required']})
const page=await browser.newPage({viewport:{width:1512,height:960}})
page.setDefaultTimeout(10000)
const errors=[],remote=[]
page.on('pageerror',error=>errors.push(error.message))
page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(url+'/'))remote.push(req.url())})
const wav=Buffer.alloc(44+48000)
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
wav.writeUInt32LE(24000,24);wav.writeUInt32LE(48000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(48000,40)
try{
 await page.goto(url+'/#media')
 // The real host lists its catalogue without contacting anyone.
 const live=await page.evaluate(async()=>(await fetch('/api/media/generation/voices')).json())
 assert.ok(live.voices.some(v=>v.language==='fr-FR')&&live.packs.every(p=>!p.installed))
 for(const id of ['kokoro_ff_siwis','piper_cori'])assert.equal(await page.evaluate(async id=>{
  // Text only: the desktop bridge cannot carry raw bytes.
  const sample=await (await fetch('/api/media/generation/voices/'+id+'/sample')).json()
  return sample.type==='audio/mpeg'&&atob(sample.data).length>10000
 },id),true)
 const calls=[],renders=[]
 let installed=false,job=null,connected=false,refusal=''
 const packs=()=>[
  {id:'kokoro',family:'Kokoro',licence:'Apache 2.0',licenceUrl:'https://www.apache.org/licenses/LICENSE-2.0',source:'https://huggingface.co/hexgrad/Kokoro-82M',credit:'Kokoro',bytes:410e6,installed:false},
  {id:'siwis',family:'Piper',licence:'CC BY 4.0',licenceUrl:'https://creativecommons.org/licenses/by/4.0/',source:'https://huggingface.co/rhasspy/piper-voices',credit:'SIWIS dataset',bytes:107e6,installed}]
 const voices=[{id:'kokoro_af_heart',pack:'kokoro',name:'Heart',language:'en-US',gender:'female'},{id:'kokoro_ff_siwis',pack:'kokoro',name:'Siwis',language:'fr-FR',gender:'female'},{id:'piper_siwis',pack:'siwis',name:'Siwis',language:'fr-FR',gender:'female'}]
 await page.route('**/api/media/generation/**',route=>{
  const req=route.request(),path=new URL(req.url()).pathname.split('/generation/')[1]
  if(req.method()==='POST')calls.push(path)
  const json=(json,status=200)=>route.fulfill({status,json})
  if(path==='engines')return json({engines:installed?[{id:'piper_siwis',kind:'voice',provider:'Piper',model:'Siwis · fr-FR',licence:'SIWIS dataset',format:'WAV'}]:[],configurationError:false})
  if(path==='voices'){
   const answer={supported:true,packs:packs(),voices,job}
   if(job?.state==='running'){if(job.done>=60e6){job=null;installed=true}else job={...job,done:job.done+30e6}}
   return json(answer)
  }
  if(path==='voices/siwis/install'){job={pack:'siwis',done:0,total:107e6,state:'running'};return json(null,202)}
  if(path==='voices/siwis/remove'){installed=false;return route.fulfill({status:204})}
  if(path.endsWith('/sample'))return json({state:'ready',type:'audio/wav',data:wav.toString('base64')})
  if(path==='online')return json({connected,voices:connected?[{id:'abc',name:'Rachel',description:'american · female'}]:[],licence:'Paid plan: commercial use'})
  if(path==='online/connect'){
   if(req.postDataJSON().key!=='sk_right')return json({problem:'key'},422)
   connected=true;return route.fulfill({status:204})
  }
  if(path==='online/disconnect'){connected=false;return route.fulfill({status:204})}
  if(path==='render'){renders.push(req.postDataJSON());return json({id:'one'},202)}
  if(path==='render/one')return json(refusal?{state:'failed',problem:refusal}:{state:'ready',type:'audio/wav',data:wav.toString('base64')})
  return route.fulfill({status:204})
 })
 const gen=page.locator('.gen')
 const button=name=>gen.getByRole('button',{name,exact:true})
 const fits=()=>gen.evaluate(el=>el.scrollWidth<=el.clientWidth+1)
 await page.getByRole('button',{name:'Generate',exact:true}).click()
 await button('Voice').click()
 await gen.getByText(/No terminal needed/).waitFor()
 await button('Browse and download voices').click()
 // Listening and browsing must not start a download.
 await button('Preview Heart').click()
 await button('Stop Heart').waitFor()
 // Preview, Select and Download stand together on a voice that is not here yet.
 for(const name of ['Select Heart','Download Heart'])assert.ok(await button(name).isVisible())
 await button('Select Heart').click()
 assert.equal(await button('Selected: Heart').getAttribute('aria-pressed'),'true')
 await button('French').click()
 const localSearch=gen.getByRole('searchbox',{name:'Search voices'})
 await localSearch.fill('siwis Piper')
 assert.equal(await gen.getByText('Heart',{exact:true}).count(),0)
 await gen.getByText(/Include this credit: SIWIS dataset/).waitFor()
 assert.deepEqual(calls,[])
 await page.screenshot({path:out+'/browse.png'})
 await button('Download Siwis · Piper').click()
 const confirm=page.getByRole('dialog',{name:'Download voice'})
 await confirm.getByRole('button',{name:'Cancel',exact:true}).click()
 assert.deepEqual(calls,[])
 await button('Download Siwis · Piper').click()
 await confirm.getByRole('button',{name:'Download voice',exact:true}).click()
 await gen.getByRole('progressbar',{name:'Download progress'}).waitFor()
 await localSearch.fill('Heart')
 await gen.getByText(/Download continues outside the current filter/).waitFor()
 await button('Stop download').waitFor()
 await localSearch.fill('siwis Piper')
 // The downloaded voice becomes the chosen one, without another step.
 await gen.getByText('Siwis is ready and selected.').waitFor()
 await page.screenshot({path:out+'/ready.png'})
 await button('Write your script').click()
 const model=gen.getByRole('combobox',{name:'Provider & model'})
 assert.equal(await model.inputValue(),'piper_siwis')
 await gen.getByLabel('Voice-over script').fill('Bonjour à tous.')
 // Pauses: a typed tag at the caret, a preset and one adjusted value.
 const script=gen.getByLabel('Voice-over script')
 await script.evaluate(el=>el.setSelectionRange(7,7))
 await button('Insert pause of 0.5s').click()
 assert.equal(await script.inputValue(),'Bonjour [pause 0.5s] à tous.')
 await gen.getByText('Direct a phrase',{exact:true}).click()
 await script.evaluate(el=>el.setSelectionRange(0,7))
 await button('Slow selected phrase').click()
 assert.match(await script.inputValue(),/^\[speed 80%\] Bonjour \[speed normal\]/)
 await script.fill('Bonjour [pause 0.5s] à tous.')
 await gen.getByText('Direct a phrase',{exact:true}).click()
 await button('Calm').click()
 assert.equal(await button('Calm').getAttribute('aria-pressed'),'true')
 await gen.getByText('Set each pause and the speed').click()
 await gen.getByLabel('After commas').selectOption('500')
 assert.equal(await button('Calm').getAttribute('aria-pressed'),'false')
 await gen.getByText('Pronunciation',{exact:true}).click()
 await gen.getByLabel('Word',{exact:true}).fill('Bonjour')
 await button('Check dictionary').click()
 await gen.getByText(/FR · Word found in dictionary/).waitFor({timeout:25000})
 await gen.getByLabel('Word',{exact:true}).fill('Elcomware')
 await gen.getByLabel('Say it like').fill('elcom ouère')
 await button('Add word').click()
 await gen.getByText('Elcomware → elcom ouère').waitFor()
 await page.screenshot({path:out+'/pauses.png',fullPage:true})
 await gen.getByRole('checkbox',{name:/local engine/}).check()
 await button('Generate').click()
 await gen.locator('.gen-preview audio').waitFor()
 assert.deepEqual(renders.pop(),{engine:'piper_siwis',prompt:'Bonjour [pause 0.5s] à tous.',confirm:true,pacing:{comma:500,sentence:700,line:1200,speed:1,say:[{word:'Elcomware',as:'elcom ouère'}]}})
 const download=button('Save audio file')
 assert.ok(await download.isDisabled())
 await gen.getByLabel(/I checked the rights/).check()
 const [saved]=await Promise.all([page.waitForEvent('download'),download.click()])
 assert.equal(saved.suggestedFilename(),'Verso-voice.wav')
 assert.deepEqual(await (await import('node:fs/promises')).readFile(await saved.path()),wav)
 // Premium: a refused key, then a connected account and its own consent.
 await button('Browse and download voices').click()
 await gen.getByRole('button',{name:/Premium online voices/}).click()
 const key=gen.getByLabel('ElevenLabs API key')
 assert.equal(await key.getAttribute('type'),'password')
 await key.fill('sk_wrong')
 await button('Connect').click()
 await gen.getByText(/did not accept the key/).waitFor()
 await key.fill('sk_right')
 await button('Connect').click()
 await button('Select Rachel').waitFor()
 await page.setViewportSize({width:360,height:805})
 assert.ok(await fits())
 await page.screenshot({path:out+'/phone.png',fullPage:true})
 await page.setViewportSize({width:1512,height:960})
 await button('Select Rachel').click()
 await page.waitForFunction(()=>document.querySelector('.gen select').value==='elevenlabs.abc')
 await gen.getByText('Online · billed by ElevenLabs').waitFor()
 assert.ok(await button('Generate').isDisabled())
 await gen.getByRole('checkbox',{name:/It uses credits from my account/}).check()
 refusal='credits'
 await button('Generate').click()
 await gen.getByText(/no credits left/).waitFor()
 assert.equal(renders.pop().engine,'elevenlabs.abc')
 await page.screenshot({path:out+'/premium.png'})
 // Removal asks first.
 await button('Browse and download voices').click()
 await button('French').click()
 await button('Remove').click()
 assert.ok(!calls.includes('voices/siwis/remove'))
 await button('Remove voices').click()
 await button('Download Siwis · Piper').waitFor()
 // The panel keeps its settings for the next narration.
 await page.reload()
 await page.getByRole('button',{name:'Generate',exact:true}).click()
 await button('Voice').click()
 connected=true
 await page.reload()
 await page.getByRole('button',{name:'Generate',exact:true}).click()
 await button('Voice').click()
 await gen.getByRole('combobox',{name:'Provider & model'}).selectOption('elevenlabs.abc')
 await gen.getByText('Set each pause and the speed').click()
 assert.equal(await gen.getByLabel('After commas').inputValue(),'500')
 assert.deepEqual(errors,[])
 assert.deepEqual(remote,[])
}finally{await browser.close()}
