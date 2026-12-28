import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const selectors={create:'.sh-tile',quick:'.sh-tile',info:'.sv-layouts>button',diagrams:'.s-cards>button',
  videos:'.fs-card',articles:'.wr-templates>button',books:'.wr-templates>button'}
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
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
      await select.waitFor()
      await cards.first().waitFor()
      const count=await cards.count()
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
      }
      await select.selectOption({index:0})
      assert.equal(await cards.count(),count)
      assert.equal(await page.getByRole('dialog').count(),0)
      assert.equal(await root.getByRole('button',{name:/^(Filters|Filtres)$/}).count(),0)
      console.log(locale,route,options.length-1,'inline options and All passed')
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
