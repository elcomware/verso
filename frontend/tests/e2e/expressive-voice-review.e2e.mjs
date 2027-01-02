// Optional, actual locally configured Chatterbox Nano preview. This test
// requires the pinned GGUF and operator-verified CPU CLI, and contacts no provider.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS,id=process.env.STUDIO_EXPRESSION_ID||'chatterbox_nano'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
  p.setDefaultTimeout(20000)
  const errors=[],external=[],requests=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!==base){external.push(u.hostname);return r.abort()}
   if(u.pathname==='/api/media/generation/render')requests.push(r.request().postDataJSON())
   return r.continue()
  })
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first()
  await p.goto(base+'/#videos')
  await btn('Blank video',p.locator('.new-title')).click()
  await p.locator('.sv-modes [data-stage="video"]').click()
  await btn('Write a title').click()
  await p.getByLabel('Scene text',{exact:true}).fill('Expressive voice rehearsal')
  await btn('Voiceover').click();await btn('Voice studio').click()
  const voice=p.getByRole('dialog',{name:'Voice studio'}),select=voice.getByRole('combobox',{name:'Provider & model'})
  await select.selectOption(id)
  const expression=voice.getByRole('group',{name:'Voice expression'})
  await expression.waitFor()
  const script=voice.getByLabel('Voice-over script')
  const original='The old owl was gentle. Not the scary kind. Even the birds stopped to listen.'
  await script.fill(original)
  async function cue(word,label){
   await script.evaluate((el,target)=>{const at=el.value.indexOf(target);el.focus();el.setSelectionRange(at,at+target.length)},word)
   await btn(label,expression).click()
  }
  await cue('Not the scary kind.','Sarcasm')
  await cue('Even the birds','Chuckle')
  await cue('Even the birds','Whisper')
  const directed=await script.inputValue()
  assert.match(directed,/\[sarcastic\]/);assert.match(directed,/\[chuckle\]/);assert.match(directed,/\[whispering\]/)
  assert.equal(directed.replace(/\[(sarcastic|chuckle|whispering)\]\s*/g,''),original)
  await p.screenshot({path:out+'/expression-controls-'+theme+'.png',animations:'disabled'})
  await voice.getByLabel(/Send only the text above/).check()
  await voice.locator('button.gen-main').filter({hasText:'Generate'}).click()
  const audio=voice.locator('.gen-result audio')
  await audio.waitFor({timeout:150000})
  const proof=await audio.evaluate(async el=>{
   const bytes=new Uint8Array(await(await fetch(el.src)).arrayBuffer())
   const ctx=new AudioContext(),data=await ctx.decodeAudioData(bytes.buffer.slice(0));await ctx.close()
   let encoded='';for(let i=0;i<bytes.length;i+=0x4000)encoded+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
   return {seconds:data.duration,sampleRate:data.sampleRate,base64:btoa(encoded)}
  })
  assert.ok(proof.seconds>2&&proof.seconds<40)
  assert.equal(requests[0].engine,id);assert.equal(requests[0].prompt,directed)
  const bytes=Buffer.from(proof.base64,'base64')
  await writeFile(out+'/expression-'+theme+'.wav',bytes)
  await p.setViewportSize({width:390,height:844});await voice.locator('.gen-result').scrollIntoViewIfNeeded()
  assert.ok(await voice.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  await p.screenshot({path:out+'/expression-phone-'+theme+'.png',animations:'disabled'})
  await p.setViewportSize({width:1480,height:960})
  await voice.getByLabel(/I checked the rights/).check();await btn('Add to timeline',voice).click()
  await voice.waitFor({state:'hidden'});await p.locator('.pm-sound[data-kind=voice] svg').waitFor()
  await saveLocal(p,false)
  assert.deepEqual(external,[]);assert.deepEqual(errors,[])
  console.log(theme,'actual expressive offline recording',proof.seconds,createHash('sha256').update(bytes).digest('hex'),'inserted waveform')
  await p.close()
 }
}finally{await browser.close()}
