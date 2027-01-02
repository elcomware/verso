// Keep the library separate from creation. Audit every gallery with a disposable desktop profile.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS || 'test-results/galleries'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'dark',hasTouch:true})
page.setDefaultTimeout(8000)
const failures=[]
page.on('pageerror',e=>failures.push(e.message))
const all=['Templates','Posters','Carousel','Infographic','Diagrams','Video','Articles','Books','Mockups']
const modeNames=['create','posters','quick','info','diagrams','videos','articles','books','mockup']
const widths=[320,360,390,690,768,951,1101,1280,1440]
async function findTool(query,expected=query){
  await page.keyboard.press('Control+k')
  const dialog=page.getByRole('dialog',{name:'Search Verso'})
  const field=dialog.getByLabel('Search tools, projects and templates')
  await field.fill(query)
  assert.equal(await dialog.locator('.ft-option[data-current=true] .ft-run').getAttribute('aria-label'),expected)
  await field.press('Enter')
  await dialog.waitFor({state:'hidden'})
}
const check=async(route,theme)=>{
  const info=await page.evaluate(()=>{
    const report=[]
    for(const el of document.querySelectorAll('.sv-gallery-bar,.sh-find,.sv-library-switch,.new-title,.new-modes,.ss-body,.g-title,.sh-grid,.sh-pagination,.starter-proof,.sh-top,.sv-language,.sv-search')){
      if(!el.clientWidth)continue
      if(el.scrollWidth>el.clientWidth+1) report.push([el.className,'overflow',el.scrollWidth-el.clientWidth])
    }
    for(const el of document.querySelectorAll('.sv-gallery-bar button,.sh-find button,.new-title button,.new-modes button,.sh-top button,.sv-language select,.sv-search input')) {
      const box=el.getBoundingClientRect()
      if(!box.width||!box.height)continue
      if(box.width<32||box.height<32)report.push([el.innerText||el.className,'small',box.width,box.height])
      if(box.left<0||box.right>innerWidth+1) report.push([el.innerText,'outside'])
      if(el.scrollWidth>el.clientWidth+2) report.push([el.innerText,'clipped',el.scrollWidth-el.clientWidth])
    }
    return {width:innerWidth,report}
  })
  if(info.report.length) failures.push({route,theme,...info})
  if(info.report.length || [320,768,1440].includes(info.width))
    await page.screenshot({path:out+'/'+route+'-'+theme+'-'+info.width+'.jpg',quality:86,animations:'disabled'})
}
try {
  const modeBar=page.locator('.new-modes')
  for(const colorScheme of ['dark','light']) {
    await page.emulateMedia({colorScheme})
    for(const route of ['home','projects',...modeNames]){
      await page.goto(base+'/#'+route)
      await page.locator('.ss-body.ss-'+route).waitFor()
      await page.locator('html[data-theme='+colorScheme+']').waitFor()
      if(route==='home'){
        assert.equal(await page.locator('.sh-home .sv-shortcuts,.sh-home .sv-write,.sh-home .pe-root').count(),0)
        assert.equal(await page.locator('.sh-home canvas:not(.recent-cover canvas)').count(),0,'Home may render genuine starter previews, not an editor')
        await page.locator('.sh-home .agenda').waitFor()
      } else if(route==='projects'){
        assert.equal(await page.locator('.sv-shortcuts,.new-modes').count(),0)
        assert.equal(await page.locator('.ss-side').getByRole('button',{name:'Free images'}).count(),0)
      } else {
        assert.deepEqual(await modeBar.locator('button').allInnerTexts(),all)
        assert.equal(await modeBar.locator('[aria-current=page]').innerText(),all[modeNames.indexOf(route)])
        await page.locator('.sv-gallery-bar').first().waitFor()
      }
      for(const width of widths){
        await page.setViewportSize({width,height:width<390?700:900})
        await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
        await check(route,colorScheme)
      }
    }
    console.log(colorScheme,widths.length*(modeNames.length+2),'gallery and library layouts')
  }
  for(const [index,route] of modeNames.entries()){
    await page.goto(base+'/#projects')
    await page.locator('.ws-project').getByRole('button',{name:'New content',exact:true}).click()
    await page.locator('.new-modes button').nth(index).click()
    await page.waitForURL('**/#'+route)
    if(route==='mockup'){
      assert.deepEqual(await page.locator('.mockup-presets [data-mockup-preset]').evaluateAll(nodes=>nodes.map(el=>el.dataset.mockupPreset)),['website','desktop','mobile','free'])
      assert.equal(await page.locator('.new-title .sb.dark').count(),0)
    }
    if(route==='info'){
      await page.getByRole('button',{name:'Build from text',exact:true}).click()
      await page.getByRole('button',{name:'Data',exact:true}).click()
      await page.locator('.g-types button[aria-pressed=true]').waitFor()
      assert.equal(await page.locator('.g-types button[aria-pressed=true]').innerText(),'Data')
      await findTool('Infographic templates')
      await page.locator('.ss-info .sv-gallery-bar').waitFor()
      assert.equal(await page.locator('.ss-info .guided').count(),0)
    }
    if(route==='videos'||route==='books'){
      const query=page.locator('.sv-search input').first()
      await query.fill('No title matches this')
      const cards=page.locator(route==='books'?'.sh-tile':'.cg-card')
      assert.equal(await cards.count(),0)
      await page.locator(route==='books'?'.sv-gallery-empty':'.cg-empty').getByRole('button',{name:'Clear search'}).click()
      assert.equal(await query.inputValue(),'')
      if(route==='books')await page.locator('.new-title .sb.dark').waitFor()
      else assert.ok(await cards.count()>0)
    }
  }
  // Start on the stage that matches the requested format. Switching to Design
  // preserves the expected shape and leaves every starting page editable.
  const blanks=['Blank post','Blank poster','Blank carousel','Blank infographic','Blank diagram','Blank video','New article','New book']
  for(const [index,route] of modeNames.filter(route=>route!=='mockup').entries()){
    await page.goto('about:blank')
    await page.goto(base+'/#'+route)
    const header=page.locator('.new-title')
    const entry=header.getByRole('button',{name:blanks[index],exact:true})
    await entry.waitFor()
    assert.equal(await header.getByRole('button').count(),2)
    await entry.click()
    const stage=route==='videos'?'video':['articles','books','create'].includes(route)?'write':'design'
    const active=page.locator('.sv-modes [data-stage='+stage+'][aria-current=step]')
    await active.waitFor()
    assert.equal(await active.evaluate(n=>getComputedStyle(n).boxShadow),'none')
    if(!['articles','books'].includes(route)){
      if(stage!=='write')await page.locator('.sv-modes [data-stage=write]').click()
      assert.equal(await page.getByRole('textbox',{name:'Headline',exact:true}).innerText(),'')
      if(route==='quick'){
        await page.locator('.sv-ribbon,.sv-stage [data-context-rail]').getByRole('button',{name:'Continuous',exact:true}).click()
        assert.equal(await page.locator('.sv-paper').count(),3)
        await page.screenshot({path:out+'/blank-carousel.png'})
      }
      await page.locator('.sv-modes [data-stage=design]').click()
      const size=route==='diagrams'?[1920,1080]:route==='videos'?[1080,1920]:[1080,1350]
      await page.locator('.pe-board canvas[width="'+size[0]+'"][height="'+size[1]+'"]').first().waitFor()
    }
  }
  console.log('All eight blank actions open on their intended stage.')
  await page.goto('about:blank')
  await page.goto(base+'/#home')
  await page.locator('.ss-home').waitFor()
  // Searching for the wizard is local, including its French name in an
  // English workspace. Returning from the dialog must preserve the page.
  await page.route('**/api/media/search**',r=>{failures.push('Unexpected online search');return r.abort()})
  await findTool('Content wizard')
  const wizard=page.getByRole('dialog',{name:'Content wizard'})
  const topic=wizard.getByLabel('Topic or idea',{exact:true})
  await topic.fill('An offline outline')
  await page.keyboard.press('Escape')
  await wizard.waitFor({state:'hidden'})
  assert.equal(new URL(page.url()).hash,'#home')
  await findTool('Assistant de contenu','Content wizard')
  assert.equal(await topic.inputValue(),'An offline outline')
  await wizard.getByRole('button',{name:'Close wizard'}).click()
  await findTool('Poster templates')
  await page.locator('.ss-posters .sv-gallery-bar').waitFor()
  assert.equal(new URL(page.url()).hash,'#posters')
  await page.getByRole('button',{name:'Search Verso Ctrl K'}).click()
  const search=page.locator('dialog input').first()
  await search.fill('Build from text')
  await search.press('Enter')
  await page.locator('.ss-quick .guided').waitFor()
  const saved='An independent gallery draft'
  await page.getByLabel('Cover title',{exact:true}).fill(saved)
  await findTool('Carousel templates')
  await page.locator('.ss-quick .sv-gallery-bar').waitFor()
  assert.equal(await page.locator('.ss-quick .guided').count(),0)
  await findTool('Build from text')
  assert.equal(await page.getByLabel('Cover title',{exact:true}).inputValue(),saved)
  // Build from text is also available in the main Write ribbon, without
  // losing the preceding project or exporting a temporary screenshot.
  await page.goto(base+'/#create')
  await page.locator('.new-title').getByRole('button',{name:'Blank post',exact:true}).click()
  const textField=name=>page.getByRole('textbox',{name,exact:true})
  await textField('Headline').fill('Working notes')
  await textField('Supporting text').fill('Opening image')
  await page.locator('.sv-ribbon').getByRole('button',{name:'New page',exact:true}).click()
  await textField('Headline').fill('First frame')
  await textField('Supporting text').fill('Sunrise')
  await page.getByRole('button',{name:'Build from text',exact:true}).click()
  const builder=page.locator('dialog:has(> .sv-builder)')
  await builder.waitFor()
  const field=name=>builder.getByLabel(name,{exact:true})
  assert.equal(await field('Cover title').inputValue(),'Working notes')
  assert.equal(await field('Cover detail').inputValue(),'Opening image')
  assert.equal(await field('Line 1').inputValue(),'First frame')
  assert.equal(await field('Detail 1').inputValue(),'Sunrise')
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:820})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    await page.screenshot({path:out+'/builder-'+width+'.jpg',quality:86})
    for(const mode of ['Infographic','Carousel']) {
      await builder.getByRole('button',{name:mode,exact:true}).click()
      const issues=await builder.evaluate(el=>{
        const problems=[]
        if(el.scrollWidth>el.clientWidth+1)problems.push('dialog overflow')
        for(const action of el.querySelectorAll('.g-title button,.g-types button,.g-bottom button')){
          if(action.clientWidth&&action.scrollWidth>action.clientWidth+2)problems.push(action.textContent+' clipped')
        }
        return problems
      })
      if(issues.length)failures.push(['builder',mode,width,issues])
    }
  }
  await builder.getByLabel('Cover title',{exact:true}).fill('A test from Write')
  await builder.getByRole('button',{name:'Paste text'}).click()
  await page.getByLabel('Pasted lines').fill('First frame | Test run\nSecond frame | Test again')
  await page.getByRole('button',{name:'Use lines'}).click()
  await builder.getByRole('button',{name:'Open in editor',exact:true}).click()
  await page.locator('.pe-board canvas').first().waitFor()
  await page.locator('.sv-modes [data-stage=write]').click()
  await page.locator('.sv-modes [data-stage=write][aria-current=step]').waitFor()
  assert.ok((await page.locator('.sv-write').innerText()).includes('A test from Write'))
  const originalDraft=await page.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('social-studio-guided-v1-')&&k.endsWith('Post'))?.[1])
  assert.equal(JSON.parse(originalDraft).title,saved)
  assert.deepEqual(failures,[])
  console.log('All eight gallery links, gallery filters and Build from text to Design and Write passed.')
} finally {
  await browser.close()
}
