// J01. Requests stay on loopback. Only the account boundary is simulated.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const origin = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
if(out)await mkdir(out,{recursive:true})
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const primary = 'https://primary.example.test'
const secondary = 'https://secondary.example.test'

async function scenario(theme, scenario) {
  const page = await browser.newPage({
    viewport: {width: 1366, height: 768}, serviceWorkers:'block', colorScheme:theme, locale:'en-GB',
  })
  const state = {attempt:0, sessions:0, profiles:new Set(), pending:false,
    server:primary, ready:false, probes:0, writes:0, cancelled:0, home:0}
  const external = [], errors = []
  const shot=async name=>{if(out)await page.screenshot({path:join(out,theme+'-'+scenario+'-'+name+'.png'),animations:'disabled'})}
  page.on('pageerror', e => errors.push(e.message))
  // Replacing a history entry also fires framenavigated. Count distinct Home mounts.
  await page.exposeFunction('homeMounted', () => { state.home++ })
  await page.addInitScript(() => {
    let previous
    new MutationObserver(() => {
      const home = document.querySelector('.sh-home')
      if(home && home !== previous) void window.homeMounted()
      previous = home
    }).observe(document, { childList:true, subtree:true })
  })
  page.setDefaultTimeout(8000)
  await page.route('**/*', route => {
    const r = route.request(), url = new URL(r.url()), path = url.pathname
    if (url.origin !== origin) {
      external.push(url.hostname)
      return route.abort()
    }
    if(!path.startsWith('/api/')) return route.continue()
    const reply = (json, status = 200) => route.fulfill({json, status, headers:{
      'Cache-Control':'no-store', 'X-Studio-Server':state.server,
      'X-Studio-Server-Editable':String(scenario === 'server'),
      'X-Studio-Workspace': state.sessions ? 'session' : 'guest',
    }})
    const accountId = 'b'.repeat(32)
    if(path === '/api/billing') return reply({
      tier:'free',configured:false,accountEnabled:true,signedIn:!!state.sessions,googleOnly:true,
      ...(state.sessions ? {accountId,email:'reader@example.test',
        workspace:{id:accountId, role:'owner', actions:['projects.read','projects.write','assets.read']}} : {}),
    })
    if(path === '/api/account/google/status')
      return state.unavailable ? reply({},503) : reply({enabled:true,linked:!!state.sessions,drive:false})
    if(path === '/api/account/google/start') {
      state.pending = true
      return reply({url:'https://accounts.google.com/o/oauth2/v2/auth?state=fixture-' + ++state.attempt})
    }
    if(path === '/api/account/google/cancel') {
      state.cancelled++
      state.pending = false
      return reply({ok:true})
    }
    if(path === '/api/account/google/finish') {
      assert.ok(state.pending)
      if(state.attempt === 1) {
        state.pending = false
        return reply({},410)
      }
      if(r.postDataJSON().code !== '48486868') return reply({},401)
      state.pending = false
      state.sessions++
      state.profiles.add(accountId)
      return reply({signedIn:true})
    }
    if(path === '/api/account/server') {
      const next = r.postDataJSON().origin
      assert.equal(next,secondary)
      assert.equal(r.headers().authorization,undefined)
      state.probes++
      if(!state.ready) return reply({saved:false},503)
      state.server = next
      return reply({saved:true})
    }
    if(path === '/api/kits')return reply({brand:null,packs:[]})
    if(r.method() !== 'GET' && /^\/api\/(projects|packs|assets)/.test(path)) state.writes++
    return reply([])
  })
  const btn = name => page.getByRole('button',{name,exact:true})
  const click = name => btn(name).click()
  const visit = () => page.goto(origin + '/#welcome' + (scenario.startsWith('starter') ? '/coral' : ''))
  const code = page.getByLabel('Google confirmation code')
  async function submit(digits) {
    await code.fill(digits)
    await click('Finish sign-in')
  }
  const selected = () => page.locator('.cg-card[data-template=coral][aria-pressed=true]').first().waitFor()
  try {
    state.unavailable = scenario === 'starter-guest'
    await visit()
    if(scenario === 'server') {
      await btn('Sign in with Google').waitFor()
      assert.equal(await btn('Account server').count(),1,'Signed-out user must be able to replace an editable server')
      await click('Account server')
      const address = page.getByLabel('Server address')
      assert.equal(await address.inputValue(),primary)
      await address.fill('https://invalid.example.test/path')
      await click('Use this server')
      await btn('Try again').waitFor()
      assert.equal(state.probes,0)
      await shot('invalid-address')
      await address.fill(secondary)
      await click('Use this server')
      await btn('Try again').waitFor()
      await click('Try again')
      await page.waitForFunction(()=>!!document.querySelector('.wel-local [role=alert]'))
      assert.equal(state.probes,2)
      await shot('failed-retries')
      await click('Back')
      await click('Back')
      await page.reload()
      await click('Account server')
      assert.equal(await address.inputValue(),primary)
      await shot('retained-primary')
      state.ready = true
      await address.fill(secondary)
      await Promise.all([page.waitForEvent('load'), click('Use this server')])
      await click('Account server')
      assert.equal(await address.inputValue(),secondary)
      assert.equal(state.probes,3)
      await shot('validated-secondary')
      console.log(theme,'SYS-004 signed-out editable service, malformed address rejected, 2 failed probes, primary retained after reload, 1 confirmed secondary after reload')
    } else if(scenario === 'starter-guest') {
      await page.locator('[data-welcome-state=failed]').waitFor()
      await shot('service-outage')
      await page.locator('.wel-guest').click()
      await selected()
      assert.equal(state.sessions,0)
      console.log(theme,'SYS-005 outage, guest, starter coral selected')
    } else if(scenario === 'starter-cancel') {
      await page.locator('.wel-choice').getByText('Coral Noir').waitFor()
      await click('Sign in with Google')
      await click('Cancel')
      await page.locator('[data-welcome-state=web]').waitFor()
      assert.equal(state.sessions,0)
      assert.equal(state.pending,false,'Cancel must invalidate the pending hosted handoff')
      assert.equal(state.cancelled,1)
      await page.locator('.wel-choice').getByText('Coral Noir').waitFor()
      console.log(theme,'SYS-005 cancel returned to coral, no pending handoff or session')
    } else {
      await click('Sign in with Google')
      await submit('10101010')
      await page.locator('[data-welcome-state=expired]').waitFor()
      await shot('expired')
      assert.equal(state.sessions,0)
      assert.equal(state.home,0)
      await click('Try again')
      await submit('10101010')
      await page.locator('.google-code + [role=alert]').waitFor()
      await shot('stale-code')
      assert.equal(state.sessions,0)
      assert.equal(state.attempt,2)
      assert.equal(state.home,0)
      await submit('48486868')
      if(scenario === 'starter-auth') {
        await selected()
        assert.equal(await page.evaluate(()=>history.state.versoTemplate),'coral')
        console.log(theme,'SYS-005 selected coral after expired challenge, rejected stale confirmation and accepted retry')
      } else {
        await page.locator('.sh-home').waitFor()
        assert.equal(state.home,1)
        await page.reload()
        await page.locator('.sh-home').waitFor()
        await click('Account menu')
        await page.locator('.ws-account-id').getByText('reader@example.test').waitFor()
        console.log(theme,'SYS-001 expiry visible, stale confirmation rejected, second challenge opened Home once, reader restored after reload')
      }
      assert.equal(state.sessions,1)
      assert.equal(state.profiles.size,1)
    }
    assert.equal(state.writes,0)
    assert.deepEqual(errors,[])
    assert.deepEqual(external,[])
    await shot('final')
    if(out)await writeFile(join(out,theme+'-'+scenario+'.json'),JSON.stringify({theme,scenario,...state,profiles:state.profiles.size,external:external.length,errors},null,2))
    console.log(theme, scenario, 'sessions',state.sessions,'profiles',state.profiles.size,'project/pack writes',state.writes, 'external requests',external.length)
  } finally {
    await page.close()
  }
}
try {
  for(const theme of ['light','dark']) {
    for(const name of ['expiry','starter-auth','starter-guest','starter-cancel','server']) {
      if(process.argv[2] && process.argv[2] !== name) continue
      await scenario(theme,name)
    }
  }
} finally {
  await browser.close()
}
