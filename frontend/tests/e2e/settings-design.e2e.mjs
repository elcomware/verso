// Local, disposable profiles. No account or live provider is needed.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/settings-design'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const page=await browser.newPage({serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
  const settings=page.locator('.ws-settings')
  const button=name=>settings.getByRole('button',{name,exact:true})
  for(const [width,height,theme,locale] of [[1440,900,'light','en'],[1280,800,'dark','en'],[390,844,'light','en'],[320,640,'dark','fr']]){
    await page.setViewportSize({width,height})
    await page.goto(url+'/#settings')
    await page.evaluate(([mode,lang])=>{
      localStorage.setItem('social-studio.display-mode',mode)
      localStorage.setItem('social-studio.account-language',lang)
    },[theme,locale])
    await page.reload()
    await settings.waitFor({timeout:15000})
    const tabs=settings.locator('.s-tabs button')
    assert.ok(await tabs.count()>=4)
    for(const tab of await tabs.all()){
      await tab.click()
      await page.locator('.ws-settings > p[role=status]').waitFor({state:'hidden'})
      await page.evaluate(()=>document.fonts.ready)
      const label=await tab.textContent()
      const size=await settings.evaluate(el=>[el.scrollWidth,el.clientWidth])
      assert.ok(size[0]<=size[1]+1,JSON.stringify({width,label,size}))
      if(width===1440||label==='Account'||label==='Compte'||label==='Workspace'){
        await page.screenshot({path:out+'/'+width+'-'+label+'.png',animations:'disabled'})
      }
    }
    if(locale==='en'){
      await button('Workspace').click()
      await page.getByRole('button',{name:'Account menu',exact:true}).click()
      await page.getByRole('button',{name:'Account settings',exact:true}).click()
      await settings.getByRole('heading',{name:'Compare plans'}).waitFor()
      await button('Edit profile').click()
      await page.getByLabel('Display name',{exact:true}).waitFor()
      await page.keyboard.press('Escape')
    }
  }
  assert.deepEqual(errors,[])
  console.log('Settings navigation, profile, plan comparison and widths 320–1440 passed in both themes.')
}finally{await browser.close()}
