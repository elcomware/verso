// The portal and its grants exist only in a disposable browser context.
// Every non-local request is intercepted. No account or publishing writes.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const portal='https://access.example.test/authorize'
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const context=await browser.newContext({viewport:{width:1480,height:960},deviceScaleFactor:2,serviceWorkers:'block'})
  const page=await context.newPage()
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const get=async path=>(await page.request.get(root+'/api/'+path)).json()
  const original=await get('channels')
  const realTargets=await get('channels/profiles')
  const test=structuredClone(original)
  const linkedin=test.find(c=>c.id==='linkedin')
  const account='urn:li:organization:420'
  const identity={subject:account,account,role:'administrator',permissions:['w_organization_social','image-owner'],expiresAt:'2041-01-01T00:00:00Z'}
  const targets=[{channel:'facebook',id:'studio',name:'Studio visits',kind:'page',handle:'@studio-preview'},
    {channel:'instagram',id:'field',name:'Field Notes',kind:'profile',handle:'@field-notes'}]
  let fixture=false
  await context.route('**/*',r=>{
    const req=r.request()
    const u=new URL(req.url())
    if(u.origin!==root){
      if(u.origin===new URL(portal).origin&&u.pathname==='/authorize'&&req.method()==='GET'){
        return r.fulfill({contentType:'text/html',body:'<title>Isolated approval fixture</title>'})
      }
      return r.abort()
    }
    if(req.method()!=='GET'&&u.pathname.startsWith('/api/channels')){
      errors.push('Unexpected account write');return r.abort()
    }
    if(fixture&&u.pathname==='/api/channels/authorization/linkedin')return r.fulfill({json:{portal}})
    if(fixture&&u.pathname==='/api/channels')return r.fulfill({json:test})
    if(fixture&&u.pathname==='/api/channels/profiles')return r.fulfill({json:targets})
    return r.continue()
  })
  const main=page.locator('.channel-center')
  const dialog=page.getByRole('dialog')
  const button=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true})
  const click=(name,scope)=>button(name,scope).click()
  const capture=async id=>{
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme})
      await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
      await page.evaluate(()=>document.fonts.ready)
      await page.evaluate(()=>Promise.all([...document.querySelectorAll('.channel-center img')].map(i=>i.decode())))
      // A disclosure can leave a hidden transition's finished promise pending.
      // Wait for active transitions for at most half a second, then let
      // Playwright's animations-disabled screenshot settle the finite ones.
      await page.evaluate(()=>Promise.race([
        Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))),
        new Promise(resolve=>setTimeout(resolve,500))
      ]))
      assert.ok(await main.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await page.mouse.move(1,1)
      if(id==='pubConnect'||id==='pubAuth'){
        const portal=await page.locator('dialog[open]:has(.cc-connect)').evaluate(el=>({
          panel:getComputedStyle(el).backgroundColor,blur:getComputedStyle(el,'::backdrop').backdropFilter,
        }))
        assert.equal(portal.panel,colorScheme==='dark'?'rgb(25, 29, 29)':'rgb(250, 250, 247)')
        assert.equal(portal.blur,'blur(3px)','Keep real provider selection and authorisation dialogs on the neutral blurred overlay')
      }
      await page.screenshot({path:out+'/'+id+'-'+colorScheme+'.png',animations:'disabled'})
      console.log(colorScheme,id)
    }
  }
  await page.goto(root+'/#home')
  await click('Connected accounts',page.locator('.ss-side'))
  await page.waitForURL('**/#channels')
  await main.locator('.cc-list').first().waitFor()
  await click('Connect account',main)
  const choose=()=>dialog.locator('.cc-choices button').filter({hasText:'LinkedIn'}).click()
  await choose()
  await dialog.getByText(/Browser authorisation is unavailable/).waitFor()
  assert.equal(await button('Continue in browser').count(),0)
  await click('Manual profile')
  await page.locator('.sc-network[aria-pressed=true]').waitFor()
  await click('Close accounts')
  assert.deepEqual(await get('channels'),original)
  fixture=true
  await page.reload()
  await click('Connect account',main)
  const primary=dialog.locator('.cc-choices>button')
  assert.deepEqual(await primary.evaluateAll(rows=>rows.map(row=>row.dataset.channel)),['linkedin','facebook','instagram'])
  const additional=dialog.locator('.cc-more-providers')
  assert.equal(await additional.getAttribute('open'),null)
  const countGeometry=await additional.locator('summary').evaluate(el=>{
    const count=el.querySelector('.cc-provider-count'),range=document.createRange()
    range.selectNodeContents(el.firstChild)
    const label=range.getBoundingClientRect(),value=count.getBoundingClientRect()
    return {labelY:(label.top+label.bottom)/2,countY:(value.top+value.bottom)/2,labelRight:label.right,countLeft:value.left,summaryDisplay:getComputedStyle(el).display,summaryDirection:getComputedStyle(el).flexDirection,summaryWidth:el.clientWidth,countDisplay:getComputedStyle(count).display,countPosition:getComputedStyle(count).position}
  })
  assert.ok(Math.abs(countGeometry.labelY-countGeometry.countY)<3 && countGeometry.countLeft>=countGeometry.labelRight-1,'Remaining provider count is inline with its disclosure label: '+JSON.stringify(countGeometry))
  await additional.locator('summary').click()
  const other=additional.locator('[data-channel=mastodon]')
  assert.ok(await other.isVisible(),'Other real services remain accessible')
  await additional.locator('summary').click()
  assert.equal(await other.isVisible(),false)
  await capture('pubConnect')
  await choose()
  await button('Continue in browser').waitFor()
  await dialog.getByLabel('Account type').selectOption('1')
  await dialog.getByText('w_member_social').waitFor()
  await click('Cancel')
  assert.equal(linkedin.connected,false)
  const launch=async (fresh=true)=>{
    if(fresh){await click('Connect account',main);await choose()}
    const [popup]=await Promise.all([page.waitForEvent('popup'),click('Continue in browser')])
    await popup.waitForLoadState()
    const args=Object.fromEntries(new URL(popup.url()).searchParams)
    assert.equal(args.origin,root)
    assert.equal(args.channel,'linkedin')
    assert.equal(args.scope,'organization')
    assert.ok(args.state.length>=32)
    return {popup,args}
  }
  const reply=({popup,args},change={})=>popup.evaluate(data=>window.opener.postMessage(data,data.origin),
    {...args,type:'verso.channel.authorization',status:'approved',subject:account,...change})
  const first=await launch()
  await reply(first,{state:'stale'})
  await dialog.getByText(/Waiting for approval/).waitFor()
  await click('Cancel')
  await dialog.waitFor({state:'hidden'})
  assert.equal(linkedin.connected,false)
  const second=await launch()
  assert.notEqual(first.args.state,second.args.state)
  await reply(second,{status:'denied'})
  await dialog.getByRole('alert').waitFor()
  await reply(await launch(false))
  await dialog.getByRole('alert').waitFor()
  await click('Cancel')
  await click('Connect account',main)
  await choose()
  await button('Continue in browser').waitFor()
  await dialog.locator('.cc-permissions li').filter({hasText:'w_organization_social'}).waitFor()
  await capture('pubAuth')
  const approved=await launch(false)
  Object.assign(linkedin,{connected:true,accounts:[identity],account})
  await reply(approved)
  await main.getByText(/Connection verified/).waitFor()
  await main.getByText(account,{exact:true}).waitFor()
  const connectedRow=main.locator('.cc-row').filter({has:page.getByText(account,{exact:true})})
  await connectedRow.getByText('Connected',{exact:true}).waitFor()
  assert.equal(await connectedRow.locator('time').getAttribute('datetime'),identity.expiresAt)
  await capture('pubAccounts')
  // Exercise a real two-connected-account layout through the channel API
  // fixture. These are disposable grants, never real external connections.
  const facebook=test.find(c=>c.id==='facebook')
  const fbAccount='424242'
  Object.assign(facebook,{connected:true,account:fbAccount,accounts:[{
    subject:fbAccount,account:fbAccount,role:'administrator',
    permissions:['pages_manage_posts','pages_read_engagement'],expiresAt:'2041-01-01T00:00:00Z'}]})
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  const facebookRow=main.locator('.cc-row').filter({has:page.getByText(fbAccount,{exact:true})})
  await facebookRow.getByText('Connected',{exact:true}).waitFor()
  await connectedRow.getByText('Connected',{exact:true}).waitFor()
  await capture('pubAccounts-pair')
  Object.assign(facebook,{connected:false,account:'',accounts:[]})
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await main.getByText(fbAccount,{exact:true}).waitFor({state:'hidden'})
  // The isolated host fixture can return an expired retained grant. It must
  // not appear as automatic or be relabelled as a manual account.
  const validUntil=identity.expiresAt
  identity.expiresAt='2000-01-01T00:00:00Z'
  // Exercise the real mounted channel center refresh, rather than remounting
  // and losing the just-verified subject that the revoke proof relies on.
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await connectedRow.getByText('Expired',{exact:true}).first().waitFor()
  await connectedRow.getByText('Access restricted',{exact:true}).waitFor()
  await main.getByText(/no longer has active access/).waitFor()
  identity.expiresAt=validUntil
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await connectedRow.getByText('Connected',{exact:true}).waitFor()
  await main.getByText(/Connection verified/).waitFor()
  await main.getByLabel('Channel',{exact:true}).selectOption('linkedin')
  await click('Manage · '+account,main)
  await dialog.locator('summary').filter({hasText:account}).click()
  await dialog.getByText(/w_organization_social/).waitFor()
  await click('Disconnect here')
  await click('Cancel')
  await click('Close accounts')
  await main.getByLabel('Channel',{exact:true}).selectOption('')
  Object.assign(linkedin,{connected:false,accounts:[],account:''})
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await main.getByText(account,{exact:true}).waitFor({state:'hidden'})
  await main.getByText(/no longer has active access/).waitFor()
  for(const width of [720,390,320]){
    await page.setViewportSize({width,height:790})
    assert.ok(await main.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await click('Connect account',main)
    await choose()
    await button('Continue in browser').waitFor()
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await click('Cancel')
  }
  await click('Open planner',main)
  await page.waitForURL('**/#planner')
  await page.locator('.agenda').waitFor()
  assert.deepEqual(await get('channels'),original)
  assert.deepEqual(await get('channels/profiles'),realTargets)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
