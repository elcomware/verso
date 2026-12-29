import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/stage-film'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1600,height:984},colorScheme:'dark'})
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
page.setDefaultTimeout(45000)
const el=s=>page.locator(s)
const button=name=>page.getByRole('button',{name,exact:true}).first()
const shot=async n=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(1800);await page.screenshot({path:out+'/'+n+'.png',animations:'disabled'})}
try{
  await page.goto(url+'/#videos')
  await el('[data-template=beam]').click()
  await el('.cg-shot select').selectOption('1')
  await shot('gallery')
  await button('Open a copy').click()
  await el('.pm-sound').nth(4).waitFor()
  assert.equal(await el('.pm-clip').count(),28)
  assert.equal(await el('.pm-ruler').getAttribute('aria-valuemax'),'7200')
  await shot('intro')
  await el('.pm-clip').nth(3).click()
  await openVideoGroups(page,'3D stage')
  const panel=el('.stage3d-controls')
  await panel.getByRole('combobox',{name:'Camera',exact:true}).selectOption('pair')
  await panel.getByRole('combobox',{name:'Camera move',exact:true}).selectOption('orbit')
  await panel.getByRole('combobox',{name:'Pip',exact:true}).selectOption('wave')
  await shot('stage')
  await saveLocal(page,false)
  await page.reload()
  await el('.pm-sound').nth(4).waitFor()
  await el('.pm-clip').nth(3).click()
  await openVideoGroups(page,'3D stage')
  assert.equal(await panel.getByRole('combobox',{name:'Camera',exact:true}).inputValue(),'pair')
  assert.equal(await panel.getByRole('combobox',{name:'Pip',exact:true}).inputValue(),'wave')
  await el('.pm-clip').last().click()
  await shot('credits')
  await button('Export').click()
  await el('.video-check strong').waitFor()
  await shot('export')
  assert.ok(await button('Save MP4').isEnabled())
  assert.deepEqual(errors,[])
  console.log('Stage movements, camera edits, five tracks, reload and export preflight verified')
} catch(error) {
  await shot('failure')
  console.log((await el('body').innerText()).slice(-400))
  throw error
} finally{await browser.close()}
