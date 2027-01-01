// Exercise the actual side rail, splitters and compact drawers on loopback.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { blankPage, createProject } from '../../src/features/projects/model.ts'

const origin='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/page-search'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const desktop={width:1580,height:880}
const page=await browser.newPage({viewport:desktop,hasTouch:true,serviceWorkers:'block'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(8500)
const outline=page.locator('.ss-pages:visible')
const bar=outline.locator('.ss-outline-bar')
const query=bar.getByRole('searchbox')
const kind=bar.getByRole('combobox')
const list=outline.locator('.ss-page-list')
const toggle=bar.locator('button.ss-outline-title')
const layerBar=page.locator('.ss-layers-bar:visible')
const layerToggle=layerBar.locator('button.ss-outline-title')
const layerQuery=layerBar.getByRole('searchbox')
const layerRows=page.locator('.pe-tree:visible .pe-layer')
const grip=page.locator('.ss-grip-outline')
async function settle() {
  await page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
}
async function check(label, target=bar) {
  await target.scrollIntoViewIfNeeded()
  await settle()
  if(target===bar) await outline.screenshot({path:out+'/'+label+'.png',animations:'disabled',caret:'hide'})
  const bad=await target.evaluate(row=>{
    const errors=[]
    const r=row.getBoundingClientRect()
    if(r.height!==(innerWidth>1100?38:42)) errors.push('unexpected height '+r.height)
    if(row.scrollWidth>row.clientWidth+1) errors.push('overflow')
    // Test the actual hit areas of the buttons, filter and open search box.
    // A wrapped or clipped tool must fail even if the heading has a fixed height.
    const controls=[...row.querySelectorAll('button,input,select')].filter(n=>n.getClientRects().length)
    controls.sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left)
    let end=r.left
    for(const node of controls) {
      const b=node.getBoundingClientRect()
      const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
      if(node.matches('input') && b.width-parseFloat(getComputedStyle(node).paddingLeft)-
          parseFloat(getComputedStyle(node).paddingRight)<32) errors.push('search text area is too narrow')
      if(b.width<23||b.height<24||b.left<end-1||b.right>r.right+1||b.y<r.y-1||b.bottom>r.bottom+1||
          !node.contains(hit)||!node.getAttribute('aria-label')&&!node.textContent.trim()) {
        errors.push([node.outerHTML.slice(0,85),b.width,b.height,b.x,b.y,hit?.tagName])
      }
      end=b.right
    }
    return errors
  })
  assert.deepEqual(bad,[],label)
}
async function openSearch(trigger, input) {
  assert.ok(!await input.isVisible())
  await trigger.click()
  assert.ok(await input.evaluate(el=>document.activeElement===el),'Search receives focus')
  assert.equal(await input.inputValue(),'')
}
async function dismissSearch(trigger, input) {
  await input.press('Escape')
  await trigger.waitFor()
  await settle()
  assert.ok(!await input.isVisible())
  assert.ok(await trigger.evaluate(el=>document.activeElement===el),'Focus returns to search button')
}
try {
  const project=createProject()
  project.pages=['Ouverture','Été','Clôture'].map(title=>{
    const p=blankPage()
    p.en.title=title
    p.fr.title=title
    return p
  })
  assert.ok((await page.request.put(origin+'/api/projects/'+project.id,{data:project})).ok())
  await page.goto(origin+'/#canvas')
  const stage=mode=>page.locator('.sv-stage:visible [data-stage="'+mode+'"]').click()
  for(const lang of ['en','fr']) {
    if(lang==='fr') {
      await stage('write')
      await page.locator('.sv-writing-meta summary').click()
      await page.locator('.sv-writing-meta select').selectOption('fr')
      await page.emulateMedia({colorScheme:'dark'})
    }
    for(const mode of ['design','video']) {
      const name=lang+'-'+mode
      const film=mode==='video'
      await page.setViewportSize(desktop)
      await settle()
      if(!await page.locator('.sv-stage:visible [data-stage="'+mode+'"][aria-current=step]').count()) await stage(mode)
      await bar.waitFor()
      const fr=lang==='fr'
      const searchPages=bar.getByRole('button',{name:fr?/Rechercher dans (Pages|Scènes)/:/^Search (pages|scenes)$/i})
      const searchLayers=layerBar.getByRole('button',{name:fr?/^Rechercher (dans les calques|un calque)$/:/^Search (scene )?layers$/i})
      assert.equal(await toggle.locator('small').innerText(),'3')
      assert.ok(await searchPages.isVisible())
      assert.ok(await searchLayers.isVisible())
      assert.ok(!await query.isVisible()&&!await layerQuery.isVisible())
      if(!film){
        const commands=layerBar.getByRole('group',{name:fr?'Actions des calques':'Layer actions'}).getByRole('button')
        assert.equal(await commands.count(),4)
        for(const action of await commands.all()){
          assert.ok(await action.getAttribute('title'))
          assert.ok(await action.getAttribute('aria-label'))
          assert.equal(await action.locator('svg').count(),1)
          assert.equal((await action.innerText()).trim(),'')
        }
      }
      for(const [key,expected] of [['Enter',film?245:249],['End',400],['Home',232]]) {
        await grip.press(key)
        assert.equal(await grip.getAttribute('aria-valuenow'),String(expected))
        await check(name+'-'+expected)
        await check(name+'-layers-'+expected,layerBar)
      }
      if(!film&&!fr) {
        await searchPages.hover()
        await page.getByRole('tooltip').filter({hasText:'Search pages'}).waitFor()
        await bar.getByRole('button',{name:'Move active page down'}).click()
        assert.match(await list.locator('button').first().innerText(),/Été/)
        await bar.getByRole('button',{name:'Move active page up'}).click()
        assert.match(await list.locator('button').first().innerText(),/Ouverture/)
      }
      await openSearch(searchPages,query)
      assert.match(await query.getAttribute('aria-label'),fr?/Rechercher/:/Search/)
      await query.fill('ete')
      assert.equal(await list.getByRole('button').count(),1)
      assert.match(await list.innerText(),/Été/)
      await kind.selectOption('art')
      assert.equal(await list.getByRole('button').count(),1)
      await check(name+'-filtered')
      await toggle.click()
      assert.equal(await list.count(),0)
      await toggle.click()
      assert.equal(await query.inputValue(),'ete')
      assert.equal(await kind.inputValue(),'art')
      await dismissSearch(searchPages,query)
      assert.equal(await list.getByRole('button').count(),3)
      const tree=page.locator('.pe-tree:visible')
      const handle=outline.locator('.ss-grip-pages')
      await handle.press('Enter')
      const natural=await list.evaluate(el=>el.clientHeight)
      const available=Number(await handle.getAttribute('aria-valuemax'))
      await handle.press('Shift+ArrowDown')
      await settle()
      const adjusted=await list.evaluate(el=>el.clientHeight)
      const expected=Math.min(natural+40,available-(film?44:58))
      assert.ok(adjusted>natural,'Grip changes height even for a short list')
      assert.ok(Math.abs(adjusted-expected)<=2,'Grip honours the available space while retaining a usable layer row')
      for (const direction of [-1,1]) {
        const center=await handle.boundingBox()
        await page.mouse.move(center.x+50,center.y+4)
        await page.mouse.down()
        await page.mouse.move(center.x+50,direction<0?10:desktop.height-10,{steps:12})
        await page.mouse.up()
        await settle()
        assert.equal(await (direction<0?toggle:layerToggle).getAttribute('aria-expanded'),'false')
        assert.ok(await handle.isVisible(),'Folded lists keep their grip')
        const edge=await handle.boundingBox()
        await page.mouse.move(edge.x+50,edge.y+4)
        await page.mouse.down()
        await page.mouse.move(center.x+50,center.y+4,{steps:12})
        await page.mouse.up()
        await settle()
        assert.ok(await list.isVisible()&&await tree.isVisible())
        assert.ok(Math.abs((await handle.boundingBox()).y-center.y)<=1,'Grip follows drag back from edge')
      }
      await handle.press('Home')
      assert.equal(await list.count(),0)
      await handle.press('End')
      assert.equal(await tree.count(),0)
      await handle.press('Enter')
      await settle()
      assert.equal(await list.evaluate(el=>el.clientHeight),natural)
      const splitHeight=await tree.evaluate(el=>el.clientHeight)
      await toggle.click()
      await settle()
      assert.ok(await tree.evaluate(el=>el.clientHeight)>splitHeight,'Layers use the space freed by pages')
      await openSearch(searchPages,query)
      assert.ok(await list.isVisible(),'Searching a collapsed section opens it')
      await query.fill('ete')
      await kind.selectOption('video')
      await list.getByRole('button').click()
      if(await query.isVisible()){
        assert.equal(await query.inputValue(),'')
        await dismissSearch(searchPages,query)
      }
      assert.equal(await kind.inputValue(),'')
      assert.equal(await list.getByRole('button').count(),3)
      const count=await layerRows.count()
      assert.ok(count>1)
      const splitPages=await outline.evaluate(el=>el.clientHeight)
      await layerToggle.click()
      await settle()
      assert.ok(await outline.evaluate(el=>el.clientHeight)>splitPages,'Pages use the space freed by layers')
      assert.equal(await layerRows.count(),0)
      await openSearch(searchLayers,layerQuery)
      assert.equal(await layerRows.count(),count)
      await layerQuery.fill('headline')
      assert.equal(await layerRows.count(),1)
      await check(name+'-layers-filtered',layerBar)
      await dismissSearch(searchLayers,layerQuery)
      assert.equal(await layerRows.count(),count)
      await page.setViewportSize({width:320,height:730})
      await settle()
      if(!await bar.isVisible()) await page.getByTitle(film?'Browse project media':'Layers',{exact:true}).first().click()
      await check(name+'-phone')
      await check(name+'-layers-phone',layerBar)
      assert.equal(await layerToggle.getAttribute('aria-expanded'),String(!film))
      await openSearch(searchPages,query)
      await check(name+'-phone-search')
      assert.ok(await list.isVisible()&&!await tree.isVisible())
      await dismissSearch(searchPages,query)
      await openSearch(searchLayers,layerQuery)
      await check(name+'-layers-phone-search',layerBar)
      assert.ok(await tree.isVisible()&&!await list.isVisible())
      await dismissSearch(searchLayers,layerQuery)
      await page.setViewportSize(desktop)
      await settle()
    }
  }
  assert.deepEqual(errors,[])
  console.log('Design and Video headings, page and layer search, filters, splitters and compact drawers passed in English and French.')
} catch (err) {
  await page.screenshot({path:out+'/failure.png'})
  throw err
} finally {
  await browser.close()
}
