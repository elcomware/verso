// Exercise a native option, a pointer action and an inherited hand restriction.
// Local billing fixtures only. No live account or checkout is involved.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
try{
  for(const tier of ['free','mini','max','ultimate']){
    const page=await browser.newPage({viewport:{width:1366,height:814},hasTouch:true,locale:'en-GB'})
    page.setDefaultTimeout(9500)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/api/billing**',r=>r.fulfill({json:{
      tier,configured:true,sandbox:true,activated:tier!=='free',
    }}))
    const button=name=>page.getByRole('button',{name,exact:true}).first()
    const plan=page.locator('dialog.sv-plan-lock')
    async function locked(){
      await plan.waitFor()
      assert.match(await plan.locator('#locked-reason').innerText(),/Ultimate/)
      await plan.getByRole('button',{name:'View plans'}).waitFor()
      await plan.getByRole('button',{name:'Go back'}).click()
      await plan.waitFor({state:'detached'})
    }
    await page.goto(url+'/#videos')
    await page.locator('.new-title').getByRole('button',{name:'Blank video',exact:true}).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    const paid=tier==='ultimate'
    const draw=button('Draw an illustration')
    await draw.waitFor()
    assert.equal(await draw.getAttribute('data-plan-locked')!==null,!paid)
    if(!paid){
      await draw.tap()
      await locked()
      assert.equal(await page.locator('.pm-draw-gallery').count(),0)
    }
    await button('Text settings').click()
    await openVideoGroups(page,'Text content')
    await page.getByLabel('Scene text',{exact:true}).fill('Drawing on '+tier)
    await button('Animate layers').click()
    await openVideoGroups(page,'Motion settings')
    await button('Animate object').click()
    const effect=page.getByRole('combobox',{name:'Effect',exact:true})
    await effect.waitFor()
    assert.equal(await effect.inputValue(),paid?'draw_trace':'fade')
    await effect.selectOption('rise')
    assert.equal(await effect.inputValue(),'rise')
    for(const mode of ['draw_trace','scribble_reveal','hand_place','hand_slide_in']){
      assert.equal(await effect.locator('option[value="'+mode+'"]').getAttribute('data-plan-locked')!==null,!paid)
      await effect.selectOption(mode)
      if(!paid)await locked()
      assert.equal(await effect.inputValue(),paid?mode:'rise')
    }
    if(paid){
      await effect.selectOption('draw_trace')
      await openVideoGroups(page,'Drawing hand')
      await button('Choose hand').click()
      await button('Stylus').click()
      assert.equal(await button('Stylus').getAttribute('aria-pressed'),'true')
    }
    await saveLocal(page)
    const rows=await (await page.request.get(url+'/api/projects')).json()
    const docs=await Promise.all(rows.map(async row=>(await page.request.get(url+'/api/projects/'+row.id)).json()))
    const matching=docs.find(p=>p.pages[0].en.title==='Drawing on '+tier)
    const saved=matching?.pages[0].layers.find(l=>l.field==='title')?.motion
    assert.equal(saved?.interactionType,paid?'draw_trace':'rise')
    assert.equal(saved.handAssetId,paid?'stylus':undefined)
    await page.close()
    console.log(tier,'motion option locks, ordinary effects and saved animation passed')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
