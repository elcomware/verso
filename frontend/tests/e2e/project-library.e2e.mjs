import { openProjectFileMenu,openProjectFileAction } from '../helpers/project-file-menu.mjs'
import { reviewPhone, reviewShot } from '../helpers/review-shot.mjs'
// Native summaries and documents share one project library. Use a fresh local
// profile containing two independently saved examples of each category.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { writingDraft } from '../../src/features/articles/writingStarters.ts'
import { loadComposition } from '../helpers/composition.mjs'
import { seedDesign } from '../helpers/bundled-design.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/project-library'
await mkdir(out, { recursive:true })
const browser = await chromium.launch({ executablePath:process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport:{width:1600,height:1000} })
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const root = page.locator('.ws-project')
const category = root.locator('select[data-filter=category]')
const sort = root.getByLabel('Sort projects', { exact:true })
const format = root.getByLabel('Filter by format', { exact:true })
const search = root.getByLabel('Search folders and projects', { exact:true })
const button = name => root.getByRole('button', {name, exact:true})
const names = () => root.locator('.ws-open strong').allTextContents()
const capture = async name => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path:out + '/' + name + '.png', animations:'disabled', caret:'hide' })
}
const kinds = ['poster','carousel','infographic','diagram','video','article','book']
try {
  await loadComposition(page, url)
  const visual = await page.evaluate(() => [
    ['diagram','Field report','editorial',0,'Garden committee'],
    ['infographic','Campus life','bold',0,'Admissions guide'],
    ['video','Hotel essentials','vintage',2,'A slower weekend'],
    ['carousel','Field report','vintage',2,'After planting'],
    ['poster','Product pulse','modern',1,'Behind the spike'],
    ['video','Design practice','editorial',3,'The covered walkway'],
    ['infographic','Product pulse','modern',2,'Weekly reports'],
    ['carousel','Campus life','bold',1,'Campus visits'],
    ['diagram','Business briefing','bold',1,'Workshop review'],
    ['poster','Field report','editorial',2,'The community garden'],
  ].map(([kind,name,style,slot,title]) => {
    const input={kind:kind==='video'?'poster':kind,item:art.packs.find(p=>p.name===name),locale:'en',style}
    const {project}=art.propose(input,0,slot)
    const doc=kind==='video'?art.campaignVideo(project):project
    return {...doc,name:title}
  }))
  const draft = (kind, i) => writingDraft(kind, 'UTC', 'en', i)
  const items = [draft('article',2),draft('book',3),...visual.slice(0,8),draft('book',1),draft('article',1),...visual.slice(8)]
  items[0].blocks[0].text='The community garden workbench at our school.'
  const sourcePhoto='data:image/jpeg;base64,'+(await readFile('../assets/builtin/images/studio/arch.jpg')).toString('base64')
  items[0].blocks.push({id:'search-feature-photo',kind:'image',text:'',src:sourcePhoto,alt:'A school courtyard',featured:true,placement:'wide'})
  items[1].blocks[0].text='A quiet walk to the café after work.'
  const author='Sam Rivera'
  for(const item of items)if(item.kind==='book')item.layout.author=author
  const expected = []
  for (const item of items) {
    const endpoint = item.kind ? 'articles' : 'projects'
    const response = await page.request.put(url + '/api/' + endpoint + '/' + item.id, {data:item})
    assert.ok(response.ok(), (item.title || item.name) + ' ' + (await response.text()).slice(0,160))
    expected.push({kind:item.kind || item.contentType, name:item.title || item.name})
  }
  await page.goto(url + '/#projects')
  await page.reload()
  await button('My content').click()
  await root.getByText('1–8 of 14 projects', { exact:true }).waitFor()
  // Author is recorded for the two books, not inferred from account identity.
  await search.fill('SAM RIVERA')
  assert.deepEqual((await names()).sort(),expected.filter(v=>v.kind==='book').map(v=>v.name).sort())
  await category.selectOption('poster')
  assert.deepEqual(await names(),[],'metadata search respects the selected content scope')
  await category.selectOption('all')
  await search.fill('sam livres')
  assert.equal((await names()).length,2,'accent/case-insensitive bilingual type+author search')
  await search.fill('')
  assert.deepEqual(await category.locator('option').evaluateAll(options=>options.map(o=>o.value)), ['all',...kinds,'mockup'])
  const recent = expected.slice().reverse()
  assert.deepEqual(await names(), recent.slice(0,8).map(v=>v.name))
  await root.locator('.ws-thumbnail canvas[data-rendered]').nth(2).waitFor()
  const gridMetadata=await root.locator('.ws-designs.ws-grid > div').evaluateAll(cards=>cards.map(card=>({kind:card.dataset.kind,label:card.querySelector('.shelf-date')?.textContent})))
  assert.ok(gridMetadata.length>0&&gridMetadata.every(({kind,label})=>label?.toLowerCase().startsWith(kind)),JSON.stringify(gridMetadata))
  await capture('projects')
  const trigger=button('Import / Open')
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  for(const action of ['Open .verso / install .versopack','Import project','Import document'])assert.equal(await button(action).count(),0)
  const fileMenu=await openProjectFileMenu(page)
  for(const action of ['Open .verso / install .versopack','Import project','Import document']){
    const option=fileMenu.getByRole('button',{name:action,exact:true})
    assert.ok(await option.isVisible())
    assert.ok(await option.getAttribute('aria-describedby'))
  }
  await page.keyboard.press('Escape')
  await fileMenu.waitFor({state:'hidden'})
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  assert.ok(await trigger.evaluate(e=>e===document.activeElement),'File menu restores focus to its launcher')
  // Open the original file review and dismiss without changing project data.
  await openProjectFileAction(page,'Open .verso / install .versopack')
  const originalPicker=page.getByRole('dialog',{name:'Open a file',exact:true})
  await originalPicker.waitFor()
  await page.keyboard.press('Escape')
  await originalPicker.waitFor({state:'hidden'})
  await openProjectFileAction(page,'Import document')
  const choose=page.getByRole('dialog',{name:'Import document'})
  await choose.getByRole('button',{name:'Import book'}).click()
  const board=page.locator('dialog.studio-articles')
  await board.getByLabel('Book file').waitFor({state:'attached'})
  await board.getByRole('button',{name:'Close books'}).click()
  await board.waitFor({state:'hidden'})
  const seen = await names()
  for (let i=0; i<1; i++) {
    await button('Next page').click()
    seen.push(...await names())
  }
  assert.deepEqual(seen, recent.map(v=>v.name))
  assert.equal(await button('Next page').isDisabled(), true)
  for (const kind of kinds) {
    await category.selectOption(kind)
    const pair = expected.filter(v=>v.kind===kind).map(v=>v.name)
    assert.equal(pair.length,2)
    const isText = kind==='article'||kind==='book'
    assert.equal(await format.count(), isText?0:1)
    assert.equal(await root.locator('.ws-designs [data-kind="'+kind+'"]').count(),2)
    for (const [key,want] of [
      ['Oldest first',pair], ['Last edited',pair.slice().reverse()],
      ['Name A–Z',pair.slice().sort((a,b)=>a.localeCompare(b,'en'))],
      ['Name Z–A',pair.slice().sort((a,b)=>b.localeCompare(a,'en'))],
    ]) {
      await sort.selectOption(key)
      assert.deepEqual(await names(),want,kind+' '+key)
    }
    await search.fill(pair[0].toLowerCase())
    assert.deepEqual(await names(),[pair[0]])
    await search.fill('')
    if (kind==='book') {
      await search.blur()
      await capture('books')
    }
  }
  await category.selectOption('poster')
  await format.selectOption('square')
  await button('Clear filters').waitFor()
  await category.selectOption('article')
  assert.equal((await names()).length, 2)
  await category.selectOption('all')
  assert.equal(await format.inputValue(), 'All formats')
  for (const [width,height] of [[2560,1440],[1366,768],[1024,768],[768,1024],[390,844],[320,640]]) {
    await page.setViewportSize({width,height})
    if(width<=680) await button('Search and filter projects').click()
    for (const kind of ['all','book']) {
      await category.selectOption(kind)
      const overflow = await root.evaluate(el => {
        const controls = [...el.querySelectorAll('input,select')].filter(node=>node.getClientRects().length)
        return el.scrollWidth > el.clientWidth+1 || controls.some(node=>{
          const box=node.getBoundingClientRect()
          // GTK WebKit reserves its own space for native select labels.
          if (node.matches('.ws-controls select')) {
            const style = getComputedStyle(node)
            const room = node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
            if (room < 2 * parseFloat(style.fontSize)) return true
          }
          return box.x < -1 || box.right > innerWidth+1
        })
      })
      assert.equal(overflow,false,kind + ' control overflow at ' + width)
    }
    if(width<=680) await button('Show projects').click()
  }
  await button('list view').click()
  await page.setViewportSize({width:390,height:844})
  await capture('mobile')
  assert.equal(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1), true)
  // The same document must be discoverable outside the Projects grid,
  // without hitting the visual-project endpoint or fetching the list again.
  await page.setViewportSize({width:1600,height:1000})
  const book = items.find(v=>v.kind==='book')
  const article = items.find(v=>v.kind==='article')
  const side = page.locator('#studio-navigation')
  let reads=0
  page.on('request', req=>{if(req.url()===url+'/api/articles')reads++})
  await button('Options for '+book.title).click()
  await button('Add to favourites').click()
  await side.getByRole('button',{name:book.title,exact:true}).waitFor()
  await page.keyboard.press('Control+k')
  await page.locator('.ft input').fill(article.title)
  await page.getByRole('button',{name:'Favourite '+article.title,exact:true}).click()
  await page.keyboard.press('Escape')
  await button('Favourites').click()
  assert.deepEqual((await names()).sort(),[book.title,article.title].sort())
  assert.equal(reads,0)
  const loaded=page.waitForResponse(res=>res.url()===url+'/api/articles/'+book.id)
  await side.getByRole('button',{name:book.title,exact:true}).click()
  assert.ok((await loaded).ok())
  await board.locator('.ar-scroll[aria-busy=false]').waitFor()
  await page.keyboard.press('Escape')
  await board.waitFor({state:'detached'})
  // Keep one persisted library while exercising both appearances. A new page
  // for each theme keeps folder metadata independent of the current editor.
  for(const theme of ['light','dark']){
    const shelf=await browser.newPage({hasTouch:true,viewport:{width:1480,height:960},deviceScaleFactor:2,locale:'en-GB',colorScheme:theme,serviceWorkers:'block'})
    shelf.setDefaultTimeout(10000)
    shelf.on('pageerror',e=>errors.push(e.message))
    await shelf.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
    await shelf.goto(url+'/#projects')
    const library=shelf.locator('.ws-project')
    const dialog=shelf.getByRole('dialog')
    const btn=(name,scope=library)=>scope.getByRole('button',{name,exact:true})
    const field=dialog.getByLabel('Folder name')
    const query=library.getByRole('searchbox')
    const displayed=()=>library.locator('.ws-open strong').allTextContents()
    const shot=async id=>{
      await shelf.evaluate(()=>document.fonts.ready)
      await reviewShot(shelf, {path:out+'/'+id+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,id)
    }
    await library.getByText('1–8 of 14 projects',{exact:true}).waitFor()
    const first=recent[0].name,second=recent[1].name
    await btn('New folder').click()
    await field.fill('Editorial')
    await shot('projectNewFolder')
    await btn('Create folder',dialog).click()
    await btn('New folder').click()
    await field.fill(' editorial ')
    assert.ok(await btn('Create folder',dialog).isDisabled())
    await field.fill('Events')
    await btn('Create folder',dialog).click()
    await library.locator('.ws-thumbnail canvas[data-rendered]').nth(5).waitFor()
    await shot('projects-empty-folders')
    await btn('Options for '+first).click()
    await btn('Move to folder',dialog).waitFor()
    await shot('project-library-menu')
    const exported=shelf.waitForEvent('download')
    await btn('Export .verso',dialog).click()
    assert.ok((await exported).suggestedFilename().endsWith('.verso'))
    await dialog.waitFor({state:'detached'})
    await btn('Starters').click()
    await library.locator('.starter-gallery.official [data-starter="official:showcase-coastal-forms"] .sh-open').waitFor()
    await btn('All projects').click()
    await library.getByText('1–8 of 14 projects',{exact:true}).waitFor()
    await btn('list view').click()
    assert.equal(await library.getByRole('checkbox',{checked:true}).count(),0)
    await library.locator('.shelf-labels').getByText('Author',{exact:true}).waitFor()
    await library.locator('[data-kind="book"] .shelf-author').getByText(author,{exact:true}).waitFor()
    assert.equal(await library.locator('[data-kind="poster"] .shelf-author').first().innerText(),'—')
    await shot('projectList')
    await btn('grid view').click()
    await library.locator('.ws-open').first().click({modifiers:['Control']})
    await library.locator('.ws-open').nth(1).click({modifiers:['Control','Shift']})
    await btn('list view').click()
    assert.equal(await library.getByRole('checkbox',{checked:true}).count(),2)
    await library.locator('.shelf-labels').getByText('Author',{exact:true}).waitFor()
    await library.locator('[data-kind="book"] .shelf-author').getByText(author,{exact:true}).waitFor()
    assert.equal(await library.locator('[data-kind="poster"] .shelf-author').first().innerText(),'—')
    await shot('projectList-selected')
    await btn('grid view').click()
    await btn('Move').click()
    await dialog.getByRole('radio',{name:'Editorial',exact:true}).check()
    await dialog.locator('.move-summary img[data-rendered]').nth(1).waitFor()
    await shot('projectMove')
    await btn('Cancel',dialog).click()
    await btn('Move').click()
    await dialog.getByRole('radio',{name:'Editorial',exact:true}).check()
    await btn('Move to Editorial',dialog).click()
    await library.locator('.ws-folders button').filter({hasText:'Editorial'}).click()
    assert.deepEqual(await displayed(),[first,second])
    await shot('projectFolder-flat')
    await btn('Back to folders').click()
    await btn('Manage Editorial').click()
    await dialog.getByRole('heading',{name:'Edit folder',exact:true}).waitFor()
    await field.fill('Launches')
    await shot('folderrename')
    await btn('Save changes',dialog).click()
    await shelf.reload()
    await library.locator('.ws-folders button').filter({hasText:'Launches'}).click()
    assert.deepEqual(await displayed(),[first,second])
    await btn('Back to folders').click()
    await query.fill('launches')
    assert.deepEqual((await displayed()).sort(),[first,second].sort(),'folder metadata finds two real saved projects')
    await query.fill('')
    await btn('Manage Launches').click()
    await btn('Remove folder',dialog).click()
    await dialog.getByText('Direct projects: 2 · Destination: My projects',{exact:true}).waitFor()
    await dialog.getByText('Direct subfolders: 0 · Destination: My projects',{exact:true}).waitFor()
    await shot('folderdrop')
    await btn('Cancel',dialog).click()
    await shelf.keyboard.press('Escape')
    await btn('Manage Launches').click()
    await btn('Remove folder',dialog).click()
    await btn('Confirm removal',dialog).click()
    await query.fill(first)
    assert.deepEqual(await displayed(),[first])
    await btn('Search project text').click()
    const highlighted=library.locator('.library-match').filter({hasText:'workbench'})
    await highlighted.locator('mark').waitFor()
    assert.equal(await highlighted.locator('mark').innerText(), first, 'Highlight the actual title query within the saved block')
    await highlighted.getByText('Block 1',{exact:true}).waitFor()
    const preview=highlighted.locator('.recent-cover img[data-rendered]')
    await preview.waitFor({timeout:3000})
    assert.equal(await preview.getAttribute('src'),sourcePhoto,'Text match reuses featured photo from the already-read saved article')
    const resultPager=library.locator('.ws-pages')
    await resultPager.getByText('1 project',{exact:true}).waitFor()
    assert.equal(await resultPager.getByRole('button',{name:'Previous page',exact:true}).count(),0)
    assert.equal(await resultPager.getByRole('button',{name:'Next page',exact:true}).count(),0)
    assert.equal(await resultPager.locator('button[aria-current="page"]').count(),0)
    await shot('projectResults')
    await query.fill('CAFE AFTER')
    await btn('Search project text').click()
    const match=library.locator('.library-match').filter({hasText:'café after'})
    await match.waitFor()
    await match.locator('mark').waitFor()
    assert.equal(await match.locator('mark').innerText(),'café after','Preserve accented authored text when highlighting normalized query')
    await match.getByText('Block 1',{exact:true}).waitFor()
    await library.getByText("No matching project details.",{exact:true}).waitFor()
    await match.click()
    await shelf.locator('dialog.studio-articles .ar-scroll[aria-busy=false]').waitFor()
    await shelf.keyboard.press('Escape')
    await shelf.locator('dialog.studio-articles').waitFor({state:'detached'})
    await query.fill(first)
    await btn('Options for '+first).click()
    await btn('Add to favourites',dialog).click()
    await btn('Favourites').click()
    assert.deepEqual(await displayed(),[first])
    await shot('projectSaved-single')
    await btn('Options for '+first).click()
    await btn('Remove from favourites',dialog).click()
    assert.deepEqual(await displayed(),[])
    await btn('All projects').click()
    // Finish the existing visible thumbnail reads before measuring a new,
    // empty metadata query. This isolates opt-in text scan from cover loads.
    await shelf.waitForFunction(()=>[...document.querySelectorAll('.ws-grid > div')].every(el=>
      el.querySelector('.ws-document')||el.querySelector('canvas[data-rendered],img[data-rendered=true]')))
    const noResultReads=[]
    const onRead=req=>{if(req.method()==='GET'&&/\/api\/(?:projects|articles)\/[^/?]+(?:\?.*)?$/.test(req.url()))noResultReads.push(req.url())}
    shelf.on('request',onRead)
    await query.fill('No such project 450')
    await btn('Clear filters').waitFor()
    const recovery=library.locator('.ws-empty .library-text-search[data-recovery]')
    await recovery.getByRole('button',{name:'Search project text',exact:true}).waitFor()
    assert.equal(await library.getByRole('button',{name:'Search project text',exact:true}).count(),1)
    assert.equal(await recovery.getByRole('button',{name:'Clear filters',exact:true}).count(),1)
    assert.equal(await recovery.getByRole('status').count(),0)
    await shot('projectNoResults')
    shelf.off('request',onRead)
    assert.deepEqual(noResultReads,[],'No extra project/article payloads requested before explicit text scan')
    await btn('Clear filters').click()
    assert.deepEqual(await displayed(),recent.slice(0,8).map(v=>v.name))
    // A selection can span pages and includes both visual and writing projects.
    await library.locator('.ws-open').first().click({modifiers:['Control']})
    await btn('Next page').click()
    await library.locator('.ws-open').last().click({modifiers:['Shift']})
    await library.getByText('14 selected',{exact:true}).waitFor()
    await btn('Move').click()
    await btn('New folder',dialog).click()
    await field.fill('Archive')
    await btn('Create folder',dialog).click()
    await btn('Move to Archive',dialog).click()
    await shelf.reload()
    await library.locator('.ws-folders button').filter({hasText:'Archive'}).click()
    await library.getByText('1–8 of 14 projects',{exact:true}).waitFor()
    await btn('Next page').click()
    await library.getByText('9–14 of 14 projects',{exact:true}).waitFor()
    const writing=library.locator('[data-kind="article"] .ws-open').first()
    await writing.click()
    await shelf.locator('dialog.studio-articles .ar-scroll[aria-busy=false]').waitFor()
    await shelf.keyboard.press('Escape')
    await shelf.locator('dialog.studio-articles').waitFor({state:'detached'})
    await btn('Back to folders').click()
    await library.locator('.ws-folders button').filter({hasText:'Archive'}).waitFor()
    await shelf.setViewportSize({width:390,height:844})
    await btn('All projects').click()
    await library.locator('.ws-thumbnail canvas[data-rendered]').nth(5).waitFor()
    for(const width of [320,360,390]){
      await shelf.setViewportSize({width,height:844})
      await shelf.evaluate(()=>document.fonts.ready)
      const measures=await library.locator('.ws-grid').evaluate(grid=>{
        const artwork=[...grid.querySelectorAll('.ws-thumbnail canvas[data-rendered]')].map(el=>{
          const r=el.getBoundingClientRect()
          return {source:el.width/el.height,frame:r.width/r.height,fit:getComputedStyle(el).objectFit}
        })
        const labels=[...grid.querySelectorAll('.ws-open strong')].map(el=>{
          const range=document.createRange();range.selectNodeContents(el)
          const box=el.getBoundingClientRect()
          return {text:el.textContent,fits:el.scrollWidth<=el.clientWidth+1&&
            [...range.getClientRects()].every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.bottom<=box.bottom+1)}
        })
        return {artwork,labels,fit:grid.scrollWidth<=grid.clientWidth+1}
      })
      assert.ok(measures.artwork.some(a=>a.source<a.frame),'Actual portrait source in a wider phone cover frame')
      assert.ok(measures.artwork.every(a=>a.fit==='cover'),'Actual thumbnails fill their browse frames without distorting artwork')
      assert.ok(measures.labels.every(a=>a.fits),'Visible project titles wrap rather than truncate at '+width)
      assert.ok(measures.fit)
    }
    await reviewPhone(shelf) // restore the exact 3x reference surface after viewport probes
    await shelf.locator('.ss-body').evaluate(e=>e.scrollTop=0)
    await shot('projects-mobile')
    await btn('Folders').click()
    await library.locator('.ws-folders button').filter({hasText:'Archive'}).click()
    await btn('Next page').click()
    await library.getByText('9–14 of 14 projects',{exact:true}).waitFor()
    await btn('Back to folders').click()
    assert.equal(await btn('Folders').getAttribute('aria-pressed'),'true')
    await btn('All projects').click()
    await btn('list view').click()
    await library.getByLabel('Sort projects',{exact:true}).selectOption('Name A–Z')
    await btn('Search and filter projects').click()
    await dialog.locator('select[data-filter=category]').selectOption('poster')
    await dialog.getByRole('searchbox').fill('garden')
    await btn('Show projects',dialog).click()
    assert.deepEqual(await displayed(),[first])
    await library.locator('.ws-open').first().tap()
    await shelf.locator('.pe-board canvas').first().waitFor()
    await shelf.goBack()
    await library.locator('.ws-list .ws-open').waitFor()
    assert.deepEqual(await displayed(),[first])
    assert.equal(await library.getByLabel('Sort projects',{exact:true}).inputValue(),'Name A–Z')
    await btn('Search and filter projects').click()
    assert.equal(await dialog.locator('select[data-filter=category]').inputValue(),'poster')
    assert.equal(await dialog.getByRole('searchbox').inputValue(),'garden')
    await btn('Clear filters',dialog).click()
    await btn('Show projects',dialog).click()
    await btn('grid view').click()
    await shelf.setViewportSize({width:320,height:670})
    assert.ok(await library.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    assert.equal(await btn('Import / Open').count(),1)
    const imports=await openProjectFileMenu(shelf)
    assert.ok(await imports.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    assert.equal(await imports.locator('.project-file-menu > button').count(),3)
    await shelf.keyboard.press('Escape')
    await imports.waitFor({state:'hidden'})
    await btn('Project actions').tap()
    assert.equal(await dialog.getByRole('button',{name:'Import project',exact:true}).count(),0)
    await btn('Select projects',dialog).click()
    await library.locator('.shelf-select').first().check()
    await btn('Move').click()
    assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    await shot('move-mobile')
    await btn('Cancel',dialog).click()
    await shelf.close()
  }
  // Separate comparable populated shelf after the exact original 14-project
  // workflows in both themes. Use existing bundled editorial designs in their
  // actual landscape/wide/square formats; never stretch covers or invent art.
  const seeded=[]
  for(const [recipe,format] of [['clay','landscape'],['sound','square'],['villa','wide'],['coast','landscape']]){
    const doc=await seedDesign(page,url,recipe,format)
    const saved=await (await page.request.get(url+'/api/projects/'+doc.id)).json()
    assert.equal(saved.format,format)
    assert.ok(saved.pages[0].layers.length>1)
    if(recipe==='coast'){
      const renamed=await page.request.put(url+'/api/projects/'+saved.id,{data:{...saved,name:saved.name+' · landscape'}})
      assert.ok(renamed.ok())
      seeded.push(await (await page.request.get(url+'/api/projects/'+saved.id)).json())
    }else seeded.push(saved)
  }
  const groups=[
    ['Campaigns',[seeded[3].name,recent[0].name],'Green'],
    ['Brand studio',[seeded[1].name,recent[1].name],'Ochre'],
    ['Editorial',[seeded[0].name,recent[2].name],'Blue'],
    ['Client work',[seeded[2].name,recent[3].name],'Red'],
  ]
  for(const theme of ['light','dark']){
    const shelf=await browser.newPage({hasTouch:true,viewport:{width:1480,height:960},deviceScaleFactor:2,locale:'en-GB',colorScheme:theme,serviceWorkers:'block'})
    shelf.setDefaultTimeout(12500)
    shelf.on('pageerror',e=>errors.push(e.message))
    await shelf.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
    await shelf.goto(url+'/#projects')
    const library=shelf.locator('.ws-project')
    const dialog=shelf.getByRole('dialog')
    const btn=(name,scope=library)=>scope.getByRole('button',{name,exact:true})
    const cards=()=>library.locator('.ws-open strong').allTextContents()
    await library.getByText('1–8 of 18 projects',{exact:true}).waitFor()
    // Folder order is newest-first. Create all four in the approved order.
    for(const [folder,,colour] of groups.slice().reverse()){
      await btn('New folder').click()
      await dialog.getByLabel('Folder name').fill(folder)
      await btn(colour,dialog).click()
      assert.equal(await btn(colour,dialog).getAttribute('aria-pressed'),'true')
      await btn('Create folder',dialog).click()
    }
    for(const [folder,members] of groups){
      for(const name of members)await library.getByRole('checkbox',{name:'Select '+name,exact:true}).check()
      assert.equal(await library.getByRole('checkbox',{checked:true}).count(),2)
      await btn('Move').click()
      await dialog.getByRole('radio',{name:folder,exact:true}).check()
      await btn('Move to '+folder,dialog).click()
      const tile=library.locator('.ws-folders button.sx').filter({hasText:folder})
      await tile.getByText('2 projects',{exact:true}).waitFor()
      await tile.click()
      assert.deepEqual((await cards()).sort(),members.slice().sort())
      await btn('Back to folders').click()
    }
    await shelf.reload()
    await library.getByText('1–8 of 18 projects',{exact:true}).waitFor()
    assert.deepEqual(await library.locator('.ws-folders strong').allTextContents(),groups.map(g=>g[0]))
    assert.deepEqual(await library.locator('.ws-folders small').allTextContents(),groups.map(()=> '2 projects'))
    assert.equal(new Set(await library.locator('.ws-folders i svg').evaluateAll(icons=>icons.map(icon=>getComputedStyle(icon).color))).size,4)
    assert.equal(await library.getByRole('checkbox',{checked:true}).count(),0)
    await library.locator('.ws-thumbnail canvas[data-rendered]').nth(5).waitFor()
    await shelf.mouse.move(1,1)
    await shelf.locator('.toast').waitFor({state:'hidden'})
    await shelf.evaluate(()=>document.fonts.ready)
    await reviewShot(shelf,{path:out+'/projects-'+theme+'.png',animations:'disabled'})
    console.log(theme,'projects (four real populated folders)')
    // Now prove real nested folders with five direct projects and two
    // independently populated subfolders, using the existing saved designs.
    const parent=library.locator('.ws-folders button.sx').filter({hasText:'Campaigns'})
    await parent.click()
    for(const [name,colour] of [['Social posts','Red'],['Spring launch','Green']]){
      await btn('New folder').click()
      await dialog.getByLabel('Folder name').fill(name)
      assert.equal(await dialog.getByLabel('Location').locator('option:checked').innerText(),'Campaigns')
      await btn(colour,dialog).click()
      await btn('Create folder',dialog).click()
      await library.locator('.ws-folders button.sx').filter({hasText:name}).waitFor()
    }
    const direct=[...seeded.map(d=>d.name),recent[0].name]
    const spring=[recent[2].name,recent[3].name]
    const social=[recent[1].name]
    const assignments=[...direct.map(n=>[n,'Campaigns']),...spring.map(n=>[n,'Campaigns / Spring launch']),...social.map(n=>[n,'Campaigns / Social posts'])]
    await btn('All projects').click()
    const query=library.getByRole('searchbox')
    for(const [name,destination] of assignments){
      await query.fill(name)
      await btn('Options for '+name).click()
      await btn('Move to folder',dialog).click()
      const radio=dialog.getByRole('radio',{name:destination,exact:true})
      await radio.check()
      const move=btn('Move to '+destination,dialog)
      if(await move.isDisabled())await btn('Cancel',dialog).click()
      else await move.click()
    }
    await query.fill('')
    await shelf.reload()
    await parent.getByText('5 projects · 2 folders',{exact:true}).waitFor()
    await parent.click()
    assert.deepEqual((await cards()).sort(),direct.slice().sort())
    const child=name=>library.locator('.ws-folders button.sx').filter({hasText:name})
    await child('Spring launch').getByText('2 projects',{exact:true}).waitFor()
    await child('Social posts').getByText('1 project',{exact:true}).waitFor()
    await library.locator('.ws-thumbnail canvas[data-rendered]').nth(4).waitFor()
    assert.ok(await library.evaluate(el=>{
      const area=el.closest('.ss-body')?.getBoundingClientRect()
      const last=el.querySelector('.ws-designs > div:last-child')?.getBoundingClientRect()
      return !!area&&!!last&&last.bottom<=area.bottom+1
    }),'Five actual direct project cards fit at the reference desktop with the two subfolders')
    await shelf.mouse.move(1,1)
    await shelf.locator('.toast').waitFor({state:'hidden'})
    await reviewShot(shelf,{path:out+'/projectFolder-'+theme+'.png',animations:'disabled'})
    await child('Spring launch').click()
    assert.deepEqual((await cards()).sort(),spring.slice().sort())
    await btn('Back to folders').click()
    await child('Social posts').click()
    assert.deepEqual(await cards(),social)
    await btn('Back to folders').click()
    await btn('Manage current folder').click()
    const place=dialog.getByLabel('Location')
    assert.equal(await place.locator('option').filter({hasText:'Spring launch'}).count(),0)
    assert.equal(await place.locator('option').filter({hasText:'Social posts'}).count(),0)
    await btn('Cancel',dialog).click()
    await btn('Manage Spring launch').click()
    await dialog.getByLabel('Location').selectOption('')
    await btn('Save changes',dialog).click()
    assert.equal(await child('Spring launch').count(),0)
    await btn('Back to folders').click()
    await child('Spring launch').getByText('2 projects',{exact:true}).waitFor()
    await btn('Manage Spring launch').click()
    await dialog.getByLabel('Location').selectOption({label:'Campaigns'})
    await btn('Save changes',dialog).click()
    assert.equal(await child('Spring launch').count(),0)
    await parent.click()
    await child('Spring launch').getByText('2 projects',{exact:true}).waitFor()
    await reviewPhone(shelf)
    await child('Spring launch').tap()
    assert.deepEqual((await cards()).sort(),spring.slice().sort())
    await btn('Back to folders').tap()
    assert.deepEqual((await cards()).sort(),direct.slice().sort())
    await btn('Back to folders').tap()
    await parent.waitFor()
    await btn('Manage Campaigns').tap()
    await btn('Remove folder',dialog).click()
    await dialog.getByText('Direct projects: 5 · Destination: My projects',{exact:true}).waitFor()
    await dialog.getByText('Direct subfolders: 2 · Destination: My projects',{exact:true}).waitFor()
    await dialog.getByText('Subfolders and their projects are retained in the parent location.',{exact:true}).waitFor()
    await btn('Confirm removal',dialog).click()
    await shelf.reload()
    await btn('Folders').click()
    await child('Spring launch').getByText('2 projects',{exact:true}).waitFor()
    await child('Social posts').getByText('1 project',{exact:true}).waitFor()
    await child('Spring launch').tap()
    assert.deepEqual((await cards()).sort(),spring.slice().sort())
    await shelf.close()
  }
  // Comparable favourites: instantiate the actual editable official starter,
  // and reuse the genuine saved book authored above. No synthetic covers.
  await page.goto(url+'/#create')
  await page.getByRole('button',{name:'Official projects',exact:true}).click()
  await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
  const [coastalResponse]=await Promise.all([
    page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),
    page.getByRole('button',{name:'Use starter',exact:true}).click()
  ])
  assert.ok(coastalResponse.ok())
  const coastalId=(await coastalResponse.json()).id
  const coastal=await (await page.request.get(url+'/api/projects/'+coastalId)).json()
  assert.ok(coastal.pages[0].layers.length>1)
  const favourites=[{name:coastal.name,kind:'poster'}, {name:book.title,kind:'book'}]
  for(const theme of ['light','dark']){
    const shelf=await browser.newPage({hasTouch:true,viewport:{width:1480,height:960},deviceScaleFactor:2,locale:'en-GB',colorScheme:theme,serviceWorkers:'block'})
    shelf.setDefaultTimeout(12500)
    shelf.on('pageerror',e=>errors.push(e.message))
    await shelf.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
    await shelf.goto(url+'/#projects')
    const library=shelf.locator('.ws-project'),dialog=shelf.getByRole('dialog'),nav=shelf.locator('#studio-navigation')
    const btn=(name,scope=library)=>scope.getByRole('button',{name,exact:true})
    const query=library.getByRole('searchbox')
    const cards=()=>library.locator('.ws-open strong').allTextContents()
    await library.getByText('1–8 of 19 projects',{exact:true}).waitFor()
    for(const {name} of favourites){
      await query.fill(name)
      await btn('Options for '+name).click()
      await btn('Add to favourites',dialog).click()
      await nav.getByRole('button',{name,exact:true}).waitFor()
    }
    await query.fill('')
    await btn('Favourites').click()
    await library.getByText('2 projects',{exact:true}).waitFor()
    assert.deepEqual((await cards()).sort(),favourites.map(f=>f.name).sort())
    assert.equal(await btn('Next page').count(),0)
    await library.getByText('Favourites also appear in your sidebar.',{exact:true}).waitFor()
    for(const {kind} of favourites){
      const card=library.locator('.ws-grid [data-kind="'+kind+'"]')
      assert.match(await card.locator('.shelf-date').innerText(),kind==='book'?/Book/:/Poster/)
    }
    await library.locator('.ws-grid [data-kind="poster"] canvas[data-rendered]').waitFor()
    await library.getByLabel('Sort projects',{exact:true}).selectOption('Name A–Z')
    assert.deepEqual(await cards(),favourites.map(f=>f.name).sort((a,b)=>a.localeCompare(b,'en')))
    await library.getByLabel('Sort projects',{exact:true}).selectOption('Last edited')
    await shelf.reload()
    await btn('Favourites').click()
    assert.deepEqual((await cards()).sort(),favourites.map(f=>f.name).sort())
    for(const {name} of favourites){
      const shortcut=nav.getByRole('button',{name,exact:true})
      await shortcut.waitFor()
      await shortcut.locator('.favourite-cover img[data-rendered]').waitFor()
      assert.equal(await shortcut.locator('.favourite-cover img').getAttribute('alt'),'')
    }
    await library.locator('.ws-grid [data-kind="poster"] canvas[data-rendered]').waitFor()
    await shelf.getByRole('button',{name:'Collapse navigation',exact:true}).click()
    for(const {name} of favourites)assert.ok(await nav.getByRole('button',{name,exact:true}).locator('.favourite-cover').isVisible())
    await shelf.getByRole('button',{name:'Expand navigation',exact:true}).click()
    await shelf.mouse.move(1,1)
    await shelf.locator('.toast').waitFor({state:'hidden'})
    await reviewShot(shelf,{path:out+'/projectSaved-'+theme+'.png',animations:'disabled'})
    await reviewPhone(shelf)
    assert.ok(await library.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.equal(await library.locator('.ws-grid [data-kind="poster"] canvas').evaluate(node=>getComputedStyle(node).objectFit),'cover')
    await btn('Options for '+coastal.name).click()
    await btn('Remove from favourites',dialog).click()
    assert.deepEqual(await cards(),[book.title])
    await shelf.reload()
    // Mobile intentionally uses the compact Starred tab; it is the same
    // persisted favourites view, not another collection.
    await btn('Starred').click()
    await library.locator('.ws-open strong').getByText(book.title,{exact:true}).waitFor()
    assert.deepEqual(await cards(),[book.title])
    await btn('Options for '+book.title).click()
    await btn('Remove from favourites',dialog).click()
    await library.getByText('Choose a project’s options and select Add to favourites.',{exact:true}).waitFor()
    await shelf.close()
  }
  assert.deepEqual(errors,[])
  console.log('All 7 categories, all 4 sorts, search, format reset, pagination and mobile list passed.')
} finally {
  await browser.close()
}
