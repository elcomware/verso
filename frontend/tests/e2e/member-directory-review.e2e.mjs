// Four genuine local-fixture accounts and one pending invitation. The central
// service and all installations are disposable loopback only; no real email.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {build,children,home,launch,stopServers} from '../fixtures/account-lab.mjs'
import {button,plan,signIn,route} from '../fixtures/account-client.mjs'
const out=process.env.STUDIO_RESULTS||'test-results/member-directory-review'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const external=[],errors=[]
const users=[
 {name:'owner',email:'owner@example.test',role:'owner'},
 {name:'editor',email:'editor@example.test',role:'editor',label:'Editor'},
 {name:'brand',email:'brand@example.test',role:'brand-manager',label:'Brand manager'},
 {name:'reviewer',email:'reviewer@example.test',role:'reviewer',label:'Reviewer'},
 {name:'pending',email:'pending@example.test',role:'editor',label:'Editor'},
]
const team='Collective Studio'
async function status(p){const r=await p.request.get(new URL('/api/billing',p.url()).href);return {value:await r.json(),headers:{'X-Studio-Workspace':r.headers()['x-studio-workspace']}}}
async function list(p){const toggle=button(p,'Switch workspace')
 if(!await toggle.isVisible())await p.getByTitle('Toggle sidebar').click()
 await toggle.click()
 const dialog=p.getByRole('dialog',{name:'Switch workspace'})
 await dialog.locator('fieldset:enabled').waitFor();return dialog}
async function enter(p,control){await Promise.all([p.waitForEvent('load'),control.click()])}
try{
 const accounts=build('accounts','./internal/adapters/accounthost'),studio=build('studio','-tags','server','.')
 const service=await launch(accounts,'central')
 for(const u of users){
  u.url=await launch(studio,u.name,service)
  const p=u.page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:'light',locale:'en-GB',serviceWorkers:'block'})
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>new URL(r.request().url()).origin===u.url?r.continue():(external.push(new URL(r.request().url()).hostname),r.abort()))
  await p.goto(u.url+'/#settings');await plan(p);await signIn(p,u.email)
  await p.getByTitle('Close plan').click();await route(p,'home');await p.locator('.sh-home').waitFor()
 }
 const owner=users[0].page,dialog=await list(owner)
 await button(dialog,'Add a client').click();await owner.getByLabel('Organisation name',{exact:true}).fill(team)
 await enter(owner,button(owner,'Create workspace'))
 await owner.locator('.ss-home').waitFor()
 const original=await status(owner),id=original.value.organisationId
 assert.ok(id);assert.ok(original.value.workspace.actions.includes('members.manage'))
 await owner.goto(users[0].url+'/#settings');await button(owner.locator('.ws-sections'),'Workspace').click()
 const members=owner.locator('.ws-members'),review=owner.getByRole('dialog')
 await members.getByText(users[0].email,{exact:true}).waitFor()
 for(const u of users.slice(1)){
  await button(members,'Invite member').click();await review.getByLabel('Email address').fill(u.email)
  await review.getByRole('radio',{name:new RegExp(u.label)}).check()
  await button(review,'Send invitation').click();await members.getByText(u.email,{exact:true}).waitFor()
 }
 assert.equal(await members.getByText(/Invitation pending · Expires/).count(),4)
 for(const u of users.slice(1,4)){
  const p=u.page,d=await list(p)
  await d.getByText(/Expires /).waitFor()
  await button(d,'Accept').click();await d.locator('fieldset:enabled').waitFor()
  await enter(p,d.locator('.org-select').filter({hasText:team}))
  await p.waitForFunction(async id=>(await(await fetch('/api/billing',{cache:'no-store'})).json()).organisationId===id,id)
  const s=await status(p),grants=s.value.workspace.actions
  assert.equal(s.value.organisationId,id);assert.equal(s.value.workspace.role,u.role)
  assert.ok(!grants.includes('members.manage')&&!grants.includes('jobs.approve')&&!grants.includes('channels.manage'))
  assert.equal(grants.includes('kits.publish'),u.role==='brand-manager')
  assert.equal(grants.includes('projects.write'),u.role!=='reviewer')
  assert.ok(grants.includes('jobs.comment'));console.log('Accepted',u.role)
  const directory=await p.request.get(u.url+'/api/account/organisations/members/'+id,{headers:s.headers})
  assert.equal(directory.status(),403)
  const projects=await p.request.get(u.url+'/api/projects',{headers:s.headers})
  assert.equal(projects.status(),u.role==='reviewer'?403:200)
  await p.goto(u.url+'/#settings')
  if(u.role!=='reviewer'){
    await button(p.locator('.ws-sections'),'Workspace').click()
    await p.locator('.ws-members').getByText(/Only the workspace owner/).waitFor()
  }else await p.getByRole('heading').first().waitFor()
  assert.equal(await p.locator('.ws-members').getByRole('button',{name:'Invite member',exact:true}).count(),0)
 }
 const pending=users[4].page,pendingState=await status(pending)
 const refused=await pending.request.post(users[4].url+'/api/account/organisations/switch',{headers:pendingState.headers,data:{id}})
 assert.equal(refused.status(),403)
 assert.notEqual((await status(pending)).value.organisationId,id)
 await button(members,'Refresh').click()
 await members.getByRole('combobox',{name:'Role for '+users[2].email}).waitFor()
 for(const u of users.slice(1,4)){
  assert.equal(await members.getByRole('combobox',{name:'Role for '+u.email}).inputValue(),u.role)
 }
 await owner.waitForFunction(()=>document.querySelectorAll('.ws-members button').length>0&&
  [...document.querySelectorAll('.ws-members small')].filter(el=>el.textContent.includes('Invitation pending')).length===1)
 for(const theme of ['light','dark']){
  await owner.emulateMedia({colorScheme:theme});await owner.setViewportSize({width:1480,height:960})
  await owner.locator('.ss-body').evaluate(el=>el.scrollTop=0)
  await members.getByText(users[0].email,{exact:true}).scrollIntoViewIfNeeded()
  await owner.screenshot({path:join(out,'members-'+theme+'.png'),animations:'disabled'})
  await owner.setViewportSize({width:390,height:844})
  assert.ok(await members.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  assert.ok(await members.locator('.wm-person-row>span>strong').evaluateAll(titles=>titles.length===5&&titles.every(el=>getComputedStyle(el).whiteSpace==='normal'&&el.scrollWidth<=el.clientWidth+1)))
  await members.getByText(users[4].email,{exact:true}).scrollIntoViewIfNeeded()
  await owner.screenshot({path:join(out,'members-phone-'+theme+'.png'),animations:'disabled'})
 }
 await owner.setViewportSize({width:1480,height:960})
 const pendingRow=members.locator('.wm-person-row').filter({hasText:users[4].email})
 await button(pendingRow,'Cancel invitation').click();await button(review,'Cancel invitation').click()
 await pendingRow.waitFor({state:'hidden'})
 for(const u of users.slice(1,4))await members.getByText(u.email,{exact:true}).waitFor()
 assert.deepEqual(external,[]);assert.deepEqual(errors,[])
 console.log('Real local account directory: owner, editor, brand manager, reviewer, and unaccepted invitation; role boundaries and owner-only directory verified, both themes and mobile.')
}finally{await browser.close();await stopServers(children);await rm(home,{recursive:true,force:true})}
