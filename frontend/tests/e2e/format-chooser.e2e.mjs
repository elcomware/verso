import { reviewPhone, reviewShot } from '../helpers/review-shot.mjs'
import {categoryIcons} from '../helpers/category-icons.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/'
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme,
    })
    // Each new profile can inherit the prior French project's locale in Auto.
    await page.addInitScript(()=> {
      const key='social-studio.account-language'
      if(!localStorage.getItem(key)) localStorage.setItem(key,'en')
    })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const checkInset = async () => {
      const description = await page.locator('.format-chooser > p').last().boundingBox()
      const cards = await page.locator('.format-chooser .format-cards').boundingBox()
      assert.ok(Math.abs(description.x - cards.x) < 1, 'Chooser description aligns with its cards')
    }
    const open = async () => {
      await page.goto(url + '#home')
      await page.locator('.home-primary:visible, .ws-dock .ws-to-create:visible').click()
      await page.locator('.format-chooser').waitFor()
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('.format-cards img,.home-tile img')].filter(i=>i.currentSrc||i.src).map(i=>i.decode()))
      })
      await checkInset()
    }
    const choose = (id) => page.locator('[data-format="' + id + '"]').click()
    const shot = (id) => reviewShot(page, { path: out + '/' + id + '-' + colorScheme + '.png' })
    await page.goto(url+'#home')
    const nav=page.locator('.studio-menu')
    await nav.locator('[data-category-icon=home]').waitFor()
    const navColours=await categoryIcons(nav,['home','projects','planner','media','brand','packs','settings','help'])
    await shot('category-navigation')
    await open()
    const themeGroup = page.getByRole('group', { name: 'App appearance' })
    for (const mode of ['Dark', 'Light', 'System']) {
      const toggle = themeGroup.getByRole('button', { name: mode, exact: true })
      await toggle.click()
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
      assert.equal(
        await page.locator('html').getAttribute('data-theme'),
        mode === 'System' ? colorScheme : mode.toLowerCase(),
      )
    }
    const formats=await categoryIcons(page.locator('.format-quick-grid'),['post','carousel','infographic','diagram','video','article','book','whiteboard','animation-2d','animation-3d'])
    assert.equal(navColours.home,formats.post,'Home and poster share the emerald semantic family')
    assert.equal(navColours.projects,formats.infographic,'Projects and information family share ochre')
    assert.equal(navColours.media,formats.diagram,'Media and diagram family share mineral teal')
    const graph = await page.locator('[data-format=diagrams] svg').boundingBox()
    assert.ok(graph.width >= 16 && graph.height >= 16 && graph.width <= 32)
    assert.equal(await page.locator('.format-chooser .format-quick-grid').count(),1)
    assert.equal(await page.locator('.format-quick-grid [data-format]').count(),12)
    assert.ok(await page.locator('.format-quick-grid [data-format=caption]').isVisible())
    assert.ok(await page.locator('footer [data-format=mockup]').isVisible())
    for (const kind of ['whiteboard','animation-2d','animation-3d']) {
      assert.ok(await page.locator('.format-quick-grid [data-format='+kind+']').isVisible())
    }
    await page.mouse.move(1,1)
    const materialCards=await page.locator('.format-quick-grid button[data-category-surface]').evaluateAll(nodes=>nodes.map(node=>{
      const s=getComputedStyle(node),r=node.getBoundingClientRect(),c=document.createElement('canvas').getContext('2d')
      const rgb=v=>{c.clearRect(0,0,1,1);c.fillStyle=v;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3).map(n=>n/255)}
      const lum=a=>a.reduce((n,v,i)=>n+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0)
      const a=lum(rgb(s.color)),b=lum(rgb(s.backgroundColor))
      return {wash:s.backgroundColor,y:Math.round(r.y),contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}
    }))
    assert.equal(materialCards.length,10,'Only actual format cards use category materials')
    assert.ok(materialCards.every(card=>card.contrast>=4.5))
    assert.ok(new Set(materialCards.map(card=>card.wash)).size>=7,'Real formats use shared semantic colour families')
    assert.equal(await page.locator('.format-quick-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3)
    assert.equal(new Set(materialCards.map(card=>card.y)).size,4,'Desktop keeps the four existing rows')
    await shot('quicknew')
    const button=(scope,name)=>scope.getByRole('button',{name,exact:true})
    const chooser=page.locator('.format-chooser')
    const custom=page.locator('.custom-canvas')
    const customOpen=button(chooser,'Custom size')
    await customOpen.click()
    await custom.waitFor()
    await shot('custom')
    const width=custom.getByLabel('Width (px)')
    const height=custom.getByLabel('Height (px)')
    const name=custom.getByLabel('Project name')
    const submit=button(custom,'Create poster')
    await custom.getByLabel('Preset').selectOption('square')
    assert.equal(await height.inputValue(),'1080')
    await custom.getByLabel('Preset').selectOption('portrait')
    await button(custom,'Lock aspect ratio').click()
    await width.fill('800')
    assert.equal(await height.inputValue(),'1000')
    await height.fill('500')
    assert.equal(await width.inputValue(),'400')
    await button(custom,'Lock aspect ratio').click()
    for (const invalid of ['','900.2','4097','127','2100']) {
      await width.fill(invalid)
      assert.ok(await submit.isDisabled())
    }
    await width.fill('400')
    await name.fill('   ')
    assert.ok(await submit.isDisabled())
    await button(custom,'Cancel').click()
    await custom.waitFor({state:'hidden'})
    assert.ok(await customOpen.evaluate(el=>el===document.activeElement))
    await choose('videos')
    await page.locator('[data-format=whiteboard]').waitFor()
    await checkInset()
    assert.ok(await chooser.locator('[data-format=video]').evaluate(el=>el===document.activeElement))
    await shot('video-choices')
    await themeGroup.getByRole('button', { name: 'System' }).focus()
    await page.keyboard.press('Escape')
    await page.locator('[data-format=posters]').waitFor()
    assert.ok(await chooser.locator('[data-format=videos]').evaluate(el=>el===document.activeElement))
    await choose('videos')
    await page.getByRole('button', { name: 'All formats' }).click()
    await choose('posters')
    await page.locator('.new-title').getByRole('button', { name: 'Blank poster' }).waitFor()
    for (const [key,title] of Object.entries({quick:'Blank carousel',info:'Blank infographic',diagrams:'Blank diagram',articles:'New article',books:'New book'})) {
      await open()
      await choose(key)
      await page.waitForURL(url+'#'+key)
      await button(page.locator('.new-title'),title).waitFor()
    }
    await open()
    await button(chooser,'Open wizard').click()
    await page.locator('dialog.guided-flow[open]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('dialog.guided-flow[open]').waitFor({state:'hidden'})
    await open()
    await button(chooser,'Browse templates').click()
    await page.waitForURL(url+'#create')
    await button(page.locator('.new-title'),'Blank post').waitFor()
    for (const kind of ['video', 'whiteboard', 'animation-2d', 'animation-3d']) {
      await open()
      await choose('videos')
      await choose(kind)
      await page.locator('.official .starter-proof').waitFor()
      assert.equal(await page.getByLabel('Format', { exact: true }).first().inputValue(), kind)
    }
    for(const kind of ['whiteboard','animation-2d','animation-3d']){
      await open()
      await choose(kind)
      await page.locator('.official .starter-proof').waitFor()
      assert.equal(await page.getByLabel('Format',{exact:true}).first().inputValue(),kind)
    }
    await reviewPhone(page)
    await open()
    await shot('new-mobile')
    await page.setViewportSize({width:360,height:806})
    const compactCards=await page.locator('.format-quick-grid [data-format]').evaluateAll(nodes=>nodes.map(node=>{
      const r=node.getBoundingClientRect();return {y:Math.round(r.y),width:r.width,height:r.height}
    }))
    assert.equal(compactCards.length,12)
    assert.equal(new Set(compactCards.map(card=>card.y)).size,3)
    assert.ok(compactCards.every(card=>card.width>=44&&card.height>=44))
    assert.ok(await page.locator('.format-chooser').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await shot('new-material-360')
    await page.setViewportSize({width:390,height:844})
    for(const starter of ['showcase-coastal-forms','showcase-room-to-grow']) {
      const card=page.locator('[data-quick-starter="'+starter+'"]')
      assert.ok(await card.isVisible())
      await card.locator('img').evaluate(img=>img.decode())
      assert.ok(await card.locator('img').evaluate(img=>img.naturalWidth>0))
    }
    assert.ok(await page.locator('.format-chooser').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    await page.keyboard.press('Escape')
    await page.locator('.format-chooser').waitFor({ state: 'detached' })
    assert.equal((await (await page.request.get(url + 'api/projects')).json()).length, colorScheme==='light' ? 0 : 1)
    await page.setViewportSize({width:1480,height:960})
    await button(page,'Account menu').click()
    await page.locator('#ws-account-options select').selectOption('fr')
    await page.keyboard.press('Escape')
    await page.setViewportSize({width:320,height:680})
    await open()
    await button(chooser,'Sur mesure').click()
    await custom.waitFor()
    await shot('custom-phone-fr')
    assert.ok(await custom.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await custom.getByLabel('Largeur (px)').fill('900')
    await custom.getByLabel('Hauteur (px)').fill('1600')
    await custom.getByLabel('Nom du projet').fill('Cours de sciences · '+colorScheme)
    await button(custom,'Créer l’affiche').click()
    const board=page.locator('.pe-board canvas[width="900"][height="1600"]').first()
    await board.waitFor()
    await page.setViewportSize({width:1480,height:960})
    const saved=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/'))
    await page.keyboard.press('Control+s')
    assert.ok((await saved).ok())
    const rows=await (await page.request.get(url+'api/projects')).json()
    const row=rows.find(r=>r.name==='Cours de sciences · '+colorScheme)
    const project=await (await page.request.get(url+'api/projects/'+row.id)).json()
    assert.deepEqual([project.contentType,project.format,project.platform],['poster','custom-900x1600','Other'])
    await page.reload()
    await board.waitFor()
    await page.goto(url+'#home')
    await button(page,'Menu du compte').click()
    await page.locator('#ws-account-options select').selectOption('en')
    await button(page,'Account menu').waitFor()
    await page.keyboard.press('Escape')
    assert.deepEqual(errors, [])
    await page.close()
  }
  const phone=await browser.newPage({viewport:{width:390,height:844},colorScheme:'light'})
  await phone.addInitScript(()=>localStorage.setItem('social-studio.account-language','en'))
  await phone.goto(url+'#home')
  const prior=(await (await phone.request.get(url+'api/projects')).json()).map(row=>row.id)
  await phone.locator('.home-primary:visible, .ws-dock .ws-to-create:visible').click()
  await phone.locator('[data-quick-starter="showcase-coastal-forms"]').click()
  await phone.locator('.pe-board canvas').first().waitFor()
  await phone.waitForFunction(async prior=>{
    const rows=await (await fetch('/api/projects')).json()
    return rows.some(row=>!prior.includes(row.id)&&row.name==='Coastal Forms')
  },prior)
  await phone.close()
  for(const colorScheme of ['light','dark']){
    const quick=await browser.newPage({viewport:{width:390,height:844},colorScheme})
    await quick.addInitScript(()=>localStorage.setItem('social-studio.account-language','en'))
    await quick.goto(url+'#home')
    const prior=(await (await quick.request.get(url+'api/projects')).json()).map(row=>row.id)
    await quick.locator('.home-primary:visible, .ws-dock .ws-to-create:visible').click()
    await quick.locator('.format-quick-grid [data-format=caption]').click()
    const caption=quick.getByLabel('Post caption',{exact:true}).last()
    await caption.waitFor()
    const text='Real caption draft from quick create '+colorScheme
    await caption.fill(text)
    await quick.keyboard.press('Control+s')
    await quick.waitForFunction(async({prior,text})=>{
      const rows=await (await fetch('/api/projects')).json()
      const row=rows.find(row=>!prior.includes(row.id)&&row.name==='Untitled caption')
      if(!row)return false
      const project=await (await fetch('/api/projects/'+row.id)).json()
      return project.pages[0].en.caption===text
    },{prior,text})
    await quick.goto(url+'#home')
    await quick.locator('.home-intro').waitFor()
    assert.equal(await quick.getByLabel('Post caption',{exact:true}).count(),0,'Leaving the draft clears the one-shot tool intent')
    await quick.close()
  }
  console.log(
    'Chooser, direct motion shortcuts, 6 starter galleries, wizard, new starter copy, custom dimensions and mobile persistence passed',
  )
} finally {
  await browser.close()
}
