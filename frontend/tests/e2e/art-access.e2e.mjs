// Disposable private preview only. Exercise the app's four local plan simulations.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { profileKeys } from '../../src/adapters/profileKeys.ts'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
async function exercise(tier){
  const ultimate=tier==='Ultimate'
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-GB',serviceWorkers:'block'})
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(10000)
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
  await page.addInitScript(([k,value])=>sessionStorage.setItem(k,value),[profileKeys.previewPlan,tier.toLowerCase()])
  const loc=s=>page.locator(s)
  const button=(scope,name)=>scope.getByRole('button',{name,exact:true}).first()
  const notice=loc('dialog.sv-plan-lock[open]')
  const access=(key,root=page)=>root.locator('[data-access="'+key+'"]').first()
  async function locked(item,title,keyboard=false){
    await item.waitFor()
    assert.ok(await item.evaluate(el=>el.hasAttribute('data-plan-locked')),title+' lock icon')
    if(keyboard)await item.evaluate(el=>{(el.matches('button')?el:el.querySelector('button')??el).focus()}).then(()=>page.keyboard.press('Enter'))
    else await item.click()
    await notice.waitFor()
    assert.equal(await notice.locator('h2').innerText(),title)
    assert.ok((await notice.locator('header').innerText()).includes(tier))
    assert.match(await notice.locator('p').first().innerText(),/Ultimate/)
    assert.ok(await button(notice,'View plans').isVisible())
    await button(notice,'Go back').click()
    await notice.waitFor({state:'hidden'})
  }
  try{
    await page.goto(url+'/#videos')
    await loc('#active-plan').filter({hasText:tier}).waitFor()
    // Cards stay open for previewing. The plan guard covers opening a copy.
    const film=key=>loc('.cg-card[data-template="'+key+'"]')
    const copy=key=>access('template.'+key,loc('.cg-selected'))
    await film('doodle').click()
    if(ultimate){
      await button(loc('.cg-selected'),'Open a copy').click()
      await loc('.pm-root').waitFor()
    }else{
      await locked(copy('doodle'),'Doodle animation',true)
      await film('moon').click()
      await locked(copy('moon'),'The Moon That Almost Missed Class')
      assert.equal(await loc('.pm-root').count(),0)
    }
    await page.goto(url+'/#posters')
    await button(loc('.new-title'),'Blank poster').click()
    await loc('.sv-modes [data-stage=design]').click()
    const tools=loc('.sv-band'), gallery=loc('.sv-gallery')
    await button(tools,'Shapes').click()
    await access('shape.box',gallery).click()
    await gallery.waitFor({state:'hidden'})
    await button(tools,'Elements').click()
    const search=gallery.getByLabel('Search elements')
    await search.fill('Crater moon')
    const art=access('object.232',gallery)
    if(ultimate)await art.click()
    else{
      await locked(art,'Crater moon')
      assert.equal(await search.inputValue(),'Crater moon')
      await search.fill('Engraved leaf')
      await locked(access('object.191',gallery),'Engraved leaf',true)
      await search.fill('Brackets')
      await access('object.2',gallery).click()
    }
    const inspector=loc('.vf-source')
    await inspector.locator('.vf-current').waitFor()
    const expected=ultimate?'Crater moon':'Brackets'
    assert.equal(await inspector.locator('.vf-current b').innerText(),expected)
    if(!ultimate){
      await inspector.getByLabel('Find replacement').fill('Crater moon')
      await locked(access('object.232',inspector),'Crater moon')
      assert.equal(await inspector.locator('.vf-current b').innerText(),expected)
    }
    assert.deepEqual(errors,[])
    console.log(tier,'graphics, replacements and doodle templates passed')
  }catch(e){
    console.error(tier,page.url(),(await loc('body').innerText()).slice(-530))
    throw e
  }finally{await page.close()}
}
try{for(const tier of ['Free','Mini','Max','Ultimate'])await exercise(tier)}
finally{await browser.close()}
