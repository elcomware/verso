// Isolated installations, no provider connection. Whole-card mouse and keyboard activation.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/plan-dialog'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',locale:'en-GB'})
const errors=[],opened=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(8500)
const checkouts={mini:'https://checkout.freemius.com/product/12/plan/11/',max:'https://checkout.freemius.com/product/12/plan/12/',ultimate:'https://checkout.freemius.com/product/12/plan/13/'}
let status
await page.exposeFunction('recordURL',url=>opened.push(url))
await page.addInitScript(()=>{window.open=url=>window.recordURL(url)})
await page.route('**/*',r=>{
  const url=r.request().url()
  if(/^https?:/.test(url)&&!url.startsWith(base+'/')){errors.push('Unexpected external navigation');return r.abort()}
  if(url===base+'/api/billing'&&status)return r.fulfill({json:status})
  return r.continue()
})
const dialog=page.locator('dialog.vp-billing[open]')
const card=name=>dialog.locator('[data-tier='+name+']')
async function shot(name){
  await page.mouse.move(1,1)
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
}
async function load(){
  await page.goto(base+'/?state='+Date.now()+'#create')
  await page.getByRole('button',{name:'View plans',exact:true}).click()
  await dialog.locator('.vp-grid').waitFor()
}
try{
  await load()
  await page.getByRole('button',{name:'Preview Mini',exact:true}).waitFor()
  await shot('preview')
  await card('mini').click({position:{x:27,y:22}})
  await dialog.getByRole('button',{name:'Testing Mini'}).waitFor()
  await dialog.locator('.vp-compare').click()
  await dialog.locator('table').waitFor()
  assert.equal(await dialog.locator('thead th').count(),5)
  await dialog.locator('.vp-compare').click()
  assert.deepEqual(opened,[])
  status={tier:'free',configured:true,device:'Web',checkouts}
  await load()
  await dialog.locator('[data-checkout=mini]').waitFor()
  await shot('external')
  await card('max').click({position:{x:34,y:18}})
  await dialog.locator('.vp-notice a').waitFor()
  assert.equal(await dialog.locator('.vp-notice a').getAttribute('href'),checkouts.max)
  await card('ultimate').getByRole('button').press('Enter')
  await page.waitForFunction(()=>document.querySelector('.vp-notice a')?.href.endsWith('/plan/13/'))
  assert.deepEqual(opened,[checkouts.max,checkouts.ultimate])
  status={tier:'free',configured:false}
  await dialog.getByRole('button',{name:'Refresh plan'}).click()
  await dialog.locator('[data-checkout]').first().waitFor({state:'detached'})
  await card('mini').click({position:{x:16,y:22}})
  await dialog.getByText(/Checkout is not available/).waitFor()
  await card('mini').getByRole('button').click()
  await dialog.evaluate(el=>el.scrollTop=0)
  await shot('disabled')
  await page.evaluate(()=>{localStorage.setItem('social-studio.display-mode','dark')})
  await load()
  await shot('dark')
  for(const width of [320,390,768,1050,1360]){
    await page.setViewportSize({width,height:width<400?850:880})
    for(const lang of ['fr','en']){
      await dialog.locator('.account-language').selectOption(lang)
      await dialog.evaluate(el=>el.scrollTop=0)
      await page.waitForTimeout(75)
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),lang+' at '+width)
      if(width===390&&lang==='fr')await shot('phone')
    }
  }
  assert.deepEqual(errors,[])
  assert.equal(opened.length,2)
  console.log('Plan tiles, direct pricing links, previews, disabled sales, comparison, languages and five viewport sizes passed.')
} catch(e){await shot('failure');throw e}finally{await browser.close()}
