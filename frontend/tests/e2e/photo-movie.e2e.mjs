import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { saveLocal } from '../helpers/save-local.mjs'

const out=process.env.STUDIO_RESULTS||'test-results/photo-movie'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const desktop={width:1440,height:900}
const phone={width:390,height:844}
const page=await browser.newPage({viewport:desktop,colorScheme:'dark',locale:'en-GB'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(15000)
const button=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
const story=page.locator('.ps-story')
const strip=story.locator('.ps-strip button')
const clips=page.locator('.pm-clip')
const ruler=page.getByRole('slider',{name:'Timeline playhead'})
const caption=story.getByRole('textbox',{name:'Caption'})
const fit=story.getByRole('checkbox',{name:'Keep the whole photo in view'})
const sample=name=>fileURLToPath(new URL('../../../assets/builtin/images/studio/'+name+'.jpg',import.meta.url))
async function shot(name){
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(450)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
}
async function checkFilm(){
  await clips.nth(4).waitFor()
  assert.deepEqual(await clips.locator('.pm-scene-title').allTextContents(),
    ['By the sea','A breath of wind','A little colour','One last ray of sun','Evening music'])
  assert.equal(await ruler.getAttribute('aria-valuemax'),'300')
}
try{
  await page.goto(url+'/#videos')
  await button('Blank video',page.locator('.new-title')).click()
  await page.locator('.sv-modes [data-stage="video"]').click()
  await button('Photo movie',page.locator('.pm-start-scene')).click()
  await button('Try sample photos',story).waitFor()
  await shot('01-start')
  await button('Try sample photos',story).click()
  await strip.nth(2).waitFor()
  assert.equal(await caption.inputValue(),'By the sea')
  await button('Preview · 12 s',story).click()
  await button('Stop preview · 12 s',story).waitFor()
  await shot('02-preview')
  await button('Stop preview · 12 s',story).click()

  // The same local picker can add a batch after the sample photos.
  const chooser=page.waitForEvent('filechooser')
  await button('Add photos',story).click()
  await (await chooser).setFiles([sample('petal'),sample('jazz')])
  await strip.nth(4).waitFor()
  assert.equal(await strip.nth(3).getAttribute('aria-pressed'),'true')
  await caption.fill('A little colour')
  await fit.check()
  await button('Move photo earlier',story).click()
  assert.equal(await strip.nth(2).getAttribute('aria-pressed'),'true')
  assert.ok(await fit.isChecked())
  await strip.nth(4).click()
  assert.equal(await caption.inputValue(),'')
  assert.ok(!(await fit.isChecked()))
  await caption.fill('Evening music')
  await story.getByLabel('Photo duration',{exact:true}).selectOption('2')
  await story.getByLabel('Camera movement',{exact:true}).selectOption('punch')
  await button('Preview · 10 s',story).waitFor()
  await strip.nth(1).click()
  await shot('03-edit')
  await page.setViewportSize(phone)
  await button('Create movie',story).waitFor()
  assert.ok(await story.evaluate(el=>el.closest('dialog').scrollWidth<=el.closest('dialog').clientWidth+1))
  await shot('04-mobile')
  await button('Create movie',story).click()
  await story.waitFor({state:'hidden'})
  await page.setViewportSize(desktop)
  await checkFilm()
  await saveLocal(page,false)
  const [row]=await (await page.request.get(url+'/api/projects')).json()
  const doc=await (await page.request.get(url+'/api/projects/'+row.id)).json()
  assert.equal(doc.pages.length,5,'The initial empty scene should be replaced')
  for(const [index,scene] of doc.pages.entries()){
    assert.equal(scene.duration,2)
    const image=scene.layers.find(l=>l.kind==='image')
    assert.ok(image.photo.startsWith('data:image/jpeg;base64,'))
    assert.ok(scene.layers.some(l=>l.kind==='text'&&l.field==='title'))
    assert.equal(!!scene.timing.dissolve,index>0)
    if(index===2){
      assert.equal(image.photoFit,'fit')
      assert.equal(scene.timing.effect,'Still')
      assert.equal(scene.timing.keys?.length||0,0)
    }else assert.deepEqual(scene.timing.keys.map(k=>k.scale),index%2?[116,100]:[100,116])
  }
  assert.equal(doc.pages[0].fr.title,'Au bord de la mer')
  assert.equal(doc.pages[2].en.title,'A little colour')
  assert.equal(doc.pages[4].en.title,'Evening music')
  await page.reload()
  await checkFilm()
  await ruler.press('Home')
  await button('Play').click()
  // Cross a cut. The playhead should advance to the second scene on its own.
  await page.waitForFunction(()=>Number(document.querySelector('.pm-ruler')?.getAttribute('aria-valuenow'))>=72)
  await button('Pause').click()
  await shot('05-timeline')
  await clips.nth(2).click()
  assert.equal(await clips.nth(2).getAttribute('aria-pressed'),'true')
  await page.setViewportSize(phone)
  await shot('06-mobile-timeline')
  assert.deepEqual(errors,[])
  console.log('Photo movie creation, local files, native scene settings, save, reload and playback passed')
}catch(error){
  await shot('failed')
  console.error(errors)
  throw error
}finally{await browser.close()}
