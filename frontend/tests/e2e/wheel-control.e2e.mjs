import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/wheel-control'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-GB'})
page.setDefaultTimeout(20000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const inspector=page.locator('.pm-options')
const controls=inspector.locator('details.pm-wheel')
const button=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
const slider=name=>controls.getByRole('slider',{name,exact:true})
const diagram=controls.getByRole('combobox',{name:'Diagram',exact:true})
const save=async()=>{
  await saveLocal(page,false)
  const [project]=await (await page.request.get(url+'/api/projects')).json()
  const {pages}=await (await page.request.get(url+'/api/projects/'+project.id)).json()
  return pages.map(g=>g.timing?.wheel)
}
try{
  await page.goto(url+'/#videos')
  await button('Blank video',page.locator('.new-title')).click()
  await page.locator('.sv-modes [data-stage="video"]').click()
  await button('Video settings',inspector).click()
  await openVideoGroups(page,'Maths wheel')
  await button('Add wheel',controls).click()
  assert.equal(await diagram.inputValue(),'ride')
  assert.equal(await diagram.locator('option').count(),12)
  await slider('Radius').press('ArrowRight')
  await slider('Turns').press('ArrowRight')
  const first={view:'ride',radius:31,turns:1.125}
  assert.deepEqual(await save(),[first])
  await button('Duplicate clip').click()
  await page.locator('.pm-clip').nth(1).waitFor()
  await button('Edit maths wheel',inspector).click()
  await diagram.selectOption('ratio')
  await slider('Radius').press('ArrowRight')
  assert.equal(await slider('Turns').count(),0)
  await button('Use this radius for all wheels',controls).click()
  const second={view:'ratio',radius:32,turns:1}
  assert.deepEqual(await save(),[{...first,radius:32},second])
  await page.reload()
  await page.locator('.pm-clip').nth(1).click()
  await button('Edit maths wheel',inspector).click()
  assert.equal(await diagram.inputValue(),'ratio')
  assert.equal(await slider('Radius').inputValue(),'32')
  await page.screenshot({path:out+'/wheel.png'})
  await button('Remove wheel',controls).click()
  assert.deepEqual(await save(),[{...first,radius:32},undefined])
  assert.deepEqual(errors,[])
  console.log('Maths wheel creation, per-scene edits, bulk radius, reload and removal passed')
}catch(error){
  await page.screenshot({path:out+'/failure.png'})
  throw error
}finally{await browser.close()}
