// Real release UI; only the host boundary and account responses are controlled.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const host = 'https://wails.localhost/?host=desktop'
const bridge = `
export const Events={On:()=>()=>{}}
export const Window={IsMaximised:async()=>false}
export const Browser={OpenURL:async()=>{window.opened++}}
export const Call={ByName:async(name,method,path,body)=>{
 if(!path || typeof path!=='string')return
 window.requests.push([method,path])
 const spaces=JSON.parse(sessionStorage.getItem('fixture-spaces')||'[]')
 const active=spaces.find(o=>o.id===sessionStorage.getItem('fixture-active'))
 const reply=(json,status=200)=>({status,headers:{'X-Studio-Workspace':'standalone','X-Studio-Local':active?encodeURIComponent(JSON.stringify(active)):'personal','X-Studio-Server-Editable':String(window.server)},body:JSON.stringify(json)})
 if(path==='/api/billing')return reply({tier:'free',configured:false,preview:false,accountEnabled:false,signedIn:false,localGoogle:!window.server})
 if(path==='/api/account/google/status')return reply({enabled:true,local:true,linked:false,drive:false})
 if(path==='/api/account/google/start')return reply({url:'https://accounts.google.com/o/oauth2/v2/auth?state=fixture-'+window.requests.length})
 if(path==='/api/account/google/finish')return reply({},window.result||202)
 if(path==='/api/account/google/cancel')return reply({})
 if(path==='/api/account/server')return reply({saved:false},503)
 if(path==='/api/account/local-spaces')return reply({organisations:spaces})
 if(path==='/api/account/local-spaces/create'){
   const created='e'.repeat(32)
   spaces.push({...JSON.parse(body),id:created,role:'owner'})
   sessionStorage.setItem('fixture-spaces',JSON.stringify(spaces))
   return reply({created,organisations:spaces})
 }
 if(path==='/api/account/local-spaces/switch'){
   sessionStorage.setItem('fixture-active',JSON.parse(body).id)
   return reply({ok:true})
 }
 return reply(path==='/api/kits'?{brand:null,packs:[]}:method==='GET'?[]:{revision:1})
}}
`
try {
  for (const [variant, width, height, deviceScaleFactor] of [
    ['', 1480, 960, 2],
    ['-mobile', 390, 844, 3],
    ['-laptop', 1366, 768, 2],
    ['-fr', 1480, 960, 2],
  ]) {
    for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor,
        colorScheme: theme,
        locale: 'en-GB',
        serviceWorkers: 'block',
      })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(6500)
      await page.route('**/*', (route) => {
        const { pathname, hostname } = new URL(route.request().url())
        if (hostname !== 'wails.localhost') return route.abort()
        if (/^\/assets\/dist-[\w-]+\.js$/.test(pathname))
          return route.fulfill({ contentType: 'text/javascript', body: bridge })
        return route.fulfill({ path: 'dist' + (pathname === '/' ? '/index.html' : pathname) })
      })
      await page.addInitScript(
        ({ theme, variant }) => {
          localStorage.setItem('social-studio.account-language', variant === '-fr' ? 'fr' : 'en')
          localStorage.setItem('social-studio.display-mode', theme)
          window.server = location.search.includes('server')
          window.requests = []
          window.opened = 0
        },
        { theme, variant },
      )
      const shot = async (id) => {
        await page.evaluate(async () => {
          await document.fonts.ready
          await Promise.all([...document.images].map((i) => i.decode()))
        })
        await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
        console.log(theme, id)
      }
      const btn = (name) => page.getByRole('button', { name, exact: true })
      const click = (name) => btn(name).click()
      const local = page.locator('.wel-local-start')
      const google = page.locator('.google-sign-in')
      await page.goto(variant === '-mobile' ? 'https://wails.localhost/' : host)
      await google.waitFor()
      await shot('login' + variant)
      if (variant) {
        const fr = variant === '-fr'
        await local.click()
        const field = page.locator('.wel-local input')
        await field.press('Enter')
        await page.locator('#local-name-error').waitFor()
        assert.ok(await field.evaluate((e) => e === document.activeElement))
        await field.fill('Amara')
        if (variant !== '-laptop') await shot('profile' + variant)
        await click(fr ? 'Retour' : 'Back')
        await local.click()
        assert.equal(await field.inputValue(), 'Amara')
        await click(fr ? 'Enregistrer et continuer' : 'Save and continue')
        await page.locator('.sh-home').waitFor()
        assert.equal(
          await page.evaluate(() => localStorage.getItem('social-studio.device.profile')),
          '"Amara"',
        )
        assert.deepEqual(errors, [])
        await page.close()
        continue
      }
      for (const [key, label] of [
        ['language', 'Language'],
        ['theme', 'App appearance'],
      ]) {
        await click(label)
        await page.getByRole('menu').waitFor()
        await shot(key)
        await page.keyboard.press('Escape')
        assert.ok(await btn(label).evaluate((el) => el === document.activeElement))
      }
      await click('Help')
      await btn('Got it').waitFor()
      await shot('helpin')
      await click('Got it')
      await local.click()
      const name = page.getByLabel('Display name', { exact: true })
      await name.fill('   ')
      await click('Save and continue')
      await page.locator('#local-name-error').waitFor()
      assert.ok(await name.evaluate((el) => el === document.activeElement))
      await shot('localname')
      await name.fill('Amara')
      await shot('profile')
      await click('Back')
      await local.click()
      assert.equal(await name.inputValue(), 'Amara')
      await click('Save and continue')
      await page.locator('.sh-home').waitFor()
      await page.goto(host + '&returning')
      await google.waitFor()
      await btn('Switch profile').waitFor()
      await shot('return')
      await click('Switch profile')
      await btn('Create another profile').waitFor()
      await click('Create another profile')
      await name.fill('Another')
      await click('Back')
      await click('Back')
      assert.equal(
        await page.evaluate(() => localStorage.getItem('social-studio.device.profile')),
        '"Amara"',
      )
      await click('Continue with local profile · Amara')
      await page.locator('.sh-home').waitFor()
      await page.goto(host + '#welcome')
      await click('Switch profile')
      await click('Create another profile')
      await name.fill('Kai')
      await click('Save and continue')
      await page.locator('.sh-home').waitFor()
      assert.equal(
        await page.evaluate(() => localStorage.getItem('social-studio.device.profile')),
        '"Amara"',
      )
      await page.goto(host + '#welcome')
      await btn('Continue with local profile · Kai').waitFor()
      await click('Switch profile')
      await page.locator('.wel-person').filter({ hasText: 'Kai' }).waitFor()
      await shot('switchuser')
      await page.locator('.wel-person').filter({ hasText: 'Amara' }).click()
      await page.locator('.sh-home').waitFor()
      assert.equal(await page.evaluate(() => sessionStorage.getItem('fixture-active')), 'personal')
      await page.evaluate(() => localStorage.removeItem('social-studio.device.profile'))
      await page.goto(host)
      await google.click()
      await btn('Cancel').waitFor()
      await shot('waiting')
      assert.equal(await page.evaluate(() => window.opened), 1)
      await click('Cancel')
      await google.waitFor()
      for (const [status, id] of [
        [410, 'expired'],
        [403, 'denied'],
        [423, 'limit'],
        [500, 'failed'],
      ]) {
        await page.evaluate((n) => (window.result = n), status)
        await google.click()
        await page.locator('[data-welcome-state=' + id + ']').waitFor()
        await shot(id)
        await page.evaluate(() => (window.result = 202))
        await click('Try again')
        await btn('Cancel').waitFor()
        await click('Cancel')
        await google.waitFor()
      }
      await page.context().setOffline(true)
      await btn('Check connection').waitFor()
      await shot('offline')
      await page.context().setOffline(false)
      await click('Check connection')
      await google.waitFor()
      await page.goto(host + '&server')
      await click('Account server')
      const address = page.getByLabel('Server address')
      await address.fill('https://studio.example.org')
      await shot('server')
      await click('Use this server')
      await btn('Try again').waitFor()
      await shot('servererror')
      await click('Try again')
      await btn('Try again').waitFor()
      await click('Back')
      assert.equal(await address.inputValue(), 'https://studio.example.org')
      await click('Back')
      await page.locator('.wel-guest').click()
      await page.locator('.sh-home').waitFor()
      await click('Account menu')
      await shot('guestaccount')
      await click('Back to start')
      await btn('Return to workspace').waitFor()
      await shot('guestto')
      await click('Return to workspace')
      assert.equal(await page.evaluate(() => localStorage.getItem('social-studio.device.profile')), null)
      await click('Account menu')
      await click('Save to a profile')
      await page.getByRole('dialog').getByRole('button', { name: 'Save to a profile' }).click()
      await name.fill('Guest studio')
      await click('Save and continue')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      assert.equal(
        await page.evaluate(() => localStorage.getItem('social-studio.device.profile')),
        '"Guest studio"',
      )
      assert.deepEqual(errors, [])
      await page.close()
    }
  }
} finally {
  await browser.close()
}
