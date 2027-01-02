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
  else {
    await page.waitForFunction(()=>[...document.querySelectorAll('.home-tile[data-starter]')].length===4&&
      [...document.querySelectorAll('.home-tile[data-starter]')].every(tile=>{
        const art=tile.querySelector('img,canvas')
        return art instanceof HTMLImageElement?art.complete&&art.naturalWidth>0:
          art instanceof HTMLCanvasElement&&art.width>0&&art.height>0&&art.getContext('2d').getImageData(0,0,art.width,art.height).data.some((v,i)=>i%4===3&&v>0)
      }))
    assert.deepEqual(await page.locator('.home-tile[data-starter]').evaluateAll(tiles=>tiles.map(t=>t.dataset.kind)),['poster','video','book','carousel'])
    const focus=await page.locator('.home-tile[data-starter][data-kind=poster] .recent-cover img').evaluate(el=>getComputedStyle(el).objectPosition)
    assert.ok(parseFloat(focus.split(' ')[1])>70,'Static starter artwork must retain the authored headline')
    assert.equal(await page.locator('.home-tile[data-starter][data-kind=book] .recent-cover img').evaluate(el=>getComputedStyle(el).objectPosition.split(' ')[1]),'0%','Book cover crop retains the title above the illustration')
  }
  const badges=await page.locator('.folio-home .home-kind-badge').evaluateAll(nodes=>nodes.map(node=>{
    const tile=node.closest('.home-tile'),cover=tile.querySelector('.recent-cover')
    const style=getComputedStyle(node),c=document.createElement('canvas').getContext('2d')
    const rgb=color=>{c.clearRect(0,0,1,1);c.fillStyle=color;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3).map(v=>v/255)}
    const lum=a=>a.reduce((s,v,i)=>s+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0)
    const a=lum(rgb(style.color)),b=lum(rgb(style.backgroundColor))
    return {kind:node.dataset.contentKind,nativeKind:tile.dataset.kind,label:node.textContent,
      wash:style.backgroundColor,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),
      artFit:getComputedStyle(cover.querySelector('img,canvas')).objectFit}
  }))
  assert.deepEqual(badges.map(b=>b.kind).sort(),['book','carousel','poster','video'])
  assert.ok(badges.every(b=>b.kind===b.nativeKind&&b.label&&b.contrast>=4.5&&b.artFit==='cover'))
  assert.equal(new Set(badges.map(b=>b.wash)).size,4,'Actual project kinds use four distinct canonical material tints')
  if(state==='empty'){
    const date=page.locator('.agenda[data-home=true][data-empty=true] .ag-start-date')
    await date.waitFor()
    const plannerColour=await date.evaluate(e=>{
      const probe=document.createElement('span');probe.style.color='var(--sv-category-carousel)';document.body.append(probe)
      const expected=getComputedStyle(probe).color;probe.remove()
      return {actual:getComputedStyle(e).color,expected}
    })
    assert.equal(plannerColour.actual,plannerColour.expected)
  }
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
    const kind=['poster','video','book','carousel'][i]
    const saved = seed.waitForResponse(r=>r.request().method()==='PUT' && r.url().includes(kind==='book'?'/api/articles/':'/api/projects/'))
    await seed.locator('.home-tile[data-kind="'+kind+'"]').click()
    const committed=await saved
    assert.ok(committed.ok(),await committed.text())
    const native=await (await seed.request.get(committed.url())).json()
    assert.equal(native.revision,1)
    assert.equal(kind==='book'?native.kind:native.contentType,kind)
    if(kind==='video'){assert.ok(native.videoProject&&native.pages.every(p=>p.timing));await seed.locator('.pm-root').waitFor()}
    else if(kind==='book'){assert.ok(native.layout?.cover&&native.blocks.length&&native.status==='draft');await seed.locator('dialog.studio-articles').waitFor()}
    else {assert.ok(native.pages.length>0);if(kind==='carousel')assert.ok(native.pages.length>1);await seed.locator('.pe-board canvas').first().waitFor()}
    const title=native.name??native.title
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
      await button(page,'Collapse navigation').click()
      await page.locator('.s-shell.s-collapse').waitFor()
      assert.equal(await page.locator('.home-record').count(),4)
      assert.equal(await page.locator('.ag-job').count(),4)
      const folded=await page.locator('.folio-home').evaluate(el=>({
        rows:[...el.querySelectorAll('.ag-job')].map(e=>e.getBoundingClientRect().bottom),
        preview:el.querySelector('.ag-preview').getBoundingClientRect().bottom,
        viewport:innerHeight,scrollWidth:el.scrollWidth,width:el.clientWidth,
        coverFilled:[...el.querySelectorAll('.home-record .recent-cover img')].every(e=>getComputedStyle(e).objectFit==='cover')
      }))
      console.log(theme,'populated folded Home',JSON.stringify(folded))
      assert.ok(folded.rows.every(y=>y<=folded.viewport-8),'Folded Home shows all four real release rows')
      assert.ok(folded.preview<=folded.viewport-8,'Folded Home shows the complete preview')
      assert.ok(folded.scrollWidth<=folded.width+1&&folded.coverFilled,'Folded Home fills browse cards without horizontal overflow')
      await capture(page,'fold',theme)
      await button(page,'Expand navigation').click()
      await page.locator('.s-shell.s-collapse').waitFor({state:'hidden'})
      await chooser(page)
      await schedule(page)
      for (const [name, route] of [['My projects','projects'],['Planner','planner'],['Media library','media'],['Brand kits','brand'],['Pack store','packs'],['Trash','trash'],['Settings','settings'],['Help & support','help']])
        await go(page,side,name,route)
      await go(page,side,'Connected accounts','channels')
      await go(page,page,'View all projects','projects')
    }
    await recent.click()
    await page.locator('.pe-board canvas').first().waitFor()
    await page.close()
  }
  assert.deepEqual(errors,[])
} finally {await browser.close()}
