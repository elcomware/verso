import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const root='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/landing'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const button=(p,name)=>p.getByRole('button',{name,exact:true})
try{
  for(const width of [1440,390,320]){
    const page=await browser.newPage({viewport:{width,height:width>900?930:844},locale:'en-GB'})
    page.setDefaultTimeout(7500)
    const errors=[],unexpected=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('popup',()=>errors.push('Unexpected checkout'))
    page.on('request',r=>{
      const u=new URL(r.url())
      if((u.pathname.startsWith('/api/')&&!['/api/billing','/api/account/google/status'].includes(u.pathname))||r.method()!=='GET')unexpected.push(u.pathname)
    })
    if(width===320)await page.route('**/api/billing',async r=>{
      const res=await r.fetch(),data=await res.json()
      await r.fulfill({response:res,json:{...data,publicPrices:{mini:{currency:'EUR',annualMinor:1234}}}})
    })
    const head=page.locator('.launch-head')
    const shot=async key=>{
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(1,1)
      await page.waitForTimeout(250)
      await page.screenshot({path:out+'/'+key+'-'+width+'.png',animations:'disabled'})
    }
    await page.goto(root)
    await head.waitFor()
    await shot('home')
    for(const [name,id] of [['Product','product'],['Templates','templates'],['Brand kits','brand-kits'],['Pricing','pricing'],['Resources','resources']]){
      if(width<970)await button(head,'Menu').click()
      await button(head,name).click()
      await page.waitForURL('**/#landing/'+id)
      const part=page.locator('#site-'+id)
      await part.waitFor()
      await page.waitForFunction(id=>document.activeElement===document.getElementById('site-'+id),id)
      const rect=await part.boundingBox()
      assert.ok(rect.y>=65&&rect.y<800,id+' '+rect.y)
      assert.equal(await page.locator('.ws-stage,dialog.billing').count(),0)
      if(id==='product'){
        for(const label of ['Write','Video','Design']){
          await button(part,label).click()
          await button(part,'Enlarge '+label+' preview').waitFor()
        }
        await button(part,'Enlarge Design preview').click()
        await page.locator('.site-full').waitFor()
        await page.keyboard.press('Escape')
      }
      if(id==='brand-kits'){
        await button(part,'Iris').click()
        await part.getByText('Iris Studio').waitFor()
      }
      if(id==='pricing'){
        assert.equal(await button(part,'Start for free').count(),4)
        if(width===320)await part.getByText('EUR 12.34 / year').waitFor()
        await button(part,'Compare features').click()
        await part.getByRole('table').waitFor()
        await button(part,'Compare features').click()
      }
      if(id==='resources')await part.locator('summary').first().click()
      await shot(id)
      assert.ok(await page.locator('.launch').evaluate(s=>s.scrollWidth<=s.clientWidth+1))
    }
    assert.deepEqual(unexpected,[])
    await page.locator('#site-pricing [data-tier=max] button').click()
    await page.locator('.wel-card').waitFor()
    assert.equal(await page.locator('dialog.billing').count(),0)
    await button(page,'Back to website').click()
    await button(page,'Browse templates').click()
    await button(page,'Choose Coral Noir').click()
    await page.locator('.wel-choice').getByText('Coral Noir').waitFor()
    await page.locator('.wel-guest').click()
    await page.locator('.cg-card[aria-pressed=true]').filter({hasText:'Coral Noir'}).waitFor()
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log('Public navigation, preview tools, display-only prices and selected-template handoff passed.')
}finally{await browser.close()}
