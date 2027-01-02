import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { projectInput,envelope } from '../helpers/native.mjs'
import { unzipSync } from 'fflate'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      locale: 'en-GB',
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(15000)
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const gallery = page.locator('.starter-gallery.official')
    const dialog = page.getByRole('dialog')
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const tile = gallery.locator('[data-starter="official:showcase-coastal-forms"] .sh-open')
    const shot = async (id) => {
      // decode() can reject before lazy loading starts after navigation.
      // Wait for real pixels on the current tiles, then require valid decoding.
      await page.waitForFunction(() => {
        const covers = [...document.querySelectorAll('.official .sh-cover img')]
        return covers.length > 0 && covers.every(i => i.complete && i.naturalWidth > 0)
      })
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.querySelectorAll('.official .sh-cover img')].map((i) => i.decode()),
        )
      })
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const project=await seedDesign(page,root,theme==='light'?'field':'clay')
    const library=page.locator('.ws-project')
    await btn('Options for '+project.name,library).click()
    await btn('Save as template',dialog).click()
    await btn('Starters', library).click()
    await tile.waitFor()
    const shelfBar=gallery.locator('.sv-gallery-bar')
    const shelfHeading=shelfBar.getByRole('heading',{name:'Built-in starters',exact:true})
    const shelfFilters=btn('Filters',shelfBar), shelfSaved=btn('Saved',shelfBar)
    const [headingBox,filterBox,savedBox]=await Promise.all([shelfHeading.boundingBox(),shelfFilters.boundingBox(),shelfSaved.boundingBox()])
    const cy=box=>box.y+box.height/2
    assert.ok(Math.abs(cy(headingBox)-cy(filterBox))<2 && Math.abs(cy(filterBox)-cy(savedBox))<2,
      'Collection heading and real advanced controls fit the same desktop row')
    assert.ok(headingBox.x+headingBox.width<=filterBox.x && filterBox.x+filterBox.width<=savedBox.x)
    // The collection's first page is curated from genuine, still-filterable
    // inventory, and retains the source's format (never relabel a poster).
    const expected=[
      ['showcase-coastal-forms','Poster'],['trail','Book'],['showcase-built-for-work','Poster'],['seeds','Carousel'],
      ['rain-film','Video'],['clay','Article'],['walk','Infographic'],['rain','Diagram'],
    ]
    const ids=()=>gallery.locator('.sh-tile').evaluateAll(cards=>cards.map(c=>c.dataset.starter))
    assert.deepEqual(await ids(),expected.map(([id])=>'official:'+id))
    for(const [id,format] of expected){
      const card=gallery.locator('[data-starter="official:'+id+'"]')
      assert.match(await card.locator('.sh-open small').innerText(),new RegExp('^'+format+' · '))
    }
    await page.waitForFunction(()=>{
      const covers=[...document.querySelectorAll('.starter-collection .official .sh-cover')]
      return covers.length===8&&covers.every(el=>{
        const image=el.querySelector('img'),canvas=el.querySelector('canvas'),sample=el.querySelector('.wr-sample .wr-heading')
        if(image)return image.complete&&image.naturalWidth>0&&image.naturalHeight>0
        if(canvas)return canvas.width>0&&canvas.height>0&&canvas.getContext('2d')?.getImageData(
          Math.floor(canvas.width/2),Math.floor(canvas.height/2),1,1).data[3]>0
        return !!sample?.textContent?.trim()
      })
    })
    const fitCovers=()=>gallery.locator('.sh-cover').evaluateAll(covers=>covers.every(el=>{
      const r=el.getBoundingClientRect(),art=el.querySelector(':scope > img,:scope > canvas,:scope > .wr-sample')
      if(!art)return false
      const b=art.getBoundingClientRect()
      return Math.abs(b.left-(r.left+el.clientLeft))<=1&&Math.abs(b.top-(r.top+el.clientTop))<=1&&
        Math.abs(b.width-el.clientWidth)<=1&&Math.abs(b.height-el.clientHeight)<=1&&
        (art.classList.contains('wr-sample')||getComputedStyle(art).objectFit==='cover')
    }))
    assert.ok(await fitCovers(),'Actual browse artwork fills each collection frame; full detail is separate')
    const sample=gallery.locator('[data-starter="official:clay"] .wr-sample > div')
    assert.ok(await sample.evaluate(el=>Math.abs(el.clientWidth-el.parentElement.clientWidth)<=1&&Math.abs(el.clientHeight-el.parentElement.clientHeight)<=1),'Article browse sample has no interior matte')
    const work=gallery.locator('[data-starter="official:showcase-built-for-work"] .sh-cover img')
    assert.ok(await work.evaluate(el=>el.style.objectPosition!==''),'Unselected static proof uses authored focal metadata, not a generic centre crop')
    const rain=gallery.locator('[data-starter="official:rain-film"] canvas')
    assert.ok(await rain.evaluate(el=>parseFloat(getComputedStyle(el).objectPosition.split(' ')[0])<=10),'Landscape movie crop preserves the left-anchored title')
    const bottom=await gallery.locator('.sh-tile').evaluateAll(cards=>Math.max(...cards.map(c=>c.getBoundingClientRect().bottom)))
    assert.ok(bottom<=960,'Both rows of real starter cards fit in the initial desktop view')
    await shot('projectStarters')
    await btn('Next results',gallery).click()
    assert.ok((await ids()).every(id=>!expected.some(([key])=>id==='official:'+key)),'Pagination contains no repeated curated entries')
    await btn('Previous results',gallery).click()
    await tile.waitFor()
    assert.deepEqual(await ids(),expected.map(([id])=>'official:'+id))
    await shelfFilters.click()
    await dialog.getByLabel('Language',{exact:true}).waitFor()
    assert.equal(await dialog.getByLabel('Format',{exact:true}).count(),0,'Shared format already lives in the main collection filter')
    await btn('Cancel',dialog).click()
    await shelfSaved.click()
    await btn('Explore templates',gallery).waitFor()
    await btn('Explore templates',gallery).click()
    await tile.waitFor()
    await tile.click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    await shot('library-starterpreview')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    const carousel=gallery.locator('[data-starter="official:seeds"] .sh-open')
    await carousel.click()
    const board=dialog.getByRole('region',{name:'Starter storyboard'})
    const main=dialog.locator('.starter-proof > canvas[data-rendered]')
    await main.waitFor()
    const firstRender=await main.getAttribute('data-rendered')
    const thumbs=board.locator('.starter-storyboard-strip button')
    assert.equal(await thumbs.count(),3)
    await page.waitForFunction(()=>[...document.querySelectorAll('.starter-storyboard-strip img')].length===3&&
      [...document.querySelectorAll('.starter-storyboard-strip img')].every(img=>img.naturalWidth>0&&img.naturalWidth===img.naturalHeight))
    await board.getByRole('button',{name:'Page 2 · Rinse',exact:true}).click()
    await page.waitForFunction(old=>document.querySelector('.starter-proof > canvas[data-rendered]')?.dataset.rendered!==old&&
      !!document.querySelector('.starter-proof > canvas[data-rendered]'),firstRender)
    assert.equal(await board.getByRole('button',{name:'Page 2 · Rinse',exact:true}).getAttribute('aria-pressed'),'true')
    await board.getByRole('button',{name:'Next preview',exact:true}).click()
    await board.getByRole('button',{name:'Page 3 · Dry',exact:true}).waitFor()
    assert.equal(await board.getByRole('button',{name:'Page 3 · Dry',exact:true}).getAttribute('aria-pressed'),'true')
    assert.ok(await board.getByRole('button',{name:'Next preview',exact:true}).isDisabled())
    await page.setViewportSize({width:320,height:680})
    assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok((await board.getByRole('button',{name:'Previous preview',exact:true}).boundingBox()).height>=44)
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await page.setViewportSize({width:1480,height:960})
    const query=library.getByRole('searchbox',{name:'Search starters and templates'})
    const source=library.getByLabel('Starter collection',{exact:true})
    const kind=library.getByLabel('Starter format',{exact:true})
    assert.equal(await library.getByRole('searchbox').count(),1)
    await query.fill('Coastal Forms')
    await tile.waitFor()
    assert.equal(await gallery.locator('.sh-tile').count(),1)
    assert.equal(await library.locator('.ws-open').count(),0)
    await kind.selectOption('book')
    await tile.waitFor({state:'detached'})
    await source.selectOption('mine')
    await kind.selectOption('all')
    await query.fill(project.name)
    await library.locator('.ws-open').filter({hasText:project.name}).waitFor()
    assert.equal(await gallery.count(),0)
    await source.selectOption('installed')
    await library.getByText('No matching installed starters.').waitFor()
    const original=await (await page.request.get(root+'/api/projects/'+project.id)).json()
    const input=projectInput(original)
    const {projectType}=JSON.parse(Buffer.from(unzipSync(input.buffer)['manifest.json']))
    const path='projects/starter.verso'
    const pack={name:'Fieldwork.versopack',mimeType:'application/vnd.verso.pack+zip',buffer:envelope({
      format:'verso.pack',packId:'local.fieldwork',name:'Fieldwork',
      packKind:'starter-projects',releaseStatus:'local',visibility:'local',catalogs:[],
      projects:[{path,starterId:'local.fieldwork',projectType,locales:['en','fr']}],
    },{[path]:input.buffer})}
    await btn('Import starter',library).click()
    const picking=page.waitForEvent('filechooser')
    await btn('Choose file',dialog).click()
    await (await picking).setFiles(pack)
    await btn('Install starters',dialog).click()
    await dialog.waitFor({state:'hidden'})
    await page.goto(root+'/#projects')
    await btn('Starters',library).click()
    await source.selectOption('installed')
    const installed=library.locator('.ml-portable summary').filter({hasText:project.name}).first()
    await query.fill('nonexistent title')
    await library.getByText('No matching installed starters.').waitFor()
    await query.fill(project.name)
    await kind.selectOption(projectType)
    await installed.click()
    await library.getByText(/Archive verified/).waitFor()
    assert.deepEqual(await (await page.request.get(root+'/api/projects/'+project.id)).json(),original)
    await btn('Reset',library.locator('.starter-bar')).click()
    assert.equal(await query.inputValue(),'')
    await tile.waitFor()
    for(const width of [320,390]){
      await page.setViewportSize({width,height:680})
      assert.ok(await library.locator('.starter-bar').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      assert.ok(await shelfBar.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      assert.ok(await shelfFilters.evaluate(el=>el.getBoundingClientRect().height>=44))
      assert.ok(await shelfSaved.evaluate(el=>el.getBoundingClientRect().height>=44))
      assert.ok(await gallery.locator('.sh-grid').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      assert.ok(await tile.locator('.sh-cover img').evaluate(img=>getComputedStyle(img).objectFit==='cover'))
    }

    await page.setViewportSize({width:1480,height:960})
    await page.goto(root + '/#home')
    await page.locator('.home-primary').click()
    await btn('Browse templates').click()
    await tile.waitFor()
    await page.locator('.toast').waitFor({state:'hidden'})
    await page.mouse.move(1,1)
    // General Templates uses real official starter files, not reusable page layouts.
    await gallery.getByRole('heading',{name:'Official projects',exact:true}).waitFor()
    const about=gallery.getByRole('button',{name:'About this gallery',exact:true})
    await about.click()
    assert.match(await gallery.locator('.gallery-help-body').innerText(),/Complete editable starters.*Page templates are reusable layouts/)
    await about.click()
    const side=gallery.locator('.sh-details')
    await tile.click()
    await side.locator('.starter-proof canvas[data-rendered]').waitFor()
    assert.equal(await dialog.count(),0,'Desktop card selection must not open a dialog')
    const firstName=await side.locator('h2').innerText()
    const second=gallery.locator('.sh-tile .sh-open').nth(1)
    const secondName=await second.getAttribute('aria-label')
    await second.click()
    await side.getByRole('heading',{name:secondName,exact:true}).waitFor()
    await side.locator('.starter-proof canvas[data-rendered]').waitFor()
    assert.notEqual(firstName,secondName)
    assert.equal(await second.getAttribute('aria-pressed'),'true')
    const [sideBox,gridBox]=await Promise.all([side.boundingBox(),gallery.locator('.sh-featured').boundingBox()])
    assert.ok(sideBox&&gridBox&&sideBox.x>=gridBox.x+gridBox.width-1,'Real selected proof is alongside the starter cards')
    await btn('Use starter',side).waitFor()
    await shot('official-selected-preview')
    await tile.click()
    await btn('Expand preview',side).click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    const filters = btn('Filters', gallery)
    await filters.click()
    const format = dialog.getByLabel('Format', { exact: true })
    await dialog.getByLabel('Orientation',{exact:true}).selectOption('portrait')
    const anchor=await filters.boundingBox()
    const popover=await dialog.boundingBox()
    assert.ok(Math.abs(anchor.x+anchor.width-popover.x-popover.width)<2)
    await dialog.getByLabel('Industry',{exact:true}).selectOption('culture')
    await dialog.getByLabel('Style',{exact:true}).selectOption('editorial')
    await dialog.getByLabel('Language',{exact:true}).selectOption('fr')
    await btn('Show starters',dialog).click()
    await tile.waitFor()
    assert.ok(await gallery.locator('.sh-tile').count()>0)
    await filters.click()
    assert.equal(await dialog.getByLabel('Language',{exact:true}).inputValue(),'fr')
    await btn('Reset',dialog).click()
    await btn('Cancel',dialog).click()
    await filters.click()
    assert.equal(await dialog.getByLabel('Orientation',{exact:true}).inputValue(),'portrait')
    await btn('Reset',dialog).click()
    await btn('Show starters',dialog).click()
    await filters.click()
    await page.setViewportSize({width:320,height:680})
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.ok(await filters.evaluate(el=>el===document.activeElement))
    await page.setViewportSize({width:1480,height:960})
    await filters.click()
    await format.selectOption('carousels')
    await btn('Cancel', dialog).click()
    await tile.waitFor()
    await filters.click()
    await format.selectOption('carousels')
    await btn('Show starters', dialog).click()
    assert.equal(await tile.count(), 0)
    await filters.click()
    await btn('Reset', dialog).click()
    assert.equal(await format.inputValue(), '')
    await btn('Show starters', dialog).click()
    await tile.waitFor()
    await gallery.getByRole('searchbox').fill('Coastal Forms')
    assert.equal(await gallery.locator('.sh-tile').count(), 1)
    await gallery.getByRole('searchbox').clear()
    await page.goto(root + '/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format="posters"]').click()
    await tile.waitFor()
    await page.mouse.move(1,1)
    await page.locator('.toast').waitFor({state:'hidden'})
    // Review 03 04.33/34 depicts the Poster mode, not the all-format
    // Templates route. Capture the exact native Poster starter/filter state.
    const posterMode=page.locator('.new-modes [data-mode="posters"]')
    assert.equal(await posterMode.getAttribute('aria-current'),'page')
    await gallery.getByRole('heading',{name:'Official projects',exact:true}).waitFor()
    await shot('create')
    await shot('templates')
    const posterFilters=btn('Filters',gallery)
    await posterFilters.click()
    assert.equal(await dialog.getByLabel('Format',{exact:true}).count(),0)
    const posterOrientation=dialog.getByLabel('Orientation',{exact:true})
    assert.equal(await posterOrientation.inputValue(),'portrait')
    assert.ok(await posterOrientation.isDisabled(),'The actual Poster catalogue has one authored orientation')
    await dialog.getByLabel('Industry',{exact:true}).waitFor()
    await dialog.getByLabel('Language',{exact:true}).waitFor()
    const posterAnchor=await posterFilters.boundingBox(),posterPopover=await dialog.boundingBox()
    assert.ok(Math.abs(posterAnchor.x+posterAnchor.width-posterPopover.x-posterPopover.width)<2)
    await shot('templatefilter')
    await btn('Cancel',dialog).click()
    await dialog.waitFor({state:'hidden'})
    await tile.click()
    await side.locator('.starter-proof canvas[data-rendered]').waitFor()
    await btn('Expand preview',side).click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    await page.mouse.move(1,1)
    await shot('starterpreview')
    const bounds=await dialog.boundingBox()
    assert.ok(bounds.height<=650 && bounds.width<=800,'Starter preview fits its content without an empty lower row')
    const facts=dialog.locator('.starter-details')
    assert.match(await facts.innerText(),/1080 × 1350 px · 4:5/)
    assert.match(await facts.innerText(),/1 page · [1-9][0-9]* editable layers/)
    const use=btn('Use starter',dialog)
    assert.ok((await use.boundingBox()).width>=(await facts.boundingBox()).width-2)
    await dialog.getByText('Editable structure',{exact:true}).click()
    assert.ok(await dialog.locator('.starter-proof li').count()>0)
    await page.setViewportSize({width:375,height:700})
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await use.scrollIntoViewIfNeeded()
    assert.ok(await use.isVisible())
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await tile.click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    assert.equal(await side.count(),0,'Phone renders only the real modal proof, not an inaccessible side duplicate')
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await page.setViewportSize({width:1480,height:960})
    if(projectType==='poster') {
      const installed=page.getByRole('searchbox',{name:'Search installed starters'})
      await installed.waitFor()
      const end=await gallery.evaluate(el=>el.getBoundingClientRect().bottom)
      assert.ok((await installed.boundingBox()).y>=end-1)
    }else assert.equal(await page.getByRole('searchbox',{name:'Search installed starters'}).count(),0)
    const featured=gallery.locator('.sh-featured .sh-tile')
    const more=gallery.locator('.sh-more .sh-tile')
    assert.equal(await featured.count(),5)
    assert.equal(await more.count(),4)
    // Each related poster is still a portrait project, not a landscape
    // banner sliced from the artwork. Measure the drawn image element itself
    // and its neutral stage at desktop, laptop and phone widths.
    async function verifyRelatedPosters(){
      const images=more.locator('.sh-cover img')
      for(const img of await images.all()){
        await img.scrollIntoViewIfNeeded()
        await img.evaluate(async el=>{await el.decode()})
      }
      const metrics=await images.evaluateAll(imgs=>imgs.map(img=>{
        const art=img.getBoundingClientRect(),stage=img.parentElement.getBoundingClientRect()
        return {native:img.naturalWidth/img.naturalHeight,art:art.width/art.height,
          left:art.left-stage.left,right:stage.right-art.right,top:art.top-stage.top,bottom:stage.bottom-art.bottom,
          height:art.height,stageHeight:stage.height,fit:getComputedStyle(img).objectFit}
      }))
      assert.equal(metrics.length,4)
      for(const m of metrics){
        assert.ok(m.native<1,'The related asset is actually a portrait, not a landscape banner')
        assert.ok(m.fit==='cover','Browse cards crop without stretching the native portrait')
        assert.ok(Math.abs(m.left)<=2&&Math.abs(m.right)<=2&&Math.abs(m.top)<=2&&Math.abs(m.bottom)<=2,'The thumbnail fills its reserved frame')
        assert.ok(m.height>=m.stageHeight*.97,'No empty neutral stage remains')
        assert.ok(m.native!==m.art,'The wider browsing frame never relabels the original portrait as landscape')
      }
      assert.ok(await more.evaluateAll(tiles=>tiles.every(el=>el.scrollWidth<=el.clientWidth+1)),'Related grid has no horizontal overflow')
      assert.ok(await more.locator('.sh-open small').evaluateAll(items=>items.every(el=>getComputedStyle(el).display!=='none'&&el.textContent.trim())))
      return metrics.map(m=>m.stageHeight)
    }
    const desktopStages=await verifyRelatedPosters()
    for(const width of [1280,390,320]){
      await page.setViewportSize({width,height:width>1000?768:844})
      await verifyRelatedPosters()
    }
    await page.setViewportSize({width:1480,height:960})
    const restoredStages=await verifyRelatedPosters()
    assert.deepEqual(restoredStages,desktopStages,'Returning to desktop restores the exact reserved stage dimensions')
    assert.equal(await featured.evaluateAll(cards=>new Set(cards.map(c=>c.offsetTop)).size),1)
    await more.last().locator('.sh-open').click()
    await btn('Expand preview',side).click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await btn('Next results',gallery).click()
    assert.equal(await tile.count(),0)
    await btn('Previous results',gallery).click()
    await tile.waitFor()
    await filters.click()
    await dialog.getByLabel('Language',{exact:true}).selectOption('fr')
    await btn('Cancel',dialog).click()
    await tile.waitFor()
    await gallery.getByRole('searchbox').fill('Coastal Forms')
    assert.equal(await gallery.locator('.sh-tile').count(),1)
    assert.equal(await more.count(),0)
    await gallery.getByRole('searchbox').clear()
    await btn('Content wizard').click()
    await page.locator('.cw-shell').waitFor()
    await btn('Close wizard').click()
    await btn('Blank poster').click()
    await page.locator('.pe-board canvas[width="1080"][height="1350"]').first().waitFor()
    await page.goto(root+'/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format="posters"]').click()
    await tile.click()
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().includes('/api/projects/') && r.request().postData()?.includes('Coastal Forms'),
    )
    await btn('Use starter', side).click()
    const response = await saved
    assert.ok(response.ok())
    const { id } = await response.json()
    const copy = await (await page.request.get(root + '/api/projects/' + id)).json()
    assert.ok(copy.pages[0].layers?.length)
    await page.locator('.pe-board canvas').first().waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
