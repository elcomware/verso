// Offline wizard. Run on an isolated editor and allow only loopback traffic.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/wizard'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250))})
page.setDefaultTimeout(6000)
await page.route('**/*',r=>{
  const url=r.request().url()
  if(/^https?:/.test(url)&&(!url.startsWith(base+'/')||/\/api\/(media\/generation|media\/search|jobs$)/.test(url)&&r.request().method()==='POST')){
    errors.push(new URL(url).pathname)
    return r.abort()
  }
  return r.continue()
})
const loc=s=>page.locator(s)
const modal=loc('.cw-shell')
const button=(name,within=modal)=>within.getByRole('button',{name,exact:true})
const click=(name,within)=>button(name,within).click()
const field=name=>modal.locator('.cw-content').getByLabel(name,{exact:true})
const shot=async n=>{
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(d=>requestAnimationFrame(()=>requestAnimationFrame(d)))})
  await page.screenshot({path:out+'/'+n+'.png',animations:'disabled',caret:'hide'})
}
const wizard=async()=>{await page.goto(base+'/#create');await click('Content wizard',page);await modal.waitFor()}
const api=async path=>(await page.request.get(base+'/api/projects'+path)).json()
try {
  for (const lang of ['en','fr']){
    await page.setViewportSize({width:1380,height:880})
    await page.goto(base+'/#create')
    await page.evaluate(()=>localStorage.clear())
    await page.reload()
    await wizard()
    await modal.getByLabel('Writing language').selectOption(lang)
    const fr=lang==='fr'
    await field('Topic or idea').fill(fr?'Inscriptions scolaires':'School admissions')
    await modal.getByLabel('Audience').fill(fr?'Familles':'Parents')
    await click('Choose formats')
    await modal.getByLabel('Tone').selectOption('formal')
    await click('Suggest a closing line')
    const option=modal.locator('.cw-actions .cw-options button').first()
    await option.waitFor()
    await modal.locator('.cw-actions').evaluate(el=>el.scrollIntoView({block:'center'}))
    assert.match(await option.innerText(),fr?/Veuillez .*votre dossier/:/Please .*your application/)
    await shot(lang+'-reader')
    await modal.getByLabel('Tone').selectOption('direct')
    assert.equal(await option.count(),0)
    await field('Post').check()
    await field('Carousel').check()
    await click('Find a headline')
    await modal.locator('.cw-options button').first().click()
    await click('Create drafts')
    await click('Post',loc('.cw-strip'))
    const body=field('Paragraph 1')
    const original=fr?'Les nouvelles demandes est prêt. Les parents reçoit les documents.':
      'The school send the form. Each family need an example. They can checks the list.'
    await body.fill(original)
    const box=modal.locator('.cw-agreement').first()
    await box.scrollIntoViewIfNeeded()
    await box.getByText('1 / 3').waitFor()
    await shot(lang+'-grammar')
    await click('Next suggestion',box)
    await box.getByText('2 / 3').waitFor()
    await shot(lang+'-form')
    await click('Keep original',box)
    assert.equal(await body.inputValue(),original)
    await field('Writing suggestions').uncheck()
    assert.equal(await modal.locator('.cw-agreement').count(),0)
    await field('Writing suggestions').check()
    await click(fr?'Replace “est” with “sont”':'Replace “send” with “sends”',box)
    assert.equal(await body.inputValue(),fr?original.replace('est','sont'):original.replace('send','sends'))
    await modal.getByTitle('Undo draft change').click()
    assert.equal(await body.inputValue(),original)
    await page.setViewportSize({width:375,height:765})
    await box.scrollIntoViewIfNeeded()
    await shot(lang+'-narrow')
    assert.ok(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    await page.setViewportSize({width:1380,height:880})
    await click('Review',loc('.cw-bottom'))
    const caption=field('Accompanying text')
    const sample=fr?'La famille ont le dossier.':'They has the form.'
    await caption.fill(sample)
    await box.scrollIntoViewIfNeeded()
    await shot(lang+'-caption')
    await click(fr?'Replace “ont” with “a”':'Replace “has” with “have”',box)
    assert.equal(await caption.inputValue(),fr?'La famille a le dossier.':'They have the form.')
    await click('Undo caption correction')
    assert.equal(await caption.inputValue(),sample)
    await caption.focus()
    await page.keyboard.press('F7')
    const panel=loc('.vs-spelling-panel')
    await panel.locator('.vs-grammar').waitFor()
    await panel.getByText(/No spelling/).waitFor()
    await shot(lang+'-f7')
    await click(fr?'ont → a':'has → have',panel)
    assert.equal(await caption.inputValue(),fr?'La famille a le dossier.':'They have the form.')
    await click('Carousel',loc('.cw-strip'))
    const message=fr?'Faites glisser vers la gauche pour continuer.':'Swipe left to continue.'
    await modal.getByLabel('Destination').selectOption('LinkedIn')
    await caption.fill(message)
    await modal.locator('[data-rule$=carousel-direction]').waitFor()
    await shot(lang+'-destination')
    for(const width of [1380,768,390,320]){
      await page.setViewportSize({width,height:width>390?880:700})
      await box.evaluate(el=>el.scrollIntoView({block:'center'}))
      assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&
        [...el.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1)),lang+width)
      if(width===390)await shot(lang+'-destination-phone')
    }
    await page.setViewportSize({width:1380,height:880})
    await modal.getByLabel('Destination').selectOption('Instagram')
    assert.equal(await modal.locator('[data-rule$=carousel-direction]').count(),0)
    assert.equal(await caption.inputValue(),message)
  }
  assert.deepEqual(errors,[])
  console.log('Bilingual review, individual suggestions, correction, locking, undo, opt-out and F7 verified.')
} finally { await browser.close() }
