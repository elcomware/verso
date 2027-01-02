// SYS-008: isolated owner/member, real workspace service, actual local
// client content and search. No client contact, live provider or publishing.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {build,children,home,launch,stopServers} from '../fixtures/account-lab.mjs'
import {button,plan,signIn,snapshot,route} from '../fixtures/account-client.mjs'
import {createProject} from '../../src/features/projects/model.ts'
import {neutral} from '../../src/features/brand/brand.ts'
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const out=process.env.STUDIO_RESULTS||'test-results/workspace-revocation-search'
await mkdir(out,{recursive:true})
const errors=[],external=[]
try{
 const accounts=build('accounts','./internal/adapters/accounthost'),studio=build('studio','-tags','server','.')
 const service=await launch(accounts,'central')
 const ownerOrigin=await launch(studio,'owner',service),memberOrigin=await launch(studio,'member',service)
 async function login(origin,email){
  const page=await browser.newPage({viewport:{width:1366,height:768},locale:'en-GB',colorScheme:'light',serviceWorkers:'block'})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(external.push(new URL(r.request().url()).hostname),r.abort()))
  await page.goto(origin+'/#settings');await plan(page);await signIn(page,email)
  await page.getByTitle('Close plan').click();await route(page,'home');await page.locator('.sh-home').waitFor()
  return page
 }
 const owner=await login(ownerOrigin,'owner@example.test'),member=await login(memberOrigin,'editor@example.test')
 const btn=(page,name)=>button(page,name).first()
 async function credentials(page,origin){const r=await page.request.get(origin+'/api/billing');return {profile:await r.json(),headers:{'x-studio-workspace':r.headers()['x-studio-workspace']}}}
 const shot=(page,name)=>page.screenshot({path:join(out,name+'.png'),animations:'disabled'})
 async function chooser(page){await btn(page,'Switch workspace').click();const d=page.getByRole('dialog',{name:'Switch workspace'});await d.locator('fieldset:enabled').waitFor();return d}
 async function enter(page,target){await Promise.all([page.waitForEvent('load'),target.click()]);await page.locator('.sh-home').waitFor()}
 const personalInfo=await credentials(member,memberOrigin)
 const personal=createProject()
 personal.name='Personal continuity';personal.pages[0].en.title='Personal continuity'
 const savedPersonal=await member.request.put(memberOrigin+'/api/projects/'+personal.id,{data:personal,headers:personalInfo.headers})
 assert.ok(savedPersonal.ok(),await savedPersonal.text())
 const before=await snapshot(member,'projects/'+personal.id)
 const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
 const personalDigest=digest(before.pages)
 const workspaces=await chooser(owner)
 await btn(workspaces,'Add a client').click()
 await owner.getByLabel('Organisation name').fill('Closed client lab')
 await enter(owner,btn(owner,'Create workspace'))
 const ownerScope=await credentials(owner,ownerOrigin)
 const client=createProject();client.name='Closed client unique poster';client.pages[0].en.title='Closed client unique poster'
 const saved=await owner.request.put(ownerOrigin+'/api/projects/'+client.id,{data:client,headers:ownerScope.headers})
 assert.ok(saved.ok(),await saved.text())
 const meta=await saved.json()
 const sync=await owner.request.post(ownerOrigin+'/api/project-sync/'+client.id,{data:{enabled:true,revision:meta.revision},headers:ownerScope.headers})
 assert.equal((await sync.json()).state,'synced')
 await owner.reload();await owner.locator('.sh-home').waitFor()
 await btn(await chooser(owner),'Manage Closed client lab').click()
 await owner.getByLabel('Verso account email').fill('editor@example.test')
 await btn(owner,'Invite').click()
 await owner.getByText(/Invitation pending/).waitFor()
 const incoming=await chooser(member)
 await btn(incoming,'Accept').click();await incoming.locator('fieldset:enabled').waitFor()
 await enter(member,incoming.getByRole('button',{name:/Closed client lab/}).first())
 const scoped=await credentials(member,memberOrigin)
 assert.equal(scoped.profile.workspace.role,'editor')
 assert.equal(scoped.profile.organisationId,ownerScope.profile.organisationId)
 // Real local kit and asset in the client-specific device store; synthetic
 // fixture setup does not create or expose remote resources by default.
 const brand={...neutral,name:'Closed client brand kit'}
 const kit=await member.request.put(memberOrigin+'/api/kits',{headers:scoped.headers,data:{brand,packs:[]}})
 assert.ok(kit.ok(),await kit.text())
 await member.goto(memberOrigin+'/#media')
 await member.getByLabel('Upload images',{exact:true}).setInputFiles({name:'Closed client unique asset.jpg',mimeType:'image/jpeg',buffer:await readFile('../assets/builtin/images/photographs/chair.jpg')})
 const importDialog=member.getByRole('dialog',{name:'Import images'})
 await importDialog.getByRole('checkbox').check()
 await btn(importDialog,'Import 1 file').click()
 await importDialog.waitFor({state:'hidden'})
 await member.getByText('Closed client unique asset',{exact:false}).first().waitFor()
 await shot(member,'client-asset-present')
 assert.equal((await snapshot(member,'kits')).brand.name,'Closed client brand kit')
 await member.goto(memberOrigin+'/#home');await member.locator('.sh-home').waitFor()
 const search=async(q,found)=>{
  await btn(member,'Search Verso Ctrl K').click()
  const input=member.locator('.ft input');await input.fill(q)
  if(found)await member.getByRole('button',{name:q,exact:true}).first().waitFor()
  else{
   await member.locator('.ft-list').waitFor()
   assert.ok(!(await member.locator('.ft-run:not([data-access="assets.online"])').evaluateAll(e=>e.map(b=>b.getAttribute('aria-label')||b.textContent))).some(n=>n.toLowerCase().includes(q.toLowerCase())))
  }
 }
 await search(client.name,true);await shot(member,'client-search-before')
 await member.getByRole('button',{name:client.name,exact:true}).click()
 await member.locator('.pe-board canvas').first().waitFor()
 await shot(member,'client-editor-before')
 await owner.reload();await owner.locator('.sh-home').waitFor()
 await btn(await chooser(owner),'Manage Closed client lab').click()
 await btn(owner,'Remove editor@example.test').click()
 await btn(owner,'Remove access').click()
 await owner.getByText('Membership updated.',{exact:true}).waitFor()
 const event=new Date().toISOString()
 // Actual attempted edit after revocation; preserve visible failure and do not
 // dispatch an export or publish from the restricted account.
 await member.getByTitle('Project options').click()
 await member.getByLabel('Project name',{exact:true}).fill('Revoked edit must not persist')
 const refused=member.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/'));await btn(member,'Rename').click();await member.keyboard.press('Control+s')
 const failedEdit=await refused;assert.equal(failedEdit.status(),403)
 await member.getByText('Workspace unavailable',{exact:true}).waitFor()
 assert.equal(await member.getByTitle('Export',{exact:true}).count(),0)
 await shot(member,'revoked-edit-denied')
 // Real stale-generation calls from the now-revoked editor's scoped client.
 const denied=await member.request.put(memberOrigin+'/api/projects/'+client.id,{headers:scoped.headers,data:await snapshot(owner,'projects/'+client.id).catch(()=>({...client,revision:meta.revision}))})
 assert.equal(denied.status(),403)
 assert.equal((await snapshot(owner,'projects/'+client.id)).name,client.name)
 for(const endpoint of ['projects','kits','media']){
  const r=await member.request.get(memberOrigin+'/api/'+endpoint,{headers:scoped.headers})
  assert.equal(r.status(),403,endpoint+' must be denied')
 }
 await member.reload()
 await btn(member,'Switch workspace').waitFor()
 await shot(member,'revoked-access')
 assert.equal(await member.getByTitle('Export',{exact:true}).count(),0)
 await enter(member,(await chooser(member)).getByRole('button',{name:/Personal workspace/}).first())
 assert.equal(await member.getByText(client.name,{exact:true}).count(),0)
 await search(client.name,false);await shot(member,'client-search-after');await member.locator('.ft input').press('Escape')
 await search('Closed client unique asset',false);await member.locator('.ft input').press('Escape')
 assert.equal((await snapshot(member,'kits')).brand,null)
 await member.goto(memberOrigin+'/#media')
 assert.equal(await member.getByText('Closed client unique asset',{exact:false}).count(),0)
 await member.goto(memberOrigin+'/#brand')
 assert.equal(await member.getByText('Closed client brand kit',{exact:true}).count(),0)
 const after=await snapshot(member,'projects/'+personal.id)
 assert.equal(digest(after.pages),personalDigest)
 await member.goto(memberOrigin+'/#home');await member.getByText('Personal continuity',{exact:true}).first().waitFor()
 await shot(member,'personal-retained')
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 await writeFile(join(out,'receipt.json'),JSON.stringify({event,clientId:client.id,personalId:personal.id,personalDigest,deniedStatus:denied.status(),clientResultGone:true,clientAssetGone:true,clientKitGone:true,externalRequests:external.length},null,2))
 console.log('SYS-008 client access revoked while editor open; legacy scope denied; refreshed search, media and brand exclude client; personal digest intact')
}finally{await browser.close();await stopServers(children);await rm(home,{recursive:true,force:true})}
