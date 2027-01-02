import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const routes=['create','posters','quick','info','diagrams','videos','articles','books']
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
const out=process.env.STUDIO_RESULTS||'test-results/gallery-filters'
await mkdir(out,{recursive:true})
try{
  for(const locale of ['en','fr']){
    const page=await browser.newPage({colorScheme:locale==='fr'?'dark':'light'})
    page.setDefaultTimeout(8000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(l=>localStorage.setItem('social-studio.account-language',l),locale)
    for(const route of routes){
      await page.goto(base+'/#'+route)
      const root=page.locator('.ss-body.ss-'+route)
      const writing=route==='articles'||route==='books'
      const visualPoster=locale==='fr'?'Modèles de page':'Page templates'
      if(route==='posters'){
        await root.getByRole('button',{name:locale==='fr'?'Projets officiels':'Official projects',exact:true}).waitFor()
        await root.getByRole('button',{name:visualPoster,exact:true}).click()
      }
      const search=root.locator('.sv-gallery-bar input[type=search]')
      const cards=root.locator(writing?'.sh-tile':'.cg-card')
      await search.waitFor()
      await cards.first().waitFor()
      const expected={create:21,posters:2,quick:10,info:1,diagrams:1,videos:7,articles:8,books:8}[route]
      assert.equal(await cards.count(),expected)
      if(route==='posters'){
        assert.equal(await root.locator('.new-modes [aria-current]').innerText(),locale==='fr'?'Affiches':'Posters')
        await root.getByRole('button',{name:locale==='fr'?'Affiche vierge':'Blank poster',exact:true}).waitFor()
        assert.equal(await root.locator('.cg-empty').count(),0)
      }
      if(route==='articles'||route==='books')
        assert.equal(await root.locator('.cg-empty .sb.dark').count(),0,'No poster shortcut in writing galleries')
      const names=await cards.locator('b').allInnerTexts()
      for(const name of names){
        await search.fill(name)
        assert.equal(await cards.count(),1)
        assert.equal(await cards.locator('b').innerText(),name)
      }
      await search.fill('Nothing found here')
      assert.equal(await cards.count(),0)
      await root.getByRole('button',{name:locale==='fr'?'Effacer la recherche':'Clear search',exact:true}).click()
      assert.equal(await search.inputValue(),'')
      assert.equal(await cards.count(),expected)
      if(route==='posters')await root.getByRole('button',{name:locale==='fr'?'Idées de création':'Design ideas',exact:true}).click()
      else await root.locator('[data-compact] .sv-library-switch button,.tc-row .sv-library-switch button').nth(1).click()
      await root.locator('.vi-options>button').nth(3).waitFor()
      const select=root.locator('.vi-controls select').first()
      const options=await select.locator('option').allTextContents()
      assert.ok(options.length>1)
      for(let i=1;i<options.length;i++){
        await select.selectOption({index:i})
        assert.equal(await select.evaluate(el=>el.selectedIndex),i)
        assert.equal(await root.locator('.vi-options>button').count(),4)
      }
      async function capture(name){
        await page.evaluate(async ()=>{
          await document.fonts.ready
          await Promise.all(Array.from(document.images).filter(i=>i.loading!=='lazy').map(i=>i.decode().catch(()=>{})))
          window.scrollTo(0,0)
        })
        await page.waitForTimeout(290)
        await page.screenshot({path:out+'/'+route+'-'+locale+'-'+name+'.png',animations:'disabled'})
      }
      for(const width of [320,390,768,1024,1366,1920,2560]){
        await page.setViewportSize({width,height:width<481?740:940})
        const clipped=await root.evaluate(async el=>{
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
          return [el,...el.querySelectorAll('.sv-gallery-bar,.vi-controls,.vi-options,.vi-ideas,.sv-library-switch')]
            .filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1))
            .map(n=>[n.className,n.clientWidth,n.scrollWidth])
        })
        assert.deepEqual(clipped,[],[locale,route,width].join(' '))
        if(width===390||width===1366)await capture('filtered-'+width)
      }
      await select.selectOption({index:0})
      if(route==='posters')await root.getByRole('button',{name:visualPoster,exact:true}).click()
      else await root.locator('[data-compact] .sv-library-switch button,.tc-row .sv-library-switch button').first().click()
      await root.locator(writing?'.starter-gallery':'.cg-library').waitFor()
      assert.equal(await cards.count(),expected)
      await page.setViewportSize({width:1560,height:1020})
      if(route==='videos')await root.locator('.cg-card canvas').first().waitFor()
      await capture('all')
      if(locale==='fr'){
        const navigation=page.locator('.ss-side')
        for(const text of ['Accueil','Médiathèque','Kits de marque','Boutique','Aide et assistance'])
          assert.equal(await navigation.getByText(text,{exact:true}).count(),1,text)
        assert.equal(await navigation.getByText('Paramètres',{exact:true}).count(),0)
        const account=page.locator('.ws-account-toggle')
        assert.equal(await account.count(),1)
        if(route==='create'){
          await account.click()
          await page.getByRole('button',{name:'Paramètres du compte',exact:true}).waitFor()
          await account.click()
          await page.getByRole('button',{name:'Rechercher dans Verso Ctrl K'}).click()
          const dialog=page.getByRole('dialog',{name:'Rechercher dans Verso'})
          await dialog.locator('input').fill('Assistant de contenu')
          await dialog.getByRole('button',{name:'Assistant de contenu',exact:true}).click()
          await page.locator('dialog.cw-shell').waitFor()
          await page.keyboard.press('Escape')
          await page.locator('dialog.cw-shell').waitFor({state:'hidden'})
        }
      }
      assert.equal(await page.getByRole('dialog').count(),0)
      assert.equal(await root.getByRole('button',{name:/^(Filters|Filtres)$/}).count(),0)
      console.log(locale,route,expected,'shared designs and',options.length,'idea topics passed')
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
