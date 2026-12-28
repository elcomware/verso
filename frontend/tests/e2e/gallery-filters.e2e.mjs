import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const selectors={create:'.sh-tile',posters:'.sh-tile',quick:'.sh-tile',info:'.sv-layouts>button',diagrams:'.s-cards>button',
  videos:'.fs-card',articles:'.wr-templates>button',books:'.wr-templates>button'}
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
    for(const [route,selector] of Object.entries(selectors)){
      await page.goto(base+'/#'+route)
      const root=page.locator('.ss-body.ss-'+route)
      const select=root.locator('.sv-gallery-bar .sv-gallery-filter select')
      const cards=root.locator(selector)
      if(route==='posters'){
        assert.equal(await root.locator('.new-modes [aria-current]').innerText(),locale==='fr'?'Affiches':'Posters')
        await root.getByRole('button',{name:locale==='fr'?'Affiche vierge':'Blank poster',exact:true}).waitFor()
        await root.locator('.vi-options>button').first().waitFor()
        await root.getByRole('button',{name:locale==='fr'?'Visuels':'Visuals',exact:true}).click()
      }
      await select.waitFor()
      await cards.first().waitFor()
      const count=await cards.count()
      async function capture(name){
        await page.evaluate(async ()=>{
          await document.fonts.ready
          await Promise.all(Array.from(document.images).filter(i=>i.loading!=='lazy').map(i=>i.decode().catch(()=>{})))
          window.scrollTo(0,0)
        })
        await page.waitForTimeout(290)
        await page.screenshot({path:out+'/'+route+'-'+locale+'-'+name+'.png',animations:'disabled'})
      }
      const options=await select.locator('option').allTextContents()
      assert.ok(options.length>1,route)
      assert.match(options[0],locale==='en'?/^All/:/^Tou/)
      for(let i=1;i<options.length;i++){
        await select.selectOption({index:i})
        const remaining=await cards.count()
        assert.ok(remaining>0&&remaining<=count,[route,locale,options[i],remaining])
      }
      for(const width of [320,390,768,1024,1366,1920,2560]){
        await page.setViewportSize({width,height:width<481?740:940})
        const clipped=await root.evaluate(async el=>{
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
          return [el,...el.querySelectorAll('.sv-gallery-bar,.sh-body,.sh-find,.sv-gallery-filter,.sv-gallery-filter select')]
            .filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1))
            .map(n=>[n.className,n.clientWidth,n.scrollWidth])
        })
        assert.deepEqual(clipped,[],[locale,route,width].join(' '))
        if(width===390||width===1366)await capture('filtered-'+width)
      }
      await select.selectOption({index:0})
      assert.equal(await cards.count(),count)
      await page.setViewportSize({width:1560,height:1020})
      if(route==='videos')await root.locator('.fs-card canvas[data-rendered]').nth(7).waitFor()
      await capture('all')
      if(locale==='fr'){
        const navigation=page.locator('.ss-side')
        for(const text of ['Accueil','Médiathèque','Kits de marque','Boutique','Aide et assistance','Paramètres'])
          assert.equal(await navigation.getByText(text,{exact:true}).count(),1,text)
        if(route==='create'){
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
      console.log(locale,route,options.length-1,'inline options and All passed')
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
