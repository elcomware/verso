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
 const reply=(json,status=200)=>({status,headers:{'X-Studio-Workspace':'standalone','X-Studio-Local':active?encodeURIComponent(JSON.stringify(active)):'personal','X-Studio-Server-Editable':String(window.server),'X-Studio-Server':sessionStorage.getItem('fixture-origin')||''},body:JSON.stringify(json)})
 const profile={id:'a'.repeat(32),email:'preview@example.org'}
 if(path==='/api/billing' && sessionStorage.getItem('fixture-linked')){
  await new Promise(resolve=>setTimeout(resolve,800))
  return reply({tier:'free',configured:false,accountEnabled:false,signedIn:false,localGoogle:true,localProfile:profile})
 }
 if(path==='/api/billing')return reply({deviceLimit:3,tier:'free',configured:false,preview:false,accountEnabled:false,signedIn:false,localGoogle:!window.server})
 if(path==='/api/account/google/status')return reply({enabled:true,local:true,linked:false,drive:false})
 if(path==='/api/account/google/start')return reply({url:'https://accounts.google.com/o/oauth2/v2/auth?state=fixture-'+window.requests.length})
 if(path==='/api/account/google/finish' && window.result===200){
   sessionStorage.setItem('fixture-linked','1')
   return reply({localGoogle:true,localProfile:profile,signedIn:false,accountEnabled:false})
 }
 if(path==='/api/account/google/finish')return reply({},window.result||202)
 if(path==='/api/account/google/cancel')return reply({})
 if(path==='/api/account/server'){
   const {origin}=JSON.parse(body)
   window.attempts.push(origin)
   if(origin!=='https://ready.example.org')return reply({saved:false},503)
   sessionStorage.setItem('fixture-origin',origin)
   return reply({saved:true})
 }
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
          window.attempts = []
          window.opened = 0
        },
        { theme, variant },
      )
      const shot = async (id) => {
        // A workspace/welcome transition can replace image elements or their sources while
        // decode() is pending. Verify a stable, fully decoded current image set,
        // including every required image: never accept persistent decode failures.
        const imageRecovery = await page.evaluate(async ({ id, theme, variant }) => {
          await document.fonts.ready
          const until = performance.now() + 8_000
          let last = []
          let recovered = null
          do {
            const images = [...document.images]
            const sources = images.map((image) => image.currentSrc || image.src)
            const decoded = await Promise.allSettled(images.map((image) =>
              Promise.race([
                image.decode(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('decode pending')), 2_000)),
              ])))
            const current = [...document.images]
            const stable = images.length === current.length &&
              images.every((image, index) => image === current[index] &&
                sources[index] === (image.currentSrc || image.src))
            last = images.map((image, index) => ({
              source: sources[index].startsWith('data:') ? sources[index].slice(0, 48) : sources[index],
              connected: image.isConnected,
              complete: image.complete,
              width: image.naturalWidth,
              height: image.naturalHeight,
              result: decoded[index].status,
            }))
            if (stable && images.every((image, index) =>
              decoded[index].status === 'fulfilled' && image.complete &&
              image.naturalWidth > 0 && image.naturalHeight > 0)) return recovered
            if (!recovered) recovered = { id, theme, variant, stable, images: last }
            await new Promise((resolve) => requestAnimationFrame(resolve))
          } while (performance.now() < until)
          throw new Error('Image decode did not settle: ' + JSON.stringify({ id, theme, variant, images: last }))
        }, { id, theme, variant })
        if (imageRecovery) console.log("WELCOME_IMAGE_DECODE_RETRY", JSON.stringify(imageRecovery))
        await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
        console.log(theme, id)
      }
      const btn = (name) => page.getByRole('button', { name, exact: true })
      const click = (name) => btn(name).click()
      const local = page.locator('.wel-local-start')
      const google = page.locator('.google-sign-in')
      await page.goto(variant === '-mobile' ? 'https://wails.localhost/' : host)
      await google.waitFor()
      const mark=page.locator('.wel-top .smark img')
      assert.equal(await mark.getAttribute('src'),'/verso.svg')
      if(theme==='dark') {
        const current=await mark.evaluate(el=>getComputedStyle(el).content)
        assert.match(current,/\/verso\.svg/, 'Approved dark welcome uses the primary deep-green mark')
      }
      if (variant==='-mobile') {
        const hero=await page.locator('.welcome-art').boundingBox()
        const title=await page.locator('.wel-form h1').boundingBox()
        const primary=await google.boundingBox()
        assert.ok(Math.abs(hero.y-72)<=2,'Approved phone artwork begins at 72px')
        assert.ok(Math.abs(title.y-420)<=5,'Approved phone title spacing')
        assert.ok(Math.abs(primary.y-535)<=5&&Math.abs(primary.height-50)<=1,'Phone sign-in target matches reference geometry')
        const guest=await page.locator('.wel-card .wel-guest').boundingBox()
        assert.ok(Math.abs(guest.y-693)<=4, 'Phone guest action aligns with approved baseline: '+guest.y)
      }
      await shot('login' + variant)
      if (variant) {
        const fr = variant === '-fr'
        await local.click()
        const field = page.locator('.wel-local input')
        await field.press('Enter')
        await page.locator('#local-name-error').waitFor()
        assert.ok(await field.evaluate((e) => e === document.activeElement))
        const displayName = fr ? 'Aïcha K.' : 'Amara'
        await field.fill(displayName)
        if (fr) {
          await click('Langue')
          await page.getByRole('menuitemradio',{name:'English'}).click()
          assert.equal(await page.getByLabel('Display name').inputValue(), displayName)
          await click('Language')
          await page.getByRole('menuitemradio',{name:'Français'}).click()
          await click('Apparence de l’application')
          await page.getByRole('menuitemradio',{name:theme==='light'?'Sombre':'Clair'}).click()
          assert.equal(await field.inputValue(), displayName)
          assert.equal(await page.locator('.wel-local .dark').evaluate(e=>getComputedStyle(e).transitionDuration), '0s')
          await click('Apparence de l’application')
          await page.getByRole('menuitemradio',{name:theme==='light'?'Clair':'Sombre'}).click()
        }
        if (variant==='-mobile') {
          const input=await field.boundingBox()
          const save=await page.locator('.wel-local .dark').boundingBox()
          const back=await page.locator('.wel-local .wel-quiet').boundingBox()
          assert.ok(Math.abs(input.y-559)<=4&&Math.abs(input.height-48)<=1,'Phone profile input alignment: '+JSON.stringify(input))
          assert.ok(Math.abs(save.y-628)<=4&&Math.abs(save.height-50)<=1,'Phone profile save alignment: '+JSON.stringify(save))
          assert.ok(Math.abs(back.y+back.height/2-708)<=4&&back.height>=44,'Phone profile back action remains accessible')
        }
        if (variant !== '-laptop') await shot('profile' + variant)
        await click(fr ? 'Retour' : 'Back')
        await local.click()
        assert.equal(await field.inputValue(), displayName)
        await click(fr ? 'Enregistrer et continuer' : 'Save and continue')
        await page.locator('.sh-home').waitFor()
        assert.equal(
          await page.evaluate(() => localStorage.getItem('social-studio.device.profile')),
          JSON.stringify(displayName),
        )
        if (fr) {
          assert.equal(await page.locator('.s-shell').getAttribute('lang'), 'fr')
          await page.locator('.home-primary').click()
          const wizard = page.locator('.format-chooser [data-access=wizard][data-plan-locked]')
          await wizard.waitFor()
          assert.equal(await wizard.evaluate(e=>getComputedStyle(e,'::after').position), 'static')
          await shot('create-fr')
          await page.keyboard.press('Escape')
          await click('Aide et assistance')
          await page.locator('.guide-quick').getByRole('button',{name:'Visite guidée'}).waitFor()
        }
        assert.deepEqual(errors, [])
        await page.close()
        continue
      }
      for (const [key, label] of [
        ['language', 'Language'],
        ['theme', 'App appearance'],
      ]) {
        await click(label)
        const menu=page.getByRole('menu')
        await menu.waitFor()
        if(key==='language'){
          const divider=menu.getByRole('separator')
          await divider.waitFor()
          assert.equal(await menu.getByRole('menuitemradio').count(),3)
          const system=menu.getByRole('menuitemradio',{name:'Use system language'})
          assert.ok((await system.boundingBox()).y>(await divider.boundingBox()).y)
          await shot(key)
          await page.keyboard.press('End')
          assert.ok(await system.evaluate(e=>e===document.activeElement))
          await page.keyboard.press('Home')
          assert.ok(await menu.getByRole('menuitemradio',{name:'English'}).evaluate(e=>e===document.activeElement))
        }else {
          assert.equal(await menu.getByRole('separator').count(),0)
          await shot(key)
        }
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
      const badge=await page.locator('.profile-icon').boundingBox()
      assert.ok(Math.abs(badge.width-52)<=1&&Math.abs(badge.height-52)<=1,'Desktop state icon matches approved 52px status tile: '+JSON.stringify(badge))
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
      await page.getByText(/Finish signing in with Google/).waitFor()
      await shot('waiting')
      assert.equal(await page.evaluate(() => window.opened), 1)
      await click('Cancel')
      await google.waitFor()
      for (const [status, id] of [
        [401, 'expired'],
        [403, 'denied'],
        [423, 'limit'],
        [500, 'failed'],
      ]) {
        await page.evaluate((n) => (window.result = n), status)
        await google.click()
        await page.locator('[data-welcome-state=' + id + ']').waitFor()
        if (id === 'limit') await page.getByRole('alert').filter({hasText:'(3)'}).waitFor()
        if (id === 'denied') await page.getByText(/did not grant access/).waitFor()
        if(id==='failed'){
          const notice=page.locator('.wel-error-recovery')
          await notice.getByRole('alert').filter({hasText:'Google sign-in was interrupted. Try again or continue locally.'}).waitFor()
          const back=notice.getByRole('button',{name:'Back',exact:true})
          assert.ok(await back.isVisible())
          assert.ok(await back.evaluate(el=>{
            const r=el.getBoundingClientRect(), group=el.parentElement.getBoundingClientRect()
            return r.left>=group.left&&r.right<=group.right&&r.top>=group.top&&r.bottom<=group.bottom&&r.height>=38
          }),'Recovery action stays in the compact alert, not a separate oversized row')
        }
        await shot(id)
        await click('Back')
        await google.waitFor()
        await google.click()
        await page.locator('[data-welcome-state=' + id + ']').waitFor()
        if (id === 'denied' || id === 'failed') {
          await click('Create a local profile')
          await name.waitFor()
          await click('Back')
          await google.click()
          await page.locator('[data-welcome-state=' + id + ']').waitFor()
        }
        if (id === 'limit' || id === 'failed') {
          await page.locator('.wel-guest').click()
          await page.locator('.sh-home').waitFor()
          await page.goto(host + '#welcome')
          await page.evaluate((n) => (window.result = n), status)
          await google.click()
          await page.locator('[data-welcome-state=' + id + ']').waitFor()
        }
        await page.evaluate(() => (window.result = 202))
        await click('Try again')
        await btn('Cancel').waitFor()
        await click('Cancel')
        await google.waitFor()
      }
      await page.context().setOffline(true)
      await btn('Check connection').waitFor()
      await click('Check connection')
      await page.getByText('Still offline.', {exact:false}).waitFor()
      await page.locator('.wel-guest').click()
      await page.locator('.sh-home').waitFor()
      await page.evaluate(() => localStorage.setItem('social-studio.device.profile', '"Amara"'))
      await page.goto(host + '#welcome')
      const resume=btn('Continue with local profile · Amara')
      await resume.waitFor()
      const action=await resume.boundingBox(), retryOffline=await btn('Check connection').boundingBox()
      assert.ok(retryOffline.y-action.y-action.height>=10, 'Offline actions retain a visible gap: '+(retryOffline.y-action.y-action.height))
      await shot('offline')
      await click('Continue with local profile · Amara')
      await page.locator('.sh-home').waitFor()
      await page.evaluate(() => localStorage.removeItem('social-studio.device.profile'))
      await page.goto(host + '#welcome')
      await btn('Check connection').waitFor()
      await page.context().setOffline(false)
      await click('Check connection')
      await google.waitFor()
      await page.evaluate(() => (window.result = 200))
      await google.click()
      await page.locator('[data-welcome-state=signinbusy]').waitFor()
      await page.locator('.sh-home').waitFor()
      await page.evaluate(() => sessionStorage.removeItem('fixture-linked'))
      await page.goto(host + '&server')
      await click('Account server')
      const address = page.getByLabel('Server address')
      await address.fill('http://invalid.example.org')
      await click('Use this server')
      await btn('Try again').waitFor()
      assert.deepEqual(await page.evaluate(() => window.attempts), [])
      await address.fill('https://studio.example.org')
      await shot('server')
      await click('Use this server')
      await btn('Try again').waitFor()
      const invalidField=await address.boundingBox()
      const alertBox=await page.locator('.wel-local [role=alert]').boundingBox()
      assert.ok(alertBox.y-invalidField.y-invalidField.height>=10,'Server feedback stays visibly separated from the input: '+(alertBox.y-invalidField.y-invalidField.height))
      await shot('servererror')
      await click('Try again')
      await btn('Try again').waitFor()
      await click('Back')
      assert.equal(await address.inputValue(), 'https://studio.example.org')
      assert.deepEqual(await page.evaluate(() => window.attempts), Array(2).fill('https://studio.example.org'))
      assert.equal(await page.evaluate(() => sessionStorage.getItem('fixture-origin')), null)
      await address.fill('https://ready.example.org')
      await Promise.all([page.waitForEvent('load'), click('Use this server')])
      assert.equal(await page.evaluate(() => sessionStorage.getItem('fixture-origin')), 'https://ready.example.org')
      await click('Account server')
      assert.equal(await address.inputValue(), 'https://ready.example.org')
      await address.fill('https://studio.example.org')
      await click('Use this server')
      await btn('Try again').waitFor()
      await click('Back')
      await click('Back')
      assert.equal(await page.evaluate(() => sessionStorage.getItem('fixture-origin')), 'https://ready.example.org')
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
