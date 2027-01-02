// SYS-007: separate editor, workspace owner and platform plan administrator.
// Only disposable local account database and synthetic identities.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {build,children,home,launch,stopServers} from '../fixtures/account-lab.mjs'
import {button,plan,signIn,snapshot,route} from '../fixtures/account-client.mjs'
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const out=process.env.STUDIO_RESULTS||'test-results/administration-boundaries'
await mkdir(out,{recursive:true})
const errors=[],external=[]
try{
 const accounts=build('accounts','./internal/adapters/accounthost'),studio=build('studio','-tags','server','.')
 let service=await launch(accounts,'central')
 const origin=[await launch(studio,'owner',service),await launch(studio,'editor',service),await launch(studio,'administrator',service)]
 async function open(i,email){
  const page=await browser.newPage({viewport:{width:1366,height:768},colorScheme:'light',locale:'en-GB',serviceWorkers:'block'})
  page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin[i]?r.continue():(external.push(new URL(r.request().url()).hostname),r.abort()))
  await page.goto(origin[i]+'/#settings');await plan(page);const account=await signIn(page,email)
  await page.getByTitle('Close plan').click();await route(page,'home');await page.locator('.sh-home').waitFor()
  return {page,account}
 }
 const owner=await open(0,'manager@example.test'),member=await open(1,'member@example.test'),admin=await open(2,'administrator@example.test')
 const btn=(p,n)=>button(p,n).first()
 const shot=(p,n)=>p.screenshot({path:join(out,n+'.png'),animations:'disabled'})
 const read=(p,key)=>snapshot(p,key)
 const choose=async p=>{await btn(p,'Switch workspace').click();const dialog=p.getByRole('dialog',{name:'Switch workspace'});await dialog.locator('fieldset:enabled').waitFor();return dialog}
 const enter=async(p,b)=>{await Promise.all([p.waitForEvent('load'),b.click()]);await p.locator('.sh-home').waitFor()}
 const p=owner.page,m=member.page,a=admin.page
 await btn(await choose(p),'Add a client').click()
 await p.getByLabel('Organisation name').fill('Manager test studio')
 await enter(p,btn(p,'Create workspace'))
 const managerBefore=await read(p,'billing'),workspaceId=managerBefore.organisationId
 assert.notEqual(managerBefore.accountId,workspaceId)
 // Only the owner may change this named client; cancelling an invitation
 // does not create another member or send anything.
 await p.goto(origin[0]+'/#settings');await btn(p.locator('.ws-sections'),'Workspace').click()
 const members=p.locator('.ws-members'),dialog=p.getByRole('dialog')
 await btn(members,'Rename workspace').click();await dialog.getByLabel('Workspace name').fill('Manager test renamed')
 await btn(dialog,'Rename').click();await members.getByText('Manager test renamed',{exact:true}).waitFor()
 assert.equal((await read(p,'billing')).organisationId,workspaceId)
 await btn(members,'Invite member').click();await dialog.getByLabel('Email address').fill('member@example.test')
 await btn(dialog,'Cancel').click()
 assert.equal(await members.getByText('member@example.test').count(),0)
 await shot(p,'manager-cancelled-invitation')
 // The separate fixture member joins by an explicitly authorized test invite.
 await btn(members,'Invite member').click();await dialog.getByLabel('Email address').fill('member@example.test')
 await btn(dialog,'Send invitation').click();await members.getByText(/Invitation pending/).waitFor()
 const invitations=await choose(m);await btn(invitations,'Accept').click();await invitations.locator('fieldset:enabled').waitFor()
 await enter(m,invitations.getByRole('button',{name:/Manager test renamed/}).first())
 const editor=await read(m,'billing')
 assert.equal(editor.workspace.role,'editor')
 assert.equal(editor.organisationId,workspaceId)
 assert.ok(editor.workspace.actions.includes('projects.write'))
 assert.ok(!editor.workspace.actions.includes('channels.manage')&&!editor.workspace.actions.includes('jobs.approve'))
 await m.goto(origin[1]+'/#settings');await btn(m.locator('.ws-sections'),'Workspace').click()
 await m.locator('.ws-members').getByText(/Only the workspace owner/).waitFor()
 assert.equal(await btn(m,'Rename workspace').count(),0)
 assert.equal(await btn(m,'Invite member').count(),0)
 await shot(m,'member-workspace-restricted')
 await btn(m.locator('.ws-sections'),'Account').click()
 assert.equal(await btn(m,'Manage plan settings').count(),0)
 await shot(m,'member-plan-restricted')
 await m.goto(origin[1]+'/#channels')
 await m.getByText('Your publishing permissions',{exact:true}).waitFor()
 assert.equal(await m.locator('.cc-row').getByRole('button',{name:'Connect',exact:true}).count(),0)
 const permissions=m.locator('.cc-summary').filter({hasText:'Your publishing permissions'});assert.match(await permissions.innerText(),/Schedule/)
 assert.doesNotMatch(await permissions.innerText(),/Approve|Manage accounts/)
 const bill=await m.request.get(origin[1]+'/api/billing')
 const headers={'x-studio-workspace':bill.headers()['x-studio-workspace']}
 const denied=await m.request.get(origin[1]+'/api/account/policy',{headers})
 assert.equal(denied.status(),403)
 await shot(m,'member-channel-restricted')
 // Real starter entitlement, with an ordinary member's existing Free plan.
 await m.goto(origin[1]+'/#projects');await btn(m.locator('.ws-project'),'Starters').click()
 await m.getByRole('searchbox',{name:'Search starters and templates'}).fill('The Moon That Almost Missed Class')
 await m.locator('.official [data-starter="official:moon"] .sh-open').click()
 const locked=m.locator('dialog:has(.starter-expanded)')
 await btn(locked,'Compare plans').waitFor()
 assert.equal(await locked.getByRole('button',{name:'Use starter',exact:true}).count(),0)
 await shot(m,'locked-starter')
 await m.keyboard.press('Escape')
 // Verify a normal editable project remains available.
 await m.goto(origin[1]+'/#home');await m.locator('.home-primary').click()
 await m.locator('[data-format=posters]').click()
 await btn(m.locator('.new-title'),'Blank poster').click()
 await m.locator('.pe-board canvas').first().waitFor()
 await shot(m,'member-project-allowed')
 // Configure a different disposable platform-plan administrator, without
 // assigning that authority to the workspace owner or editor.
 const servicePort=new URL(service).port
 const serviceProcess=children[0]
 await stopServers([serviceProcess])
 service=await launch(accounts,'central',undefined,admin.account,servicePort)
 await a.goto(origin[2]+'/#settings');await a.reload()
 const membership=a.locator('.ws-membership')
 const action=btn(membership,'Manage plan settings');await action.waitFor()
 const state=()=>read(a,'account/policy')
 const initial=await state()
 await action.click()
 const settings=a.locator('.pa-simple:not(.pa-confirm)'),confirm=a.locator('.pa-confirm')
 const toggle=settings.getByLabel('Articles',{exact:true})
 await toggle.waitFor();await toggle.click();await btn(settings,'Cancel').click()
 assert.equal((await state()).version,initial.version)
 await action.click();await toggle.waitFor();await toggle.click()
 await btn(settings,'Review changes').click();await confirm.getByText(/Mini · Articles/).waitFor()
 await shot(a,'admin-confirmation')
 assert.ok(await btn(confirm,'Save changes').isDisabled())
 assert.equal((await state()).version,initial.version)
 await confirm.getByRole('checkbox').check();await btn(confirm,'Save changes').click()
 await settings.getByText('Published version '+(initial.version+1)).waitFor()
 const after=await state()
 assert.equal(after.version,initial.version+1)
 assert.equal(after.history[0].actor,admin.account)
 assert.deepEqual(after.history[0].changes,['mini · articles  '+initial.current.matrix.mini.articles+' → '+after.current.matrix.mini.articles])
 await shot(a,'admin-applied')
 // Workspace manager does not inherit the platform role.
 await p.goto(origin[0]+'/#settings');await p.reload()
 await btn(p.locator('.ws-sections'),'Account').click()
 assert.equal(await btn(p,'Manage plan settings').count(),0)
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 await writeFile(join(out,'receipt.json'),JSON.stringify({workspaceId,managerOwned:managerBefore.workspace.role,editorActions:editor.workspace.actions,adminActor:admin.account,policyBefore:initial.version,policyAfter:after.version,changes:after.history[0].changes,cancelledInviteNoMember:true,externalRequests:external.length},null,2))
 console.log('SYS-007 standard editor, workspace owner and separate plan admin; locked starter, restricted administration and confirmed audit only.')
}finally{await browser.close();await stopServers(children);await rm(home,{recursive:true,force:true})}
