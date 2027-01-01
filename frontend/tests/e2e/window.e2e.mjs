// Verify the release UI against a deterministic window port. Real OS tests
// remain separate. No requests leave the browser in this suite.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const work = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(work, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const queue = [
  {
    id: 'one',
    auto: true,
    status: 'queued',
    project: 'December',
    channel: 'instagram',
    scheduledAt: '2099-12-01T10:00:00Z',
  },
]
const mock = `
let large = false
window.calls = []
window.queue=${JSON.stringify(queue)}
window.queueWrites=0
export const Events = {On:(name,cb)=>{ if(name==='studio:request-close')window.onSystemClose=cb;return ()=>{} }}
export const Window = {
 Minimise:async()=>window.calls.push('minimise'),
 IsMaximised:async()=>large,
 ToggleMaximise:async()=>{large=!large;window.calls.push(large?'maximise':'restore')},
 Close:async()=>window.calls.push('close')
}
export const Call = {ByName:async(name,method,path)=>{
 if(name==='github.com/elcomware/verso/internal/adapters/host.Bridge.SetCloseGuard') {window.calls.push('guard-'+method);return}
 if(name.endsWith('.Begin')) {
   if(!window.retryCopy) throw Error('VERSO_EXPORT_DESTINATION')
   window.copyName=method
   return true
 }
 if(name.endsWith('.Finish')) return 'saved'
 if(!name.endsWith('.Request'))return
 if(window.failSave && method==='PUT')return {status:503,headers:{},body:'{}'}
 if(new URLSearchParams(location.search).has('standalone')){
   if(path.startsWith('/api/account/google/')) window.calls.push('unavailable-google-request')
   if(path==='/api/billing') return {
     status:200, headers:{'X-Studio-Workspace':'standalone','X-Studio-Local':'personal'},
     body:JSON.stringify({tier:'free',configured:false,preview:false})
   }
 }
 if(method==='PUT') window.calls.push('saved')
 if(window.failQueue && path==='/api/deliveries')return {status:503,headers:{},body:'{}'}
 if(path.startsWith('/api/deliveries') && method!=='GET')window.queueWrites++
 const rows = path==='/api/kits'?{brand:null,packs:[]}:path==='/api/billing'?{tier:'free',configured:false,preview:true}:path==='/api/deliveries' ? window.queue : method==='GET' ? [] : {revision:1}
 return {status:200,headers:{},body:JSON.stringify(rows)}
}}
`
try {
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1380, height: 900 } })
  page.setDefaultTimeout(14000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (route) => {
    const { pathname: path, hostname } = new URL(route.request().url())
    if (hostname !== 'wails.localhost') return route.abort()
    if (/^\/assets\/dist-[\w-]+\.js$/.test(path))
      return route.fulfill({ contentType: 'text/javascript', body: mock })
    await route.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) })
  })
  await page.goto('https://wails.localhost/?host=desktop&start=post')
  const button = (title) => page.getByTitle(title, { exact: true })
  await page.locator('.pe-head').waitFor()
  assert.equal(new URL(page.url()).hash, '#canvas')
  await page.waitForFunction(() => window.calls.includes('saved'))
  const checkTitlebar = async (selector) => {
    const bar = page.locator(selector)
    const stats = await bar.evaluate(el => {
      const rect = el.getBoundingClientRect()
      const drag = el.querySelector('.pe-drag,.ws-drag')
      const controls = Array.from(el.querySelectorAll('.win-controls button')).map(button => {
        const r = button.getBoundingClientRect()
        return r.left >= rect.left && r.right <= rect.right + 1 && r.top >= rect.top && r.bottom <= rect.bottom + 1 &&
          r.width >= 30 && r.height >= 28 && getComputedStyle(button).getPropertyValue('--wails-draggable').trim() === 'no-drag'
      })
      return [rect.height, el.scrollWidth <= el.clientWidth + 1, drag.offsetWidth >= 32, ...controls]
    })
    const {width,height}=page.viewportSize()
    const expected=selector==='.ss-header' ? (width>=1050?64:42) : (width>1100 && height>=740?60:42)
    assert.deepEqual(stats, [expected, true, true, true, true, true], 'Title bar and window controls at ' + page.viewportSize().width)
  }
  await checkTitlebar('.pe-head')
  await page.screenshot({ path: work + '/window.png' })
  await page.locator('.sv-modes [data-stage="publish"]').click()
  await page.getByRole('button', {name:'Send a copy',exact:true}).click()
  const output = page.locator('.poster-output')
  const copy = output.getByRole('button', { name: 'Save .verso copy', exact: true })
  await output.getByRole('checkbox', { name: /permission/ }).check()
  await copy.click()
  await output.getByRole('alert').filter({ hasText: /folder you can write to/ }).waitFor()
  await page.evaluate(() => window.onSystemClose())
  const pending = page.getByRole('dialog', { name: 'Project copy pending' })
  await pending.getByRole('button', { name: 'Keep open' }).click()
  await pending.waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => window.calls.includes('close')), false)
  assert.ok(await output.getByRole('checkbox', { name: /permission/ }).isChecked())
  await page.evaluate(() => window.retryCopy=true)
  await copy.click()
  await output.waitFor({ state: 'hidden' })
  assert.match(await page.evaluate(() => window.copyName), /\.verso$/)
  await page.locator('.sv-modes [data-stage="design"]').click()
  await button('Minimise window').click()
  await button('Maximise window').click()
  await button('Restore window').click()
  await page.setViewportSize({ width: 820, height: 530 })
  await checkTitlebar('.pe-head')
  await page.screenshot({ path: work + '/compact.png' })
  assert.equal(await page.locator('.pe-head').evaluate((el) => el.scrollWidth === el.clientWidth), true)
  assert.equal(
    await page
      .locator('.pe-head .pe-drag').first()
      .evaluate((el) => getComputedStyle(el).getPropertyValue('--wails-draggable').trim()),
    'drag',
  )
  await button('Project options').click()
  await page.getByLabel('Project name').fill('December')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await page.evaluate(()=>window.failSave=true)
  await button('Close window').click()
  const failure=page.getByRole('dialog',{name:'Couldn’t save your work'})
  await failure.waitFor()
  assert.equal(await failure.getByText('Close anyway').count(),0)
  assert.equal(await page.evaluate(()=>window.calls.includes('close')),false)
  await page.evaluate(()=>window.failSave=false)
  await failure.getByRole('button',{name:'Try again'}).click()
  await page.getByRole('heading',{name:'Keep automatic posting active?'}).waitFor()
  await page.getByText('Keep open', { exact: true }).click()
  assert.equal(await page.locator('.pe-title b').innerText(), 'December')
  assert.equal(await page.evaluate(() => window.queueWrites), 0)
  assert.deepEqual(await page.evaluate(() => window.queue), queue)
  assert.equal(await page.evaluate(() => window.calls.includes('close')), false)
  await page.evaluate(() => window.onSystemClose())
  await page.getByText('Close anyway', { exact: true }).click()
  await page.waitForFunction(() => window.calls.at(-1) === 'close')
  assert.deepEqual(await page.evaluate(() => window.calls), [
    'guard-true',
    'saved',
    'guard-true', // Publish mounts its own window controls.
    'guard-true', // Return to Design after the successful retry.
    'minimise',
    'maximise',
    'restore',
    'saved',
    'guard-false',
    'close',
  ])
  await page.goto('https://wails.localhost/#advanced')
  await page.locator('.pe-head').waitFor()
  assert.equal(await page.locator('.win-controls').count(), 0)
  await page.setViewportSize({ width: 1380, height: 900 })
  await page.goto('https://wails.localhost/?host=desktop')
  await page.locator('.sh-home').waitFor()
  for (const [width, height] of [[820,530], [1280,720], [1920,1080], [2560,1440], [1380,900]]) {
    await page.setViewportSize({width, height})
    await checkTitlebar('.ss-header')
    if (width > 950) assert.equal((await page.locator('.slogo').boundingBox()).height, 64)
  }
  assert.equal(new URL(page.url()).hash, '#home')
  assert.equal(await page.locator('.launch').count(), 0)
  assert.equal(await page.locator('.win-controls').count(), 1)
  assert.equal(await page.evaluate(() => window.calls.includes('saved')), false)
  await page.setViewportSize({width:1480,height:960})
  for (const theme of ['light','dark']) {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto('https://wails.localhost/?host=desktop&themeTest='+theme+'#home')
    await page.locator('.sh-home').waitFor()
    await page.evaluate(()=>{
      const one=window.queue[0]
      window.queue.push({...one,id:'two',status:'sending'}, {...one,id:'manual',auto:false}, {...one,id:'done',status:'delivered'})
      window.onSystemClose()
      window.onSystemClose()
    })
    const modal=page.getByRole('dialog',{name:'Keep automatic posting active?'})
    await modal.getByText(/2 automatic posts are pending/).waitFor()
    assert.equal(await page.locator('dialog[open]').count(),1)
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:work+'/close-'+theme+'.png',animations:'disabled'})
    await page.keyboard.press('Enter')
    await modal.waitFor({state:'hidden'})
    assert.equal(await page.evaluate(()=>window.calls.includes('close')),false)
    assert.equal(await page.evaluate(()=>window.queueWrites),0)
  }
  await page.evaluate(() => {
    location.hash = 'landing'
  })
  await page.waitForFunction(() => location.hash === '#home')
  assert.equal(await page.locator('.launch').count(), 0)
  await page.getByRole('button', { name: 'New content', exact: true }).first().click()
  await page.getByRole('dialog').getByRole('button',{name:'Browse templates',exact:true}).click()
  await page.waitForURL(url => url.hash === '#create')
  await page.locator('.new-title').getByRole('button', { name: 'Blank post', exact: true }).waitFor()
  await page.locator('.official .sh-open').first().waitFor()
  await page.goBack()
  await page.locator('.sh-home').waitFor()
  assert.equal(await page.locator('.launch').count(), 0)
  await page.evaluate(() => localStorage.setItem('social-studio.account-language', 'fr'))
  await page.setViewportSize({ width: 820, height: 530 })
  await page.goto('https://wails.localhost/?host=desktop&start=post')
  await page.locator('.pe-head').waitFor()
  await checkTitlebar('.pe-head')
  await button('Agrandir la fenêtre').click()
  await button('Restaurer la fenêtre').click()
  const confirm = page.locator('.win-confirm')
  await button('Fermer la fenêtre').click()
  await confirm.getByText('Garder ouvert', { exact: true }).waitFor()
  await confirm.getByText(/Une publication automatique/).waitFor()
  assert.equal(await confirm.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1), true)
  assert.equal(await confirm.evaluate(el => el.querySelector('.gold') === document.activeElement), true)
  await page.screenshot({ path: work + '/french-queue.png' })
  await page.keyboard.press('Enter')
  await confirm.waitFor({state:'hidden'})
  assert.equal(await page.evaluate(() => window.calls.includes('close')), false)
  await page.evaluate(() => {
    window.failQueue = true
    window.onSystemClose()
    window.onSystemClose()
  })
  await confirm.getByRole('heading', {name: 'Fermer sans vérification ?'}).waitFor()
  assert.equal(await confirm.evaluate(el => el.querySelector('.gold') === document.activeElement), true)
  await page.keyboard.press('Escape')
  await confirm.waitFor({state:'hidden'})
  assert.equal(await page.evaluate(() => window.calls.includes('close')), false)
  assert.equal(await page.evaluate(() => window.queueWrites), 0)
  await page.evaluate(()=>localStorage.setItem('social-studio.account-language','en'))
  await page.goto('https://wails.localhost/?host=desktop&draft#articles')
  await page.getByRole('button',{name:'New article',exact:true}).click()
  const headline=page.getByLabel('Headline',{exact:true})
  const writingHeader = page.locator('dialog.studio-articles[open] header.ar-top')
  await writingHeader.locator('.win-controls').waitFor()
  assert.equal(await page.locator('.win-controls').count(),1)
  for (const [width,height] of [[820,530],[1280,720],[1480,960]]) {
    await page.setViewportSize({width,height})
    assert.equal(await writingHeader.evaluate(el=>el.scrollWidth<=el.clientWidth+1), true)
    assert.equal(await writingHeader.locator('.win-controls button').count(),3)
    assert.equal(await writingHeader.locator('.wr-native-window-slot').evaluate(el=>el.getBoundingClientRect().right<=innerWidth),true)
  }
  await page.screenshot({path:work+'/writing-window.png',animations:'disabled'})
  await writingHeader.getByTitle('Minimise window',{exact:true}).click()
  await writingHeader.getByTitle('Maximise window',{exact:true}).click()
  await writingHeader.getByTitle('Restore window',{exact:true}).click()
  await headline.fill('Keep this unsaved draft')
  await writingHeader.getByTitle('Close window',{exact:true}).click()
  const draftWarning=page.getByRole('dialog',{name:'Finish editing first'})
  await draftWarning.waitFor()
  await draftWarning.getByRole('button',{name:'Keep open'}).click()
  assert.equal(await headline.inputValue(),'Keep this unsaved draft')
  assert.equal(await page.evaluate(()=>window.calls.includes('close')),false)
  await page.getByRole('button',{name:'Close articles',exact:true}).click()
  await page.getByRole('button',{name:/^Discard/}).last().click()
  await page.locator('dialog.studio-articles').waitFor({state:'hidden'})
  await page.locator('.ss-header .win-controls').waitFor()
  assert.equal(await page.locator('.win-controls').count(),1)
  await page.evaluate(()=>location.hash='home')
  await page.locator('.sh-home').waitFor()
  await page.evaluate(()=>{
    window.queue[0].auto=false
    window.onSystemClose()
  })
  await page.waitForFunction(()=>window.calls.includes('close'))
  assert.equal(await page.evaluate(()=>window.queueWrites),0)
  await page.evaluate(()=>localStorage.setItem('social-studio.account-language','fr'))
  // Real standalone desktop reports the local workspace in a bridge header.
  // A display preference alone must never open an account or change the plan.
  const standalone = 'https://wails.localhost/?host=desktop&standalone'
  await page.goto(standalone)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Créer un profil local')
  const displayName = page.getByLabel('Nom affiché')
  await displayName.fill('   ')
  await click('Enregistrer et continuer')
  await page.locator('#local-name-error').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('social-studio.device.profile')), null)
  await displayName.fill('Élodie')
  await click('Enregistrer et continuer')
  await page.locator('.sh-home').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('social-studio.device.profile')), '"Élodie"')
  assert.equal(await page.locator('#active-plan').innerText(), 'Free')
  assert.ok(!(await page.evaluate(() => window.calls.includes('unavailable-google-request'))))
  await page.evaluate(() => localStorage.setItem('social-studio.account-language', 'en'))
  await page.goto(standalone + '&reopened')
  await click('Continue with local profile · Élodie')
  await page.locator('.sh-home').waitFor()
  assert.equal(await page.locator('#active-plan').innerText(), 'Free')
  assert.ok(!(await page.evaluate(() => window.calls.includes('unavailable-google-request'))))
  console.log('Standalone desktop profile creation in French and reopening in English passed without Google.')
  assert.deepEqual(errors, [])
  console.log(
    'Direct Home, native history, custom title bar, save-before-close, native close request, queue warning and mobile exclusion passed with a mock host.',
  )
} finally {
  await browser.close()
}
