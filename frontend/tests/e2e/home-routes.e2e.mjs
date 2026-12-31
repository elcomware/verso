// Disposable loopback projects. Only membership for the limited role is simulated.
import {homeViewports} from '../helpers/home-viewports.mjs'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/'
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const errors = []
const button = (el, name) => el.getByRole('button', { name, exact: true })
const themes = ['light', 'dark']
async function open(theme, limited = false) {
  const page = await browser.newPage({
    viewport: {width:1480, height:960}, colorScheme:theme, serviceWorkers:'block',
    deviceScaleFactor:2, locale:'en-GB',
  })
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(9000)
  await page.route('**/*', async route => {
    const url = route.request().url()
    if (!url.startsWith(root)) return route.abort()
    if (limited && url === root + 'api/billing') {
      const response = await route.fetch()
      const plan = await response.json()
      const id = 'a'.repeat(32)
      return route.fulfill({headers:{"X-Studio-Workspace":response.headers()["x-studio-workspace"]},
        json:{...plan, signedIn:true, accountEnabled:true, accountId:id,
          workspace:{id,role:'editor',actions:['projects.read','projects.write','assets.read','assets.write']}}})
    }
    return route.continue()
  })
  await page.goto(root + '#home')
  await page.locator('.folio-home').waitFor()
  return page
}
async function capture(page, state, theme) {
  if (state !== 'empty') await page.waitForFunction(() => document.querySelectorAll('.home-record img[data-rendered]').length === 4)
  await page.waitForFunction(() => [...document.querySelectorAll('.folio-home img')].every(i => i.complete && i.naturalWidth > 0))
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.querySelectorAll('.folio-home img')].map(i => i.decode()))
  })
  await page.screenshot({path:out+'/'+state+'-'+theme+'.png', animations:'disabled'})
  console.log(theme, state)
}
async function chooser(page) {
  await page.locator('.home-primary').click()
  await page.locator('.format-chooser').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.format-chooser').waitFor({state:'hidden'})
}
async function schedule(page) {
  await button(page, 'Schedule post').first().click()
  await page.getByRole('dialog').first().waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').first().waitFor({state:'hidden'})
}
async function go(page, scope, name, route) {
  console.log('open',name)
  await button(scope,name).click()
  await page.waitForURL(root+'#'+route)
  if (route==='help') {
    const dialog=page.getByRole('dialog',{name:'Help & support'})
    await dialog.waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
  } else await page.locator('.folio-home').waitFor({state:'hidden'})
  await page.goto(root+'#home')
  await page.locator('.folio-home').waitFor()
}
try {
  for (const theme of themes) {
    const page = await open(theme)
    await page.getByText('No releases scheduled').waitFor()
    await capture(page,'empty',theme)
    await chooser(page)
    await schedule(page)
    await button(page,'Browse starters').click()
    await page.waitForURL(root+'#posters')
    await button(page,'Official projects').and(page.locator('[aria-pressed=true]')).waitFor()
    await page.close()
  }
  // Open all four first-visit galleries before storing the first editable copy.
  const seeds = await Promise.all(themes.concat(themes).map(theme => open(theme)))
  for (let i = 3; i >= 0; i--) {
    const seed = seeds[i]
    const saved = seed.waitForResponse(r=>r.request().method()==='PUT' && r.url().includes('/api/projects/'))
    await seed.locator('.home-tile').nth(i).click()
    assert.ok((await saved).ok())
    await seed.locator('.pe-board canvas').first().waitFor()
    const title = ['Coastal Forms', 'In Good Hands', 'Room to Grow', 'Flux Studio'][i]
    const photo = await readFile('../assets/builtin/images/studio/'+['arch','audio','hero','veil'][i]+'.jpg')
    const response = await seed.request.post(root+'api/deliveries', {data:{
      id:'home-release-'+i, project:title, channel:i%2?'instagram':'linkedin', auto:false,
      scheduledAt:new Date(Date.now()+(i+1)*3600000).toISOString(), timeZone:'Africa/Lome',
      caption:'Explore the new collection in our spring issue from Lomé.', alt:title,
      image:'data:image/jpeg;base64,'+photo.toString('base64'),
    }})
    assert.ok(response.ok(), await response.text())
    await seed.close()
  }
  for (const theme of themes) await homeViewports({browser,root,out,theme,errors})
  for (const limited of [true,false]) for (const theme of themes) {
    const page = await open(theme,limited)
    const side = page.locator('#studio-navigation')
    const recent = page.locator('.home-record .home-tile').first()
    await recent.waitFor()
    if (limited) {
      const links = page.locator('.home-links')
      await links.waitFor()
      assert.equal(await page.locator('.agenda').count(),0)
      assert.equal(await button(side,'Planner').count(),0)
      await capture(page,'limited',theme)
      await button(page,'Account menu').click()
      await page.locator('.ws-account-access').waitFor()
      await page.keyboard.press('Escape')
      for (const [name, route] of [['Media library','media'],['Brand kits','brand'],['My projects','projects'],['Workspace settings','settings']])
        await go(page, links, name, route)
    } else {
      await page.locator('.ag-job').nth(3).waitFor()
      await page.locator('.ag-pick').first().click()
      await page.locator('.ag-preview').waitFor()
      await capture(page,'home',theme)
      await chooser(page)
      await schedule(page)
      for (const [name, route] of [['My projects','projects'],['Planner','planner'],['Media library','media'],['Brand kits','brand'],['Pack store','packs'],['Trash','trash'],['Settings','settings'],['Help & support','help']])
        await go(page,side,name,route)
      await button(side,'Connected accounts').click()
      await page.getByRole('dialog').first().waitFor()
      await page.keyboard.press('Escape')
      await go(page,page,'View all projects','projects')
    }
    await recent.click()
    await page.locator('.pe-board canvas').first().waitFor()
    await page.close()
  }
  assert.deepEqual(errors,[])
} finally {await browser.close()}
