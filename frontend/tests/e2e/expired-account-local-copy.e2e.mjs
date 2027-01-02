// SYS-003. Real isolated account host and private installation, forced expiry
// only in its disposable fixture. No live identity, online service or secret
// is printed or copied into the evidence.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {build,children,home,launch,stopServers} from '../fixtures/account-lab.mjs'
import {button,plan,signIn,snapshot,route} from '../fixtures/account-client.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const out=process.env.STUDIO_RESULTS||'test-results/expired-account-local-copy'
await mkdir(out,{recursive:true})
try{
 const accounts=build('accounts','./internal/adapters/accounthost')
 const studio=build('studio','-tags','server','.')
 let service=await launch(accounts,'central'),origin=await launch(studio,'device',service)
 const servicePort=new URL(service).port, devicePort=new URL(origin).port
 const page=await browser.newPage({viewport:{width:1366,height:768},colorScheme:'light',locale:'en-GB',serviceWorkers:'block',acceptDownloads:true})
 page.setDefaultTimeout(15000)
 const errors=[],external=[],sync=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!==origin){external.push(u.hostname);return r.abort()}
   if(u.pathname.includes('/sync'))sync.push({path:u.pathname,method:r.request().method()})
   return r.continue()
 })
 const btn=n=>button(page,n),click=n=>btn(n).click()
 const homeReady=async()=>{await route(page,'home');await page.locator('.sh-home').waitFor()}
 const shot=async n=>{for(let i=0;i<3;i++){try{await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:out+'/'+n+'.png',animations:'disabled'});return}catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,300))}}}
 const saved=async(name)=>{
  await page.keyboard.press('Control+s')
  for(let i=0;i<100;i++){
   const rows=await snapshot(page,'projects'),found=rows.find(r=>r.name===name)
   if(found)return snapshot(page,'projects/'+found.id)
   await new Promise(r=>setTimeout(r,120))
  }
  assert.fail('Missing '+name)
 }
 async function newPoster(name,title){
  await homeReady()
  await page.locator('.home-primary').click();await page.locator('[data-format=posters]').click()
  await button(page.locator('.new-title'),'Blank poster').click()
  await page.locator('.pe-board').waitFor()
  await page.getByTitle('Project options').click();await page.getByLabel('Project name',{exact:true}).fill(name);await click('Rename')
  await page.getByTitle('Text',{exact:true}).first().click();await page.keyboard.press('Control+a');await page.keyboard.insertText(title);await page.keyboard.press('Control+Enter')
  await saveLocal(page)
  const p=await saved(name)
  assert.ok(p.pages[0].layers.some(l=>l.en===title))
  return p
 }
 async function signOut(){
  await homeReady();await click('Account menu')
  await button(page.locator('#ws-account-options'),'Sign out').click()
  await button(page.getByRole('dialog',{name:'Sign out of Verso?'}),'Sign out').click()
  await page.locator('.launch-head').waitFor()
 }
 // Create a distinct local named client while unauthenticated through actual
 // local workspace authority. Setup may use API (not the journey actions).
 await page.goto(origin+'/#home');await page.locator('.sh-home').waitFor()
 const billing=await page.request.get(origin+'/api/billing')
 const create=await page.request.post(origin+'/api/account/local-spaces/create',{headers:{'x-studio-workspace':billing.headers()['x-studio-workspace']},data:{name:'Offline Atelier',locale:'en',zone:'Africa/Lome'}})
 assert.ok(create.ok(),await create.text())
 const localId=(await create.json()).created
 const switched=await page.request.post(origin+'/api/account/local-spaces/switch',{headers:{'x-studio-workspace':billing.headers()['x-studio-workspace']},data:{id:localId}})
 assert.ok(switched.ok(),await switched.text())
 await page.reload();await homeReady()
 const localInitial=await newPoster('Local authorised draft','Work offline')
 await homeReady()
 await page.goto(origin+'/#settings');await plan(page)
 const a=await signIn(page,'traveller@example.test');await page.getByTitle('Close plan').click()
 const accountPoster=await newPoster('Private cloud draft','Protected account work')
 // Actual account local edit permission before the deliberately expired session.
 await page.getByTitle('Export',{exact:true}).first().click()
 const exp=page.locator('dialog.poster-output')
 await exp.waitFor()
 const choose=button(exp,'Save .verso copy')
 await choose.click()
 const permission=exp.getByRole('checkbox',{name:/permission/})
 if(await permission.isVisible())await permission.check()
 const [download]=await Promise.all([page.waitForEvent('download'),choose.click()])
 assert.equal(await download.failure(),null)
 // The authorised independent local copy is explicitly transferred later;
 // this is the actual editable project archive, not an invented cloud cache.
 const copyPath=join(out,'authorised-copy.verso');await download.saveAs(copyPath)
 await shot('account-before-expiry')
 await page.goto(origin+'/#settings')
 await button(page.locator('.ws-settings'),'Offline access').click()
 const offline=page.locator('.ds-offline');await offline.waitFor()
 await offline.getByText('Browser drafts are limited to guest designs.',{exact:true}).waitFor()
 const policy=await offline.innerText();await shot('declared-offline-policy')
 // Shut down only the isolated lab services. Expire only the fixture file.
 await stopServers(children.splice(0))
 const dir=createHash('sha256').update(service).digest('hex').slice(0,32)
 const sessionFile=join(home,'device','accounts',dir,'device-session.json')
 const record=JSON.parse(await readFile(sessionFile,'utf8'))
 assert.equal(record.AccountID,a);assert.ok(record.Token)
 record.Expiry=new Date(Date.now()-60_000).toISOString()
 await writeFile(sessionFile,JSON.stringify(record),{mode:0o600})
 origin=await launch(studio,'device',service,'',devicePort)
 await page.goto(origin+'/#home');await page.reload();await homeReady()
 await page.getByText('Local authorised draft',{exact:true}).first().waitFor()
 const unsigned=await page.request.get(origin+'/api/billing')
 assert.equal((await unsigned.json()).signedIn,false)
 const restored=JSON.parse(decodeURIComponent(unsigned.headers()['x-studio-local']))
 assert.equal(restored.id,localId)
 assert.deepEqual((await snapshot(page,'projects')).map(r=>r.id),[localInitial.id])
 assert.ok(await page.getByText('Private cloud draft',{exact:true}).count()===0)
 await shot('expired-local')
 // No server running: explicit standalone copy import under local client.
 await route(page,'projects')
 await click('Import / Open')
 const file=page.waitForEvent('filechooser')
 await button(page.getByRole('dialog'),'Import project').click()
 await (await file).setFiles(copyPath)
 const dialog=page.getByRole('dialog')
 const copy=button(dialog,'Import a copy')
 if(await copy.isVisible())await copy.click()
 await page.locator('.pe-board').waitFor()
 await page.keyboard.press('Control+s')
 let imported
 for(let n=0;n<100;n++){imported=(await snapshot(page,'projects')).find(r=>r.id!==localInitial.id);if(imported)break;await new Promise(r=>setTimeout(r,120))}
 assert.ok(imported);assert.notEqual(imported.id,accountPoster.id)
 await page.getByTitle('Select Protected account work',{exact:true}).first().click()
 await page.locator('.pe-inspect .ss-tabs').getByRole('button',{name:'Content',exact:true}).click()
 await page.getByLabel('Selected text',{exact:true}).fill('Local independent revision')
 await saveLocal(page)
 const revised=await snapshot(page,'projects/'+imported.id)
 assert.ok(revised.pages[0].layers.some(l=>l.en==='Local independent revision'))
 await shot('offline-local-revision')
 // Bring back the same isolated account service, no real external calls.
 service=await launch(accounts,'central',undefined,'',servicePort)
 await page.goto(origin+'/#settings');await plan(page)
 const b=await signIn(page,'other@example.test');assert.notEqual(a,b)
 assert.deepEqual(await snapshot(page,'projects'),[])
 await page.getByTitle('Close plan').click();await homeReady()
 assert.equal(await page.getByText('Private cloud draft',{exact:true}).count(),0)
 assert.equal(await page.getByText('Local authorised draft',{exact:true}).count(),0)
 await shot('other-account-empty')
 await signOut()
 await page.goto(origin+'/#home');await homeReady()
 assert.deepEqual((await snapshot(page,'projects/'+imported.id)).pages,revised.pages)
 await page.goto(origin+'/#settings');await plan(page)
 assert.equal(await signIn(page,'traveller@example.test'),a)
 const original=await snapshot(page,'projects/'+accountPoster.id)
 assert.deepEqual(original.pages,accountPoster.pages)
 assert.ok(!(await snapshot(page,'projects')).some(r=>r.id===imported.id))
 await page.getByTitle('Close plan').click();await homeReady()
 await page.getByText('Private cloud draft',{exact:true}).first().click()
 await page.locator('.pe-board canvas').first().waitFor()
 await page.getByTitle('Select Protected account work',{exact:true}).first().waitFor()
 await shot('original-account-unchanged')
 await signOut();await page.goto(origin+'/#home');await homeReady()
 assert.deepEqual((await snapshot(page,'projects/'+imported.id)).pages,revised.pages)
 await page.getByText(imported.name,{exact:true}).first().click()
 await page.locator('.pe-board canvas').first().waitFor()
 await page.getByTitle('Select Local independent revision',{exact:true}).first().waitFor()
 await shot('local-reopened-final')
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 await writeFile(join(out,'receipt.json'),JSON.stringify({localId,localInitial:localInitial.id,accountOriginal:accountPoster.id,independentCopy:imported.id,accountOriginalUnchanged:true,localRevisionRetained:true,otherAccountEmpty:true,declaredPolicy:policy,syncRequests:sync,externalRequests:external.length},null,2))
 console.log('SYS-003 cold expiry offline restored local client, explicit archive copy edited, different account isolated, original and local revision independently retained')
}finally{
 await browser.close()
 await stopServers(children)
 await rm(home,{recursive:true,force:true})
}
