import assert from 'node:assert/strict'

export async function homeViewports({browser,root,out,theme,errors}){
  for(const [id,width,height,lang] of [['home-mobile',390,844,'en'],['home-mobile-fr',390,844,'fr'],['home-laptop',1366,768,'en'],['home-fr',1480,960,'fr']]){
    const mobile=width===390
    const page=await browser.newPage({viewport:{width,height},locale:lang==='fr'?'fr-FR':'en-GB',
      deviceScaleFactor:mobile?3:2,colorScheme:theme,serviceWorkers:'block',hasTouch:mobile})
    page.setDefaultTimeout(10000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.addInitScript(lang=>localStorage.setItem('social-studio.account-language',lang),lang)
    await page.route('**/*',route=>route.request().url().startsWith(root)?route.continue():route.abort())
    const shot=async name=>{
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('.home-record img')].map(img=>img.decode()))
      })
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'#home')
    const home=page.locator('.folio-home')
    const menu=page.locator('.ss-header [aria-controls=studio-navigation]')
    const side=page.locator('#studio-navigation')
    const dock=page.locator('.ws-dock')
    const tile=home.locator('.home-record .home-tile').first()
    await tile.waitFor()
    await page.locator('.ag-job').first().waitFor()
    await page.waitForFunction(()=>[...document.querySelectorAll('.home-record img')].every(img=>img.hasAttribute('data-rendered')))
    const covers=await home.locator('.home-record .home-tile > .recent-cover img[data-rendered]').evaluateAll(images=>
      images.filter(img=>img.getClientRects().length).map(img=>{
        const r=img.getBoundingClientRect(), style=getComputedStyle(img)
        return {width:r.width,height:r.height,imageWidth:img.naturalWidth,imageHeight:img.naturalHeight,fit:style.objectFit}
      }))
    assert.equal(covers.length,mobile?2:4,'All visible actual recent covers are rendered')
    assert.ok(covers.some(c=>c.imageWidth/c.imageHeight<c.width/c.height),'The fixture includes real portrait artwork in landscape Home cards')
    assert.ok(covers.every(c=>c.fit==='contain'),'Full project artwork stays visible instead of cropping off authored text')
    if(!mobile){
      const workspace=side.locator('button.steam')
      const name=workspace.locator('strong')
      assert.equal(await name.innerText(),lang==='fr'?'Mon espace':'My workspace')
      assert.ok(await name.evaluate(el=>{
        const range=document.createRange();range.selectNodeContents(el)
        const frame=el.getBoundingClientRect()
        return el.scrollWidth<=el.clientWidth+1&&[...range.getClientRects()].every(r=>r.right<=frame.right+1)
      }),'Default workspace name fits expanded rail')
      assert.match(await workspace.getAttribute('title'),lang==='fr'?/Mon espace/:/My workspace/)
      if(await workspace.isEnabled())assert.equal(await workspace.getAttribute('aria-description'),await name.innerText())
      // Preserve the deliberate icon-only collapsed rail and its full name.
      const fullTitle=await workspace.getAttribute('title')
      await page.getByRole('button',{name:lang==='fr'?'Réduire la navigation':'Collapse navigation',exact:true}).click()
      await page.locator('.s-shell.s-collapse').waitFor()
      assert.equal(await name.isVisible(),false)
      assert.equal(await workspace.getAttribute('title'),fullTitle)
      assert.ok(await workspace.isVisible())
      await page.getByRole('button',{name:lang==='fr'?'Afficher la navigation':'Expand navigation',exact:true}).click()
      await name.waitFor()
    }
    await shot(id)
    if(mobile){
      await page.locator('.ag-job').nth(3).waitFor()
      for(const compactWidth of [320,360,390]){
        await page.setViewportSize({width:compactWidth,height})
        const metrics=await home.evaluate(el=>{
          const box=node=>{const r=node.getBoundingClientRect();return {top:r.top,bottom:r.bottom,width:r.width,height:r.height}}
          return {width:el.clientWidth,scrollWidth:el.scrollWidth,
            intro:box(el.querySelector('.home-intro')),recent:box(el.querySelector('.home-recent')),
            heading:box(el.querySelector('.ag-head')),jobs:[...el.querySelectorAll('.ag-job')].map(box),
            dock:box(document.querySelector('.ws-dock')),
            controls:[...el.querySelectorAll('.home-actions button,.ag-head button,.ag-job button,.home-open-planner')].filter(n=>n.getClientRects().length).map(box)}
        })
        console.log(theme,lang,compactWidth,'phone home density',JSON.stringify(metrics))
        assert.ok(metrics.scrollWidth<=metrics.width+1,'Phone home fits at all compact widths')
        assert.ok(metrics.controls.every(r=>r.width>=24&&r.height>=32),'Home actions keep adequate hit areas')
        if(compactWidth===390)assert.ok(metrics.jobs.slice(0,4).every(row=>row.bottom<=metrics.dock.top-8),'Four complete real schedule rows fit above the phone dock')
      }
      if(lang==='fr'){
        assert.equal(await home.locator('.agenda').getAttribute('lang'),'fr')
        await page.close()
        continue
      }
    }
    if (id==='home-laptop') {
      await page.locator('.ag-job').nth(3).waitFor()
      const metrics = await home.evaluate(el=>{
        const box = node => {
          const r = node.getBoundingClientRect()
          return {top:r.top,bottom:r.bottom,height:r.height}
        }
        return {
          recent:box(el.querySelector('.home-recent')),
          heading:box(el.querySelector('.ag-head')),
          jobs:[...el.querySelectorAll('.ag-job')].map(box),
          preview:box(el.querySelector('.ag-preview')),
        }
      })
      console.log(theme,'laptop density',JSON.stringify(metrics))
      assert.ok(metrics.jobs.slice(0,4).every(row=>row.bottom<=height-8),'Four real schedule rows fit the short desktop viewport')
      assert.ok(metrics.preview.bottom<=height-8,'Full schedule preview fits the short desktop viewport')
    }
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme)
    assert.equal(await home.locator('.agenda').getAttribute('lang'),lang)
    assert.ok(await home.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    const chooser=page.locator('.format-chooser')
    const action=(scope,name)=>scope.getByRole('button',{name,exact:true})
    if(mobile){
      // Genuine saved favourites, using the existing user actions on the
      // same local profile. The Book is a real native draft hidden only by
      // phone Home's two-card density; expand temporarily to select it.
      await page.setViewportSize({width:1480,height:960})
      await page.locator('.s-shell:not(.ws-compact)').waitFor()
      const favNames=[]
      for(const kind of ['Poster','Book']){
        const record=home.locator('.home-record').filter({has:page.locator('.home-tile small').filter({hasText:new RegExp('^'+kind)})})
        await record.waitFor();assert.equal(await record.count(),1)
        const name=await record.locator('.home-tile b').innerText()
        await record.locator('.home-more').click()
        await page.locator('.recent-actions').getByRole('button',{name:'Add favourite',exact:true}).click()
        await side.getByRole('button',{name,exact:true}).waitFor()
        favNames.push(name)
      }
      await page.setViewportSize({width,height})
      await page.locator('.s-shell.ws-compact').waitFor()
      const drawer=async()=>{
        await menu.tap()
        await page.locator('.ws-dismiss').waitFor()
        assert.ok(await page.locator('.ws-stage').evaluate(n=>n.inert))
      }
      const dismissed=async()=>{
        await side.waitFor({state:'hidden'})
        await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-controls')==='studio-navigation')
        assert.equal(new URL(page.url()).hash,'#home')
      }
      await drawer()
      for(const name of favNames)await side.getByRole('button',{name,exact:true}).waitFor()
      await side.getByText('Favourites',{exact:true}).waitFor()
      await shot('drawer-mobile')
      await page.keyboard.press('Escape')
      await dismissed()
      const size=await page.evaluate(()=>history.length)
      await drawer()
      await page.touchscreen.tap(370,320)
      await dismissed()
      await drawer()
      await page.goBack()
      await dismissed()
      assert.equal(await page.evaluate(()=>history.length),size)
      await drawer()
      await action(side,'Media library').tap()
      await page.waitForURL(root+'#media')
      await side.waitFor({state:'hidden'})
      await page.goBack()
      await home.waitFor()
      assert.equal(new URL(page.url()).hash,'#home')
      for(const route of ['projects','packs','planner']){
        await dock.locator('.ws-to-'+route).tap()
        await page.waitForURL(root+'#'+route)
        await dock.locator('.ws-to-home').tap()
        await home.waitFor()
      }
      await dock.locator('.ws-to-create').tap()
    } else {
      if(lang==='fr'){
        assert.equal(await home.locator('.ag-head h2').textContent(),'Calendrier de publication')
        assert.ok(await home.getByText('Projets récents').isVisible())
        assert.ok(await action(side,'Mes projets').isVisible())
      }
      await home.locator('.home-primary').click()
    }
    await chooser.waitFor()
    if(lang==='fr')assert.match(await chooser.locator('[data-format=posters]').innerText(),/Affiche/)
    await page.keyboard.press('Escape')
    await chooser.waitFor({state:'hidden'})
    await action(home,lang==='fr'?'Calendrier':'Calendar').click()
    await home.locator('.ag-week.monthly').waitFor()
    await action(home,'Agenda').click()
    await home.locator('.ag-week.monthly').waitFor({state:'hidden'})
    if(mobile){
      await home.locator('.home-open-planner').tap()
      await page.waitForURL(root+'#planner')
      await dock.locator('.ws-to-home').tap()
    }
    await tile.click()
    await page.locator('.pe-board canvas').first().waitFor()
    await page.close()
  }
}
