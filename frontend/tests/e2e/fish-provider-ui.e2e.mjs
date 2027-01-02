// Contract UI proof only. Browser fixtures stand in for a connected account.
// No actual provider key, request, fee or generated Fish audio.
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
  const engines=['en','fr'].flatMap(language=>[{name:'Narrator',gender:'male'},{name:'Storyteller',gender:'female'}].map(v=>({id:'fish.'+language+'.'+v.name,kind:'voice',model:v.name+' · '+language.toUpperCase(),provider:'Fish Audio',language,gender:v.gender,expression:true,directionMode:'fish',format:'WAV',licence:'Fish free audition — test fixture'})))
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',async r=>{
   const url=new URL(r.request().url())
   if(url.origin!==base){external.push(url.hostname);return r.abort()}
   const path=url.pathname
   if(path.endsWith('/generation/fish'))return r.fulfill({json:{connected,engines:connected?engines:[]}})
   if(path.endsWith('/generation/fish/connect')){
    assert.equal(r.request().postDataJSON().key,'test_fixture_key_only_no_provider')
    connected=true;return r.fulfill({status:204})
   }
   if(path.endsWith('/generation/fish/disconnect')){connected=false;return r.fulfill({status:204})}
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
  await btn('Expressive online voices · Fish Audio Show',voice).click({timeout:5000})
  await voice.getByLabel('Fish Audio API key',{exact:true}).fill('test_fixture_key_only_no_provider')
  await btn('Connect Fish Audio',voice).click()
  await voice.getByLabel('Fish Audio voice language').selectOption('fr')
  await voice.getByLabel('Fish Audio voice gender').selectOption('female')
  const row=voice.locator('.gen-voice').filter({hasText:'Storyteller · FR'})
  await row.waitFor();assert.equal(await voice.locator('.gen-voice').filter({hasText:'Narrator · FR'}).count(),0)
  assert.equal(submitted.length,0)
  const searchBox=await voice.getByLabel('Search voices',{exact:true}).boundingBox()
  const googleBox=await btn('Expressive online voices · Google Gemini Show',voice).boundingBox()
  assert.ok(searchBox&&googleBox&&searchBox.y+searchBox.height<=googleBox.y,'Offline search overlaps online provider row')
  await p.screenshot({path:out+'/fish-account-fixture-'+theme+'.png',animations:'disabled'})
  await p.setViewportSize({width:390,height:844})
  await btn('Select',row).scrollIntoViewIfNeeded()
  const panel=await row.boundingBox(),chooseBox=await btn('Select',row).boundingBox()
  assert.ok(panel&&chooseBox&&panel.x>=0&&panel.x+panel.width<=390&&chooseBox.x+chooseBox.width<=390,'Fish voice row overflows phone')
  await p.screenshot({path:out+'/fish-account-phone-'+theme+'.png',animations:'disabled'})
  await p.setViewportSize({width:1480,height:960})
  await btn('Select',row).click()
  const editor=voice.getByLabel('Voice-over script'),generate=voice.locator('.gen-submit button.gen-main')
  await editor.fill('Bonjour. [giggles] [whispers] Écoutez.')
  await voice.getByText(/testing and development only/).waitFor()
  assert.equal(await generate.isEnabled(),false)
  await voice.getByLabel(/Send this text to Fish Audio/).check()
  const provider=voice.getByRole('combobox',{name:'Provider & model'})
  await provider.selectOption('fish.en.Narrator')
  assert.equal(await generate.isEnabled(),false,'Consent must reset when provider or voice changes')
  await voice.getByLabel(/Send this text to Fish Audio/).check()
  await generate.click()
  await voice.getByRole('alert').waitFor()
  assert.equal(submitted.length,1);assert.equal(submitted[0].engine,'fish.en.Narrator');assert.equal(submitted[0].prompt,'Bonjour. [giggles] [whispers] Écoutez.')
  assert.deepEqual(external,[]);assert.deepEqual(errors,[])
  await p.close()
  console.log(theme,'connected-account UI fixture, gender/language choice and explicit consent reset verified; no provider contacted')
 }
}finally{await browser.close()}
