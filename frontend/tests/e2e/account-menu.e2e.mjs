// All account and native host calls are simulated locally.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/account-menu'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const errors = []
const profile = { id: '3'.repeat(32), email: 'designer@example.test' }
const button = (el, name) => el.getByRole('button', { name, exact: true })

async function check(host, theme = 'light') {
  const installed = host !== 'web'
  const desktop = host === 'desktop'
  const width = host === 'phone' ? 320 : 1480
  const page = await browser.newPage({
    viewport: { width, height: 960 },
    colorScheme: theme,
    deviceScaleFactor: host === 'phone' ? 1 : 2,
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => {
    console.error(error.message)
    errors.push(error.message)
  })
  let signed = true,
    requests = 0,
    deny = !installed,
    failSave = !installed
  const plan = () => ({
    tier: 'free',
    configured: false,
    preview: true,
    accountEnabled: !installed,
    localGoogle: installed,
    signedIn: signed && !installed,
    ...(signed &&
      (installed
        ? { localProfile: profile }
        : {
            accountId: profile.id,
            deviceLimit:3, devicesUsed:2, device:'Web',
            sessions:theme === 'dark' ? undefined : [
              {device:'Web',current:true,expiresAt:'2031-02-09T08:00:00Z'},
              {device:'Linux',current:false,expiresAt:'2031-02-07T08:00:00Z'},
            ],
            email: profile.email,
            workspace: {
              id: profile.id,
              role: 'owner',
              actions: ['projects.read', 'projects.write', 'assets.read', 'jobs.read'],
            },
          })),
  })
  function api(method, path) {
    if (failSave && method === 'PUT' && path.startsWith('/api/projects/'))
      return {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'X-Studio-Workspace': 'profile' },
        body: JSON.stringify({ error: 'Simulated save failure' }),
      }
    if (path === '/api/deliveries')
      return {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Studio-Workspace': signed ? 'profile' : 'guest',
        },
        body: JSON.stringify(
          ['queued', 'queued'].map((status, i) => ({
            id: 'job-' + i,
            auto: i === 0,
            project: 'Example',
            caption: 'Preview',
            alt: 'Example',
            channel: 'linkedin',
            scheduledAt: '2030-10-01T12:00:00Z',
            timeZone: 'UTC',
            status,
          })),
        ),
      }
    if (path === '/api/account/logout') {
      assert.equal(method, 'POST')
      requests++
      if (!deny) signed = false
    }
    const data =
      path === '/api/billing' || path === '/api/account/logout'
        ? plan()
        : path === '/api/account/google/status'
          ? { enabled: true, local: installed, linked: signed, drive: false }
          : path === '/api/kits'
            ? { brand: null, packs: [] }
            : method === 'GET'
              ? []
              : { revision: 1 }
    return {
      status: deny && path === '/api/account/logout' ? 503 : 200,
      headers: {
        'X-Studio-Workspace': signed ? 'profile' : 'guest',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    }
  }
  if (installed) await page.exposeFunction('fixtureApi', api)
  await page.route('**/*', (route) => {
    const req = route.request()
    const { pathname, origin: address } = new URL(req.url())
    if (address !== (installed ? 'https://wails.localhost' : origin)) return route.abort()
    if (!installed) {
      if (pathname.startsWith('/api/')) return route.fulfill(api(req.method(), pathname))
      return route.continue()
    }
    if (/^\/assets\/dist-[\w-]+\.js$/.test(pathname))
      return route.fulfill({
        contentType: 'text/javascript',
        body: `
        export const Window = { IsMaximised: async () => false }
        export const Events = { On: () => () => {} }
        export const Call = { ByName: async (name, method, path) =>
          name.endsWith('.Request') ? window.fixtureApi(method, path) : undefined }
      `,
      })
    return route.fulfill({ path: 'dist' + (pathname === '/' ? '/index.html' : pathname) })
  })
  await page.goto(
    (installed ? 'https://wails.localhost' : origin) +
      (desktop ? '/?host=desktop' : installed ? '/' : '/?start=post') +
      '#home',
  )
  const trigger = button(page, 'Account menu')
  const menu = page.locator('#ws-account-options')
  async function menuGeometry({guest=false,fr=false}={}){
    const g=await menu.evaluate(el=>{
      const bounds=node=>node.getBoundingClientRect()
      const rect=bounds(el)
      const tools=el.querySelector('.ws-account-tools')
      const toolButtons=tools?[...tools.querySelectorAll('button')].map(b=>({top:bounds(b).top,width:bounds(b).width,height:bounds(b).height})):null
      return {height:rect.height,left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,
        width:el.clientWidth,scrollWidth:el.scrollWidth,
        buttons:[...el.querySelectorAll('button')].map(b=>({name:b.textContent.trim(),height:bounds(b).height})),toolButtons}
    })
    console.log(host,theme,guest?'guest':'signed',fr?'fr':'en','account menu',JSON.stringify(g))
    assert.ok(g.left>=0&&g.right<=width&&g.top>=0&&g.bottom<=(await page.viewportSize()).height,'Menu stays inside viewport')
    assert.ok(g.scrollWidth<=g.width+1,'Menu never scrolls sideways')
    if(host==='phone'){
      assert.ok(g.buttons.every(b=>b.height>=44),'Phone actions retain the full touch target')
    }else{
      assert.ok(g.height<=(host==='web'&&!guest?340:290),'Desktop account actions fit a concise menu')
      assert.ok(g.buttons.every(b=>b.height>=36),'Desktop actions retain comfortable keyboard/pointer size')
    }
    const tools=menu.getByRole('group',{name:fr?'Offre et assistance':'Plan and support',exact:true})
    await button(tools,fr?'Mon offre':'View plan').waitFor()
    await button(tools,fr?'Aide et assistance':'Help & support').waitFor()
    assert.equal(g.toolButtons.length,2)
    if(host==='phone'){
      assert.ok(g.toolButtons[1].top>g.toolButtons[0].top,'Phone utility entries stay full width')
    }else{
      assert.ok(Math.abs(g.toolButtons[1].top-g.toolButtons[0].top)<=1&&g.toolButtons.every(b=>b.width>=100),'Plan and support share a desktop row without hiding either action')
    }
  }
  await trigger.click()
  await menu.getByText(profile.email).waitFor()
  assert.ok(
    await menu.evaluate(
      (el) => el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= innerWidth,
    ),
  )
  assert.ok(await page.locator('.ss-header').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await menuGeometry()
  await page.screenshot({ path: out + '/' + host + '-account.png' })
  const shot = async (id) => {
    if (!desktop) return
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
  }
  await shot('account')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate((el) => document.activeElement === el))
  await trigger.click()
  const overview=page.locator('.plan-overview')
  const language=menu.locator('select')
  await language.selectOption('fr')
  await button(menu,'Apparence').waitFor()
  await menuGeometry({fr:true})
  await language.selectOption('en')
  await button(menu,'View plan').click()
  await overview.waitFor()
  assert.equal(await page.locator('dialog[open]').count(),1)
  assert.ok(await overview.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  assert.match(await overview.evaluate(e=>getComputedStyle(e.closest('dialog'),'::backdrop').backdropFilter), /blur\(/)
  await shot('plans')
  await page.keyboard.press('Escape')
  await overview.waitFor({state:'hidden'})
  assert.ok(await trigger.evaluate(el=>el===document.activeElement))
  await trigger.click()
  await button(menu,'View plan').click()
  if (!installed) {
    await overview.locator('button.po-row').click()
    if (theme === 'dark') {
      await overview.getByText(/has not provided device details/).waitFor()
    } else {
      await overview.getByText('Linux').waitFor()
      assert.equal(await overview.locator('em').count(),1)
    }
    await button(overview,'Your plan').click()
  }
  await button(overview,'Compare plans').click()
  const comparison=page.locator('.plan-comparison')
  await comparison.waitFor()
  await page.keyboard.press('Escape')
  await comparison.waitFor({state:'hidden'})
  assert.ok(await button(overview,'Compare plans').evaluate(el=>document.activeElement===el))
  await button(overview,'Compare plans').click()
  await button(comparison,'Manage plan').click()
  const billing=page.locator('dialog.vp-billing[open]')
  await billing.locator('.vp-grid').waitFor()
  await page.keyboard.press('Escape')
  await billing.waitFor({state:'hidden'})
  await trigger.click()
  if (!installed) {
    await button(menu,'Signed-in devices · 2 / 3').click()
    await button(overview,'Manage devices').click()
    await button(billing,'Sign out other devices').waitFor()
    await page.keyboard.press('Escape')
    await billing.waitFor({state:'hidden'})
    await trigger.click()
  }
  await button(menu,'View plan').click()
  await button(overview,'Manage plan').click()
  await page.locator('.ws-membership').waitFor()
  if(!installed){
    const profile=page.locator('.ws-profile')
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/settings-signed-'+theme+'.png',animations:'disabled'})
    await button(profile,'Manage devices').click()
    await overview.getByText(/Active sessions/).waitFor()
    await page.keyboard.press('Escape')
    await overview.waitFor({state:'hidden'})
    await button(profile,'Sign out').click()
    await button(page.getByRole('dialog',{name:'Sign out of Verso?'}),'Cancel').click()
    assert.equal(requests,0)
    await page.keyboard.press('Escape')
  }
  await trigger.click()
  await button(menu, 'Appearance').click()
  if(host==='phone') await page.locator('.ws-settings .ws-preferences').waitFor()
  else await page.locator('.ws-settings').getByRole('button', { name: 'Preferences', exact: true, pressed: true }).waitFor()
  await trigger.click()
  await button(menu, 'Sign out').click()
  const confirmation = page.getByRole('dialog', { name: 'Sign out of Verso?' })
  await confirmation.getByText('1 automatic post pending.', { exact: false }).waitFor()
  await shot('signout')
  await button(confirmation, 'Cancel').click()
  assert.equal(requests, 0)
  await menu.waitFor()
  if (!installed) {
    await button(menu, 'Account settings').click()
    await page.locator('.ws-settings').waitFor()
    await trigger.click()
    await button(menu, 'Sign out').click()
    await button(confirmation, 'Sign out').click()
    const failure = page.getByRole('dialog',{name:'Couldn’t save your work'})
    await failure.waitFor()
    await button(failure,'Stay signed in').click()
    await failure.waitFor({state:'hidden'})
    assert.equal(requests,0)
    await button(menu,'Sign out').click()
    await button(confirmation,'Sign out').click()
    await failure.waitFor()
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/saveerror-'+theme+'.png',animations:'disabled'})
    await button(failure,'Try again').click()
    await button(failure,'Stay signed in').waitFor()
    assert.equal(requests, 0)
    failSave = false
    await button(failure,'Try again').click()
    await menu.getByRole('alert').filter({ hasText: 'Could not confirm' }).waitFor()
    assert.equal(new URL(page.url()).hash, '#settings')
    deny = false
  }
  await page.evaluate(() => sessionStorage.setItem('social-studio.preview-plan', 'mini'))
  await button(menu, 'Sign out').click()
  await button(confirmation, 'Sign out').click()
  if (!installed) {
    await page.locator('.launch-head').waitFor()
    assert.equal(new URL(page.url()).hash, '#landing')
    await button(page.locator('.launch-head'), 'Sign in').click()
  }
  await page.locator('.wel-card').waitFor()
  await button(page, 'Sign in with Google').waitFor()
  assert.equal(new URL(page.url()).search, desktop ? '?host=desktop' : '')
  assert.equal(await page.evaluate(() => sessionStorage.getItem('social-studio.preview-plan')), null)
  await page.locator('.wel-guest').click()
  await trigger.click()
  assert.equal(await menu.getByText(profile.email).count(), 0)
  await menuGeometry({guest:true})
  await shot('guestaccount')
  assert.equal(await menu.getByText(/Signed-in devices/).count(),0)
  await button(menu,'Help & support').click()
  await page.waitForURL(/#help$/)
  const help=page.getByRole('dialog',{name:'Help & support'})
  await help.waitFor()
  await page.keyboard.press('Escape')
  await help.waitFor({state:'hidden'})
  await trigger.click()
  await button(menu,'Account settings').click()
  await page.locator('.ws-profile').waitFor()
  await trigger.click()
  await button(menu, 'Back to start').click()
  await page.locator(installed ? '.wel-card' : '.launch-head').waitFor()
  assert.equal(requests, installed ? 1 : 2)
  await page.close()
}

try {
  for (const host of ['web', 'desktop', 'phone']) await check(host)
  await check('desktop', 'dark')
  await check('web', 'dark')
  assert.deepEqual(errors, [])
  console.log('Account menu, failed sign-out, guest navigation, landing and installed welcome passed.')
} finally {
  await browser.close()
}
