// Actual operator-configured Qwen 0.6B CPU preview. No real Google key,
// online generation or external request. Checks capability-specific cue UI.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const [theme,id,original,tag,group] of [
  ['light','qwen_ryan_en','Not the scary kind.','sarcastically','delivery'],
  ['dark','qwen_serena_fr','Bienvenue dans notre atelier.','warmly','emotion']
 ]){
  const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
  p.setDefaultTimeout(20000)
  const errors=[],external=[],renders=[];p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base){external.push(u.hostname);return r.abort()}if(u.pathname==='/api/media/generation/render')renders.push(r.request().postDataJSON());return r.continue()})
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first()
  await p.goto(base+'/#videos');await btn('Blank video',p.locator('.new-title')).click()
  await p.locator('.sv-modes [data-stage="video"]').click();await btn('Write a title').click();await p.getByLabel('Scene text',{exact:true}).fill('Voice direction proof')
  await btn('Voiceover').click();await btn('Voice studio').click()
  const voice=p.getByRole('dialog',{name:'Voice studio'})
  await btn('Browse and download voices',voice).click()
  await btn('Expressive online voices · Google Gemini Show',voice).click()
  await voice.getByText(/Free quota is available/).waitFor()
  await voice.getByLabel('Gemini API key',{exact:true}).waitFor()
  assert.equal(await btn('Connect Google',voice).isEnabled(),false)
  await p.screenshot({path:out+'/google-connection-'+theme+'.png',animations:'disabled'})
  await btn('Done',voice).click()
  const select=voice.getByRole('combobox',{name:'Provider & model'})
  await select.selectOption(id)
  const script=voice.getByLabel('Voice-over script');await script.fill(original);await script.evaluate(e=>{e.focus();e.setSelectionRange(0,0)})
  const expression=voice.getByRole('group',{name:'Voice expression'})
  await expression.locator('summary').filter({hasText:'All speech directions'}).click()
  const category=expression.getByRole('combobox',{name:'Direction category'}),cue=expression.getByRole('combobox',{name:'Speech direction'})
  await category.selectOption('reaction')
  await cue.locator('option[value="giggles"]').waitFor({state:'attached'})
  assert.equal(await cue.locator('option[value="giggles"]').isDisabled(),true)
  assert.equal(await category.locator('option').count(),5)
  await category.selectOption(group);await cue.selectOption(tag)
  await p.screenshot({path:out+'/direction-'+theme+'.png',animations:'disabled'})
  await p.setViewportSize({width:390,height:844});await btn('Insert direction',expression).scrollIntoViewIfNeeded()
  await btn('Insert direction',expression).click()
  assert.equal(await script.inputValue(),'['+tag+'] '+original)
  assert.ok(await voice.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  await p.screenshot({path:out+'/direction-phone-'+theme+'.png',animations:'disabled'})
  await p.setViewportSize({width:1480,height:960})
  await voice.getByLabel(/Send only the text above/).check();await voice.locator('.gen-submit button.gen-main').click()
  const audio=voice.locator('.gen-result audio');await audio.waitFor({timeout:150000})
  const proof=await audio.evaluate(async el=>{const a=new Uint8Array(await(await fetch(el.src)).arrayBuffer());const c=new AudioContext(),buf=await c.decodeAudioData(a.buffer.slice(0));await c.close();let encoded='';for(let i=0;i<a.length;i+=0x4000)encoded+=String.fromCharCode(...a.subarray(i,i+0x4000));return {duration:buf.duration,encoded:btoa(encoded)}})
  assert.ok(proof.duration>1&&proof.duration<25)
  const bytes=Buffer.from(proof.encoded,'base64');await writeFile(out+'/qwen-'+theme+'.wav',bytes)
  assert.equal(renders[0].engine,id);assert.equal(renders[0].prompt,'['+tag+'] '+original)
  await voice.getByLabel(/I checked the rights/).check();await btn('Add to timeline',voice).click();await voice.waitFor({state:'hidden'})
  await p.locator('.pm-sound[data-kind=voice] svg').waitFor();await saveLocal(p,false)
  assert.deepEqual(external,[]);assert.deepEqual(errors,[])
  console.log(theme,id,proof.duration,createHash('sha256').update(bytes).digest('hex'),'inserted timeline waveform')
  await p.close()
 }
}finally{await browser.close()}
