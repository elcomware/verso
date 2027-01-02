// Contract UI proof only. Browser fixtures stand in for a connected account.
// No actual provider key, request, fee or generated Google audio.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
  let connected=false;const submitted=[],external=[],errors=[]
  const engines=['en','fr'].flatMap(language=>[{name:'Charon',gender:'male'},{name:'Gacrux',gender:'female'}].map(v=>({id:'gemini.'+language+'.'+v.name,kind:'voice',model:v.name+' · '+language.toUpperCase(),provider:'Gemini',language,gender:v.gender,expression:true,directionMode:'gemini',format:'WAV',licence:'Google account terms — test fixture'})))
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',async r=>{
   const url=new URL(r.request().url())
   if(url.origin!==base){external.push(url.hostname);return r.abort()}
   const path=url.pathname
   if(path.endsWith('/generation/gemini'))return r.fulfill({json:{connected,engines:connected?engines:[]}})
   if(path.endsWith('/generation/gemini/connect')){
    assert.equal(r.request().postDataJSON().key,'test_fixture_key_only_no_provider')
    connected=true;return r.fulfill({status:204})
   }
   if(path.endsWith('/generation/gemini/disconnect')){connected=false;return r.fulfill({status:204})}
   if(path.endsWith('/generation/engines')){
    const res=await r.fetch(),data=await res.json();return r.fulfill({response:res,json:{...data,engines:[...data.engines,...(connected?engines:[])]}})
   }
   if(path.endsWith('/generation/render')){submitted.push(r.request().postDataJSON());return r.fulfill({status:400})}
   return r.continue()
  })
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first()
  await p.goto(base+'/#videos');await btn('Blank video',p.locator('.new-title')).click()
  await p.locator('.sv-modes [data-stage="video"]').click();await btn('Write a title').click();await p.getByLabel('Scene text',{exact:true}).fill('Provider consent')
  await btn('Voiceover').click();await btn('Voice studio').click()
  const voice=p.getByRole('dialog',{name:'Voice studio'});await btn('Browse and download voices',voice).click()
  await btn('Expressive online voices · Google Gemini Show',voice).click()
  await voice.getByLabel('Gemini API key',{exact:true}).fill('test_fixture_key_only_no_provider')
  await btn('Connect Google',voice).click()
  await voice.getByLabel('Gemini voice language').selectOption('fr')
  await voice.getByLabel('Gemini voice gender').selectOption('female')
  const row=voice.locator('.gen-voice').filter({hasText:'Gacrux · FR'})
  await row.waitFor();assert.equal(await voice.locator('.gen-voice').filter({hasText:'Charon · FR'}).count(),0)
  assert.equal(submitted.length,0)
  await p.screenshot({path:out+'/account-fixture-'+theme+'.png',animations:'disabled'})
  await btn('Select',row).click()
  const editor=voice.getByLabel('Voice-over script'),generate=voice.locator('.gen-submit button.gen-main')
  await editor.fill('Bonjour. [giggles] [whispers] Écoutez.')
  await voice.getByText(/free-tier text may be used/).waitFor()
  assert.equal(await generate.isEnabled(),false)
  await voice.getByLabel(/Send this text to Google Gemini/).check()
  const provider=voice.getByRole('combobox',{name:'Provider & model'})
  await provider.selectOption('gemini.en.Charon')
  assert.equal(await generate.isEnabled(),false,'Consent must reset when provider or voice changes')
  await voice.getByLabel(/Send this text to Google Gemini/).check()
  await generate.click()
  await voice.getByRole('alert').waitFor()
  assert.equal(submitted.length,1);assert.equal(submitted[0].engine,'gemini.en.Charon');assert.equal(submitted[0].prompt,'Bonjour. [giggles] [whispers] Écoutez.')
  assert.deepEqual(external,[]);assert.deepEqual(errors,[])
  await p.close()
  console.log(theme,'connected-account UI fixture, gender/language choice and explicit consent reset verified; no provider contacted')
 }
}finally{await browser.close()}
