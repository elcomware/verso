// SYS-002: actual local workspace and copy authority; only the unavailable
// native Google handoff boundary is simulated. No external provider request.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {button,snapshot} from '../fixtures/account-client.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS||'test-results/guest-auth-recovery'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1366,height:768},colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const calls=[],external=[],errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  let simulated=false,attempt=0
  await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root){external.push(u.hostname);return r.abort()}
   if(simulated&&u.pathname==='/api/billing'){
    const res=await r.fetch()
    const actual=await res.json()
    const {localProfile,accountId,workspace,organisationId,...guest}=actual
    return r.fulfill({response:res,json:{...guest,localGoogle:true,device:'linux',signedIn:false,accountEnabled:false}})
   }
   if(simulated&&u.pathname.startsWith('/api/account/google/')){
    const action=u.pathname.split('/').at(-1)
    calls.push(action)
    if(action==='status')return r.fulfill({json:{local:true,enabled:true,linked:false,drive:false}})
    assert.equal(req.method(),'POST')
    if(action==='start'){
     attempt++;assert.deepEqual(req.postDataJSON(),{mode:'login'})
     return r.fulfill({json:{native:true,url:''}})
    }
    if(action==='finish')return r.fulfill({status:attempt===1?403:503,json:{error:attempt===1?'Consent rejected':'Simulated connection failure'}})
    if(action==='cancel')return r.fulfill({json:{ok:true}})
    assert.fail('Unexpected provider request '+action)
   }
   return r.continue()
  })
  const click=n=>button(page,n).click(), home=()=>page.locator('.sh-home').waitFor()
  const welcome=async()=>{await page.goto(root+'/#welcome');await page.locator('.wel-card').waitFor()}
  const shot=n=>page.screenshot({path:out+'/'+theme+'-'+n+'.png',animations:'disabled'})
  await welcome()
  // Earlier theme uses a separate loopback store only if the runner starts a
  // fresh host; otherwise choose a distinct named profile for each theme.
  if(await button(page,'Create local profile').isVisible())await click('Create local profile')
  else{
   await click('Switch profile');await click('Create another profile')
  }
  const destination='Amé '+theme
  await page.getByLabel('Display name',{exact:true}).fill(destination)
  await click('Save and continue');await home()
  const expectedHeader=(await page.request.get(root+'/api/billing')).headers()['x-studio-local']
  assert.ok(expectedHeader)
  await welcome();await page.locator('.wel-guest').click();await home()
  const guestHeader=(await page.request.get(root+'/api/billing')).headers()['x-studio-local']
  assert.notEqual(guestHeader,expectedHeader)
  await page.locator('.home-primary').click();await page.locator('[data-format=posters]').click()
  await button(page.locator('.new-title'),'Blank poster').click()
  await page.locator('.pe-board').waitFor()
  const project='Guest auth '+theme
  await page.getByTitle('Project options').click()
  await page.getByLabel('Project name',{exact:true}).fill(project)
  await click('Rename')
  await page.getByTitle('Text',{exact:true}).first().click()
  await page.keyboard.press('Control+a');await page.keyboard.insertText('Garden hours');await page.keyboard.press('Control+Enter')
  await saveLocal(page)
  const rows=await snapshot(page,'projects'),id=rows.find(r=>r.name===project).id
  const initial=await snapshot(page,'projects/'+id)
  let expectedProject=initial, currentTitle='Garden hours'
  assert.ok(initial.pages[0].layers.some(l=>l.en==='Garden hours'))
  async function failure(expected,name){
   simulated=true
   await page.goto(root+'/#settings');await page.reload()
   await button(page.locator('.ws-settings'),'Account').click()
   const google=page.locator('.google-control')
   await shot('account-before-sign-in-'+expected)
   await button(google,'Sign in with Google').click()
   await google.getByRole('alert').waitFor()
   assert.equal(attempt,expected)
   assert.ok(!(await snapshot(page,'billing')).signedIn)
   await shot(name)
   // End the provider simulation; no identity or generation was changed.
   simulated=false
   await page.goto(root+'/#home');await page.reload();await home()
   assert.deepEqual((await snapshot(page,'projects/'+id)).pages,expectedProject.pages)
   await page.getByText(project,{exact:true}).first().click()
   await page.locator('.pe-board').waitFor()
   await page.getByTitle('Select '+currentTitle,{exact:true}).first().click()
   await page.locator('.pe-inspect .ss-tabs').getByRole('button',{name:'Content',exact:true}).click()
   currentTitle=expected===1?'Garden hours revised':'Garden hours confirmed'
   await page.getByLabel('Selected text',{exact:true}).fill(currentTitle)
   await saveLocal(page)
   expectedProject=await snapshot(page,'projects/'+id)
   assert.ok(expectedProject.pages[0].layers.some(l=>l.en===currentTitle))
   await shot(name+'-edited')
  }
  await failure(1,'denied')
  await failure(2,'connection-failure')
  await page.goto(root+'/#home');await home()
  await click('Account menu');await click('Back to start')
  const transfer=page.getByRole('dialog',{name:'Keep your projects'})
  await button(transfer,'Save to a profile').click()
  await transfer.getByLabel('Guest poster',{exact:true}).selectOption(id)
  await transfer.getByLabel('Destination profile',{exact:true}).selectOption({label:destination})
  // Existing real copy permission, no cloud link.
  await button(transfer,'Copy poster').click()
  await transfer.getByText('Copied to '+destination+'. Original kept.',{exact:true}).waitFor()
  assert.equal((await snapshot(page,'projects')).filter(r=>r.name===project).length,1)
  await Promise.all([page.waitForEvent('load'),button(transfer,'Open destination profile').click()]);await home()
  const actualProfile=await page.request.get(root+'/api/billing')
  assert.equal(actualProfile.headers()['x-studio-local'],expectedHeader)
  assert.notEqual(actualProfile.headers()['x-studio-local'],guestHeader)
  const localIdentity=expectedHeader==='personal'?{id:'personal',name:destination}:JSON.parse(decodeURIComponent(expectedHeader))
  assert.equal(localIdentity.name,destination)
  const copies=(await snapshot(page,'projects')).filter(r=>r.name===project)
  assert.equal(copies.length,1)
  assert.ok((await snapshot(page,'projects/'+copies[0].id)).pages[0].layers.some(l=>l.en==='Garden hours confirmed'))
  await page.reload();await home()
  const reopenedProfile=await page.request.get(root+'/api/billing')
  assert.equal(reopenedProfile.headers()['x-studio-local'],expectedHeader)
  assert.equal((await snapshot(page,'projects')).filter(r=>r.name===project).length,1)
  assert.ok(!(await snapshot(page,'billing')).signedIn)
  await page.getByText(project,{exact:true}).first().click()
  await page.locator('.pe-board canvas').first().waitFor()
  await page.getByTitle('Select Garden hours confirmed',{exact:true}).first().waitFor()
  await shot('local-copy-reopened')
  assert.deepEqual(external,[])
  assert.deepEqual(errors,[])
  await writeFile(out+'/'+theme+'-receipt.json',JSON.stringify({theme,id,copy:copies[0].id,attempt,calls,external,localOnly:true,destination:localIdentity.name,destinationId:localIdentity.id},null,2))
  console.log(theme,'SYS-002 real guest draft retained through denial and connection failure; one local editable copy, no cloud link')
  await page.close()
 }
}finally{await browser.close()}
