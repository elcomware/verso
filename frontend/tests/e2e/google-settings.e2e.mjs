// Loopback only. Capture the public guest screen before any identity or
// confirmation is entered. No live Google window, token or file transfer.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/google-settings'
await mkdir(out, {recursive:true})
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const context = await browser.newContext({serviceWorkers:'block', locale:'en-GB'})
const page = await context.newPage()
page.setDefaultTimeout(14000)
const settings = page.locator('.ws-settings')
const group = settings.locator('.ga-services')
const button = name => settings.getByRole('button', {name,exact:true})
const errors = [], calls = []
const id = 'c'.repeat(32)
let signedIn = false, pending = '', drive = false
const generation = () => signedIn ? 'host-signed' : 'host-guest'
const status = () => ({
  configured:true, tier:signedIn?'mini':'free', signedIn, accountEnabled:true, device:'Web',
  ...(signedIn ? {accountId:id, email:'designer@example.test',
    workspace:{id, role:'owner', actions:['projects.read','projects.write','assets.read','assets.write']}} : {}),
})
page.on('pageerror', e=>errors.push(e.message))
await context.route('**/*', async route=>{
  const req=route.request(), url=new URL(req.url())
  if (url.origin!==base) {
    errors.push('Unexpected external navigation')
    return route.abort()
  }
  const reply = (json,status=200) => route.fulfill({
    json,status,headers:{'X-Studio-Workspace':generation(),'Cache-Control':'no-store'},
  })
  if (url.pathname==='/api/billing') return reply(status())
  if (!/^\/api\/(account|billing|drive)(\/|$)/.test(url.pathname)) {
    const headers=req.headers()
    delete headers['x-studio-workspace']
    return route.continue({headers})
  }
  try {
    assert.equal(req.headers()['x-studio-workspace'],generation())
    assert.equal(req.headers().authorization,undefined)
    if (url.pathname==='/api/account/google/status') return reply({enabled:true,linked:signedIn,drive})
    if (url.pathname==='/api/account/google/start') {
      assert.equal(pending,'')
      pending=signedIn?'drive':'login'
      assert.deepEqual(req.postDataJSON(),{mode:pending})
      calls.push(pending)
      return reply({url:'https://accounts.google.com/o/oauth2/v2/auth?state=local-fixture'})
    }
    if (url.pathname==='/api/account/google/finish') {
      assert.ok(pending)
      assert.deepEqual(req.postDataJSON(),{code:'14402267'})
      signedIn=true
      drive=pending==='drive'
      pending=''
      return reply(drive?{ok:true}:status())
    }
    if (url.pathname==='/api/account/logout') {
      assert.ok(signedIn)
      signedIn=drive=false
      return reply(status())
    }
    assert.fail('Unexpected account or file request')
  } catch(e) {
    errors.push(e.message)
    return reply({error:'Fixture unavailable'},400)
  }
})
async function complete(action) {
  await button(action).click()
  await settings.getByLabel('Google confirmation code',{exact:true}).fill('14402267')
  await button(signedIn?'Confirm':'Finish sign-in').click()
}
try {
  for(const [name,width,height,theme] of [['phone',390,844,'dark'],['desktop',1440,900,'light']]){
    await page.setViewportSize({width,height})
    await page.emulateMedia({colorScheme:theme})
    await page.goto(base+'/?layout='+name+'#settings')
    await button('Account').click()
    await group.waitFor()
    await button('Sign in with Google').waitFor()
    await page.mouse.move(1,1)
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await settings.evaluate(s=>s.scrollWidth<=s.clientWidth+1),true)
    assert.doesNotMatch(await settings.innerText(),/@example\.test|14402267/)
    assert.deepEqual(calls,[])
    await page.screenshot({path:out+'/guest-'+name+'.png',animations:'disabled',caret:'hide'})
  }
  await complete('Sign in with Google')
  await button('Connect Google Drive').waitFor()
  assert.equal(new URL(page.url()).hash,'#settings')
  await settings.getByText('designer@example.test',{exact:true}).first().waitFor()
  assert.equal(await button('Link Google account').count(),0)
  assert.equal(await button('Open Google Drive').count(),0)
  assert.deepEqual(calls,['login'])
  await complete('Connect Google Drive')
  await button('Open Google Drive').waitFor()
  await button('Sync now').waitFor()
  assert.deepEqual(calls,['login','drive'])
  await button('Manage account').click()
  await page.locator('dialog.billing').getByRole('button',{name:'Sign out on this device',exact:true}).click()
  await page.locator('.sign-out-prompt').getByRole('button',{name:'Sign out',exact:true}).click()
  await page.waitForFunction(()=>!document.body.innerText.includes('designer@example.test'))
  assert.equal(signedIn,false)
  assert.deepEqual(errors,[])
  console.log('Hosted guest, optional Google sign-in, separate Drive permission and sign-out passed.')
} finally {
  await browser.close()
}
