// All account and native host calls are simulated locally.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/account-menu'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const errors = []
const profile = { id: '3'.repeat(32), email: 'designer@example.test' }
const button = (el, name) => el.getByRole('button', { name, exact: true })

// Feed the installed-profile simulation real editable bundled documents, not
// screenshots or display-only project summaries. Signed and guest stores are
// independently cloned, with distinct document and delivery IDs.
async function homeStore(scope) {
  const projects = new Map(), releases = [], media = new Map()
  for (const [i, name] of ['coastal-forms','in-good-hands','room-to-grow','flux-studio'].entries()) {
    const doc = JSON.parse(await readFile('../assets/builtin/starters/posters/showcase-'+name+'/project.json','utf8'))
    doc.id = scope+'-'+doc.id
    doc.revision = 1
    doc.updated = new Date(Date.now()-i*3600000).toISOString()
    projects.set(doc.id, doc)
    const id = scope+'-release-'+i
    // The one pre-existing synthetic automatic pending item in the signed
    // scope exercises the sign-out warning; every other item is a local
    // reminder, and none has an external target or publication receipt.
    releases.push({id, project:doc.name, channel:i%2?'instagram':'linkedin',
      auto:scope==='profile'&&i===0, status:'queued', account:'',
      scheduledAt:new Date(Date.now()+(i+1)*3600000).toISOString(), timeZone:'UTC',
      caption:'Explore the new collection in our spring issue.', alt:doc.name})
    const photo=await readFile('../assets/builtin/images/studio/'+['arch','audio','hero','veil'][i]+'.jpg')
    media.set(id,{image:'data:image/jpeg;base64,'+photo.toString('base64')})
  }
  return {projects,releases,media,readProjects:new Set(),readMedia:new Set()}
}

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
    failSave = false,
    failedPuts = 0
  const stores = (desktop || host==='web') ? {profile:await homeStore('profile'),guest:await homeStore('guest')} : undefined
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
  function api(method, path, body, headers={}) {
    const scope=signed?'profile':'guest'
    const store=stores?.[scope]
    const respond=(data,status=200)=>({status,headers:{'Content-Type':'application/json','X-Studio-Workspace':scope},body:JSON.stringify(data)})
    const summary=({id,name,updated,revision,contentType,format})=>({id,name,updated,revision,contentType,format})
    if(failSave && method==='PUT' && path.startsWith('/api/projects/')){
      if(store && headers['x-studio-workspace']!==scope)return respond({error:'Workspace changed'},403)
      failedPuts++
      return respond({error:'Simulated save failure'},503)
    }
    if(store && (path.startsWith('/api/projects') || path.startsWith('/api/deliveries'))) {
      // Never let a stale native bridge request see the other local store.
      if(headers['x-studio-workspace']!==scope) return respond({error:'Workspace changed'},403)
      if(method==='GET'&&path==='/api/projects') return respond([...store.projects.values()].map(summary).sort((a,b)=>b.updated.localeCompare(a.updated)))
      const docId=path.match(/^\/api\/projects\/([\w-]+)$/)?.[1]
      if(docId&&method==='GET'){
        if(!store.projects.has(docId)) return respond({error:'Project not found'},404)
        store.readProjects.add(docId)
        return respond(store.projects.get(docId))
      }
      if(docId&&method==='PUT'){
        const doc=JSON.parse(body)
        if(doc.id!==docId||!store.projects.has(docId)) return respond({error:'Project not found'},404)
        doc.revision=store.projects.get(docId).revision+1
        doc.updated=new Date().toISOString()
        store.projects.set(docId,doc)
        return respond(summary(doc))
      }
      if(method==='GET'&&path==='/api/deliveries') return respond(store.releases)
      const delivery=path.match(/^\/api\/deliveries\/([\w-]+)\/media$/)?.[1]
      if(method==='GET'&&delivery){
        if(!store.media.has(delivery)) return respond({error:'Media not found'},404)
        store.readMedia.add(delivery)
        return respond(store.media.get(delivery))
      }
      if(path.startsWith('/api/deliveries')) return respond({error:'Publishing is disabled in this fixture'},403)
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
      if (pathname.startsWith('/api/')) return route.fulfill(api(req.method(), pathname,req.postData(),req.headers()))
      return route.continue()
    }
    if (/^\/assets\/dist-[\w-]+\.js$/.test(pathname))
      return route.fulfill({
        contentType: 'text/javascript',
        body: `
        export const Window = { IsMaximised: async () => false }
        export const Events = { On: () => () => {} }
        export const Call = { ByName: async (name, method, path, body, headers) =>
          name.endsWith('.Request') ? window.fixtureApi(method, path, body, headers) : undefined }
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
  async function settledHome(scope){
    if(!stores)return
    const home=page.locator('.folio-home')
    await home.waitFor()
    await page.waitForFunction(()=>document.querySelectorAll('.home-record img[data-rendered]').length===4)
    const rows=home.locator('.ag-job')
    await rows.nth(3).waitFor()
    await page.waitForFunction(()=>document.querySelectorAll('.folio-home .ag-job .ag-picture img').length===4)
    // Actual rendered project previews must come from the current store.
    for(const doc of stores[scope].projects.values()) await home.getByText(doc.name,{exact:true}).first().waitFor()
    await home.locator('.ag-pick').first().click()
    await home.locator('.ag-preview .ag-picture img').waitFor()
    assert.deepEqual([...stores[scope].readProjects].sort(),[...stores[scope].projects.keys()].sort())
    assert.deepEqual([...stores[scope].readMedia].sort(),[...stores[scope].media.keys()].sort())
    await page.waitForFunction(()=>[...document.querySelectorAll('.folio-home img')].every(img=>img.complete&&img.naturalWidth>0))
    await page.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('.folio-home img')].map(img=>img.decode()))
    })
  }
  await settledHome('profile')
  if(stores){
    // Set a real isolated display name through the app; email alone is not a name.
    await trigger.click()
    await button(menu,'Account settings').click()
    const settings=page.locator('.ws-profile')
    await button(settings,'Edit profile').click()
    const identity=page.getByRole('dialog').filter({has:page.getByLabel('Display name',{exact:true})})
    await identity.getByLabel('Display name',{exact:true}).fill('Amara Koffi')
    await button(identity,'Save changes').click()
    await identity.waitFor({state:'hidden'})
    await button(page.locator('#studio-navigation'),'Home').click()
    await page.locator('.folio-home h1').getByText('Amara',{exact:true}).waitFor()
    await settledHome('profile')
  }
  if(desktop){
    const nav=page.locator('#studio-navigation')
    const expanded=await nav.boundingBox()
    await button(page,'Collapse navigation').click()
    const current=nav.getByRole('button',{name:'Home',exact:true}).and(nav.locator('[aria-current=page]'))
    await current.waitFor()
    const folded=await nav.boundingBox()
    assert.ok(folded.width>=44&&folded.width<expanded.width/2)
    await page.locator('.folio-home .home-record').nth(3).waitFor()
    await page.locator('.folio-home .ag-job').nth(3).waitFor()
    await page.screenshot({path:out+'/fold-populated-'+theme+'.png',animations:'disabled'})
    await button(page,'Expand navigation').click()
    assert.equal((await nav.boundingBox()).width,expanded.width)
  }
  await trigger.click()
  await menu.getByText(profile.email).waitFor()
  // Open account is available only for Google-only account configuration.
  // This native local-profile / ordinary web fixture has no such authority.
  assert.equal(await button(menu,'Open account').count(),0)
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
  const profilePanel=page.locator('.ws-profile')
  await profilePanel.locator('.ws-membership.ws-config-row').waitFor()
  assert.equal(await page.locator('.ws-membership').count(),1,'One actual plan summary, no duplicate promo')
  await profilePanel.getByRole('heading',{name:'Session',exact:true}).waitFor()
  assert.ok(await button(profilePanel,'Plan details').isEnabled())
  assert.ok(await button(profilePanel,'Sign out').isEnabled())
  assert.ok(await profilePanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Signed profile fits available width')
  if(!installed){
    await profilePanel.getByText('Web · 2 / 3 devices in use',{exact:true}).waitFor()
    await page.getByRole('region',{name:'Google account',exact:true}).waitFor()
    await page.evaluate(()=>document.fonts.ready)
    assert.ok(await profilePanel.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'Profile, actual plan, devices and guarded session fit initial desktop view')
    await page.screenshot({path:out+'/settings-signed-'+theme+'.png',animations:'disabled'})
    await button(profilePanel,'Plan details').click()
    await billing.locator('.vp-grid').waitFor()
    await page.keyboard.press('Escape')
    await billing.waitFor({state:'hidden'})
    await button(profilePanel,'Manage devices').click()
    await overview.getByText(/Active sessions/).waitFor()
    await page.keyboard.press('Escape')
    await overview.waitFor({state:'hidden'})
    await button(profilePanel,'Sign out').click()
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
    // Go to the actual populated Home, open a real document and make a
    // genuine pending rename. Same-document browser Back keeps the dirty
    // editor object in memory; sign-out from Home must still guard its save.
    await page.keyboard.press('Escape')
    await button(page.locator('#studio-navigation'),'Home').click()
    await settledHome('profile')
    const original=[...stores.profile.projects.values()][0]
    const revised=original.name+' · Unsaved revision'
    await page.locator('.home-record').filter({hasText:original.name}).locator('.home-tile').click()
    await page.locator('.pe-board').waitFor()
    failSave=true
    await page.getByTitle('Project options').click()
    await page.getByLabel('Project name',{exact:true}).fill(revised)
    await button(page,'Rename').click()
    assert.equal(stores.profile.projects.get(original.id).name,original.name)
    await page.goBack()
    await page.waitForURL(/#home$/)
    await settledHome('profile')
    await trigger.click()
    await button(menu, 'Sign out').click()
    await button(confirmation, 'Sign out').click()
    const failure = page.getByRole('dialog',{name:'Couldn’t save your work'})
    await failure.waitFor()
    assert.ok(failedPuts>0)
    await failure.getByText(/You’re still signed in/).waitFor()
    await button(failure,'Stay signed in').click()
    await failure.waitFor({state:'hidden'})
    assert.equal(requests,0)
    assert.equal(signed,true)
    await button(menu,'Sign out').click()
    await button(confirmation,'Sign out').click()
    await failure.waitFor()
    const failureGeometry=await failure.evaluate(el=>{
      const r=el.getBoundingClientRect(),style=getComputedStyle(el)
      return {rect:r.toJSON(),theme:document.documentElement.dataset.theme,
        color:style.backgroundColor,ink:style.color,paperToken:style.getPropertyValue('--f-paper').trim(),
        active:el.contains(document.activeElement)?document.activeElement.textContent?.trim():null,
        viewport:[innerWidth,innerHeight]}
    })
    console.log(host,theme,'Failed save prompt geometry',JSON.stringify(failureGeometry))
    assert.equal(failureGeometry.theme,theme)
    const {rect,viewport}=failureGeometry
    assert.ok(rect.width<=490&&rect.height<=290&&rect.left>=0&&rect.top>=0&&
      rect.right<=viewport[0]&&rect.bottom<=viewport[1],'Compact failure dialog fully fits the viewport')
    assert.equal(failureGeometry.color,theme==='dark'?'rgb(35, 39, 39)':'rgb(255, 255, 255)','Actual folio neutral surface, not generic dialog blue')
    assert.equal(failureGeometry.ink,theme==='dark'?'rgb(228, 231, 228)':'rgb(33, 42, 40)','Actual folio contrast')
    assert.equal(failureGeometry.active,'Stay signed in','Default focus is the safe action, not Retry')
    assert.equal(await page.locator('.folio-home .home-record img[data-rendered]').count(),4)
    assert.equal(await page.locator('.folio-home .ag-job .ag-picture img').count(),4)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/saveerror-'+theme+'.png',animations:'disabled'})
    const previousFailures=failedPuts
    await button(failure,'Try again').click()
    await button(failure,'Try again').waitFor()
    assert.ok(failedPuts>previousFailures,'Retry attempts the actual failed save again')
    assert.equal(requests, 0)
    assert.equal(stores.profile.projects.get(original.id).name,original.name)
    failSave = false
    await button(failure,'Try again').click()
    await menu.getByRole('alert').filter({ hasText: 'Could not confirm' }).waitFor()
    assert.equal(new URL(page.url()).hash, '#home')
    assert.equal(stores.profile.projects.get(original.id).name,revised)
    assert.equal(stores.profile.projects.size,4)
    assert.equal(signed,true)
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
  await settledHome('guest')
  await trigger.click()
  assert.equal(await menu.getByText(profile.email).count(), 0)
  assert.equal(await button(menu,'Open account').count(),0)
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
