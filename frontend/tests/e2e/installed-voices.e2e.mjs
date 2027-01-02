// Optional, real offline voice proof. Run only with the explicitly installed
// pinned Cori and Siwis packs in a disposable STUDIO_VOICE_DIR. No provider
// credentials, external browser requests or real user project are used.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const cases=[
 {theme:'light',id:'piper_cori',name:'Cori',text:'Welcome to [Verso=Ver-so]. [pause 0.8s] Let us make work easier.'},
 {theme:'dark',id:'piper_siwis',name:'Siwis',text:'Bienvenue dans [Verso=Ver-so]. [pause 0,8s] Créons un projet plus clair.'}
]
try{for(const item of cases){
 const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:item.theme,serviceWorkers:'block'})
 p.setDefaultTimeout(20000)
 const errors=[],external=[],renders=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==base){external.push(u.hostname);return r.abort()}
  if(u.pathname==='/api/media/generation/render')renders.push(r.request().postDataJSON())
  return r.continue()
 })
 const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first()
 await p.goto(base+'/#videos');await btn('Blank video',p.locator('.new-title')).click()
 await p.locator('.sv-modes [data-stage="video"]').click()
 await btn('Write a title').click();await p.getByLabel('Scene text',{exact:true}).fill('Offline voice review '+item.name)
 await btn('Voiceover').click();await btn('Voice studio').click()
 const voice=p.getByRole('dialog',{name:'Voice studio'}),provider=voice.getByRole('combobox',{name:'Provider & model'})
 await voice.waitFor();await p.screenshot({path:out+'/voice-opening-'+item.theme+'.png',animations:'disabled'})
 await provider.selectOption(item.id)
 await voice.getByLabel('Installed offline voice',{exact:true}).locator('strong').getByText(new RegExp(item.name)).waitFor()
 const script=voice.getByLabel('Voice-over script')
 await script.fill(item.text)
 const consent=voice.getByLabel(/Send only the text above/)
 await consent.check()
 const generate=voice.locator('button.gen-main').filter({hasText:'Generate'})
 await p.screenshot({path:out+'/installed-'+item.name+'-'+item.theme+'.png',animations:'disabled'})
 await generate.click()
 const audio=voice.locator('.gen-result audio');await audio.waitFor({timeout:90000})
 const sample=await audio.evaluate(async el=>{
  const bytes=new Uint8Array(await(await fetch(el.src)).arrayBuffer())
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('')
  const ctx=new AudioContext(),buffer=await ctx.decodeAudioData(bytes.buffer.slice(0));await ctx.close()
  let longest=0,quiet=0
  for(const x of buffer.getChannelData(0)){if(Math.abs(x)<.0003){quiet++;longest=Math.max(longest,quiet)}else quiet=0}
  let data=''
  for(let i=0;i<bytes.length;i+=0x4000)data+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
  return {hash,seconds:buffer.duration,silence:longest/buffer.sampleRate,base64:btoa(data)}
 })
 assert.ok(sample.seconds>2&&sample.silence>=.79,JSON.stringify({seconds:sample.seconds,silence:sample.silence}))
 assert.equal(renders.length,1);assert.equal(renders[0].engine,item.id);assert.equal(renders[0].prompt,item.text)
 const wav=Buffer.from(sample.base64,'base64');assert.equal(createHash('sha256').update(wav).digest('hex'),sample.hash)
 await writeFile(out+'/'+item.name+'-actual.wav',wav)
 await p.setViewportSize({width:390,height:844});await voice.locator('.gen-result').scrollIntoViewIfNeeded()
 assert.ok(await voice.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 await p.screenshot({path:out+'/installed-'+item.name+'-phone.png',animations:'disabled'})
 await p.setViewportSize({width:1480,height:960})
 await voice.getByLabel(/I checked the rights/).check();await btn('Add to timeline',voice).click()
 await voice.waitFor({state:'hidden'});await p.locator('.pm-sound[data-kind=voice] svg').waitFor()
 await saveLocal(p,false)
 assert.deepEqual(external,[]);assert.deepEqual(errors,[])
 console.log(item.id,'actual installed voice',sample.hash,'duration',sample.seconds,'near-silence',sample.silence,'timeline waveform visible')
 await p.close()
}}finally{await browser.close()}
