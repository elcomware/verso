import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'

const out=process.env.STUDIO_RESULTS||'test-results/illustrated-cast'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--disable-webgl']})
const page=await browser.newPage({viewport:{width:1366,height:768},locale:'en-GB',colorScheme:'light'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(14000)
const click=(name,root=page)=>root.getByRole('button',{name,exact:true}).first().click()
const stage=page.locator('.stage3d-controls')
const select=name=>stage.getByRole('combobox',{name,exact:true})
async function shot(name){
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(600)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
}
try{
  await page.route('**/api/billing**',r=>r.fulfill({json:{tier:'free',configured:true,sandbox:true,activated:false}}))
  await page.goto(url+'/#videos')
  await click('Blank video',page.locator('.new-title'))
  await page.locator('.sv-modes [data-stage="video"]').click()
  await page.locator('.vm-modes [data-mode="animate"]').click()
  await shot('start')
  await click('2D character',page.locator('.pm-start-scene'))
  await stage.waitFor()
  assert.equal(await select('Character 1').inputValue(),'maya')
  assert.equal(await select('Setting').count(),0)
  assert.equal(await select('Character 1').locator('option[value=robot]').count(),0)
  await stage.getByLabel(/Quick direction/).selectOption('greet')
  const head=page.getByRole('slider',{name:'Timeline playhead'})
  await head.press('PageUp')
  await shot('wave')
  await select('Character 2').selectOption('leo')
  await select('Time of day').selectOption('sunset')
  await stage.getByLabel(/Quick direction/).selectOption('celebrate')
  await select('Camera').selectOption('pair')
  await select('Lip sync').selectOption('pip')
  await shot('two')
  await saveLocal(page,false)
  const [row]=await (await page.request.get(url+'/api/projects')).json()
  const film=await (await page.request.get(url+'/api/projects/'+row.id)).json()
  assert.equal(film.pages.length,1)
  const cast=film.pages[0].timing.stage
  assert.equal(cast.setting,'illustrated')
  assert.equal(cast.speaker,'pip')
  assert.equal(cast.pip,'cheer')
  assert.equal(cast.noriModel,'leo')
  await page.reload()
  await page.locator('.pm-root[data-video-mode="animate"]').waitFor()
  await click('2D character',page.locator('.lm-actions'))
  await stage.waitFor()
  assert.equal(await select('Time of day').inputValue(),'sunset')
  await click('Remove characters',page.locator('.pm-options'))
  await page.locator('.pm-start-scene').waitFor()
  await click('Undo')
  await page.locator('.lm-actions').waitFor()
  assert.deepEqual(errors,[])
  console.log('Free 2D cast, gesture presets, camera, save, reload and undo passed without WebGL')
}catch(e){await shot('failed');console.log(errors);throw e}
finally{await browser.close()}
