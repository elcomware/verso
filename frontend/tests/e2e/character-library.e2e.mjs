import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'

const out=process.env.STUDIO_RESULTS||'test-results/character-library'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
const desktop={width:1440,height:900}
const page=await browser.newPage({viewport:desktop,locale:'en-GB',colorScheme:'light'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(18000)
const inspector=page.locator('.pm-options')
const stage=inspector.locator('.stage3d-controls')
const maker=page.locator('.ch-maker')
const cards=maker.locator('.ch-card')
const name=maker.getByRole('textbox',{name:'Character name'})
const ruler=page.getByRole('slider',{name:'Timeline playhead'})
const clips=page.locator('.pm-clip')
const button=(label,root=page)=>root.getByRole('button',{name:label,exact:true}).first()
const click=(label,root)=>button(label,root).click()
const tab=label=>click(label,maker.locator('.ch-tabs'))
const select=label=>stage.getByRole('combobox',{name:label,exact:true})
const tom={name:'Tom',hair:'curls',hairColor:'chestnut',eyes:'round',brows:'straight',nose:'broad',
  mouth:'teeth',top:'hoodie',bottom:'slacks',shoes:'boots'}
const amina={...tom,name:'Amina',earrings:'gold',hair:'bob',hairColor:'ink',eyes:'almond',brows:'arched',
  mouth:'smile',top:'dress',shoes:'flats'}

async function shot(file){
  await page.mouse.move(3,3)
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(650)
  await page.screenshot({path:out+'/'+file+'.png',animations:'disabled'})
}
async function option(group,value){
  const choice=button(value,maker.getByRole('group',{name:group,exact:true}))
  await choice.click()
  assert.equal(await choice.getAttribute('aria-pressed'),'true')
}
async function gallery(count){
  await inspector.locator('button.ch-library').click()
  await maker.waitFor()
  await cards.nth(count-1).waitFor()
  assert.equal(await cards.count(),count)
  // A label alone isn't enough. Every starter and saved portrait must draw.
  await page.waitForFunction(()=>[...document.querySelectorAll('.ch-card canvas,.ch-canvas canvas')].every(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    return pixels.some((n,i)=>i%4===3&&n>0)
  }))
  assert.equal(await cards.locator('canvas').count(),count)
}
async function saveCharacter(label,slot){
  await click('Save and use',maker)
  await maker.waitFor({state:'hidden'})
  assert.equal(await select('Character '+slot).locator('option:checked').textContent(),label)
}
let project
async function saved(){
  await saveLocal(page,false)
  if(!project){
    const [row]=await (await page.request.get(url+'/api/projects')).json()
    project=url+'/api/projects/'+row.id
  }
  const response=await page.request.get(project)
  assert.ok(response.ok())
  return response.json()
}
function checkCast(doc,index,slot,look,skin,outfit){
  const scene=doc.pages[index].timing.stage
  const person=doc.characters.find(c=>c.look.name===look.name)
  assert.ok(person,'The project should carry '+look.name)
  assert.deepEqual(person.look,look)
  assert.equal(person.skin,skin)
  assert.equal(person.outfit,outfit)
  assert.deepEqual(scene[slot+'Look'],person.look)
  assert.equal(scene[slot+'Skin'],skin)
  assert.equal(scene[slot+'Outfit'],outfit)
  assert.equal(scene[slot+'Model'],person.model)
}
try{
  await page.goto(url+'/#videos')
  await click('Blank video',page.locator('.new-title'))
  await page.locator('.sv-modes [data-stage="video"]').click()
  await page.locator('.vm-modes [data-mode="animate"]').click()
  await click('2D character',page.locator('.pm-start-scene'))
  await stage.waitFor()
  await gallery(6)
  assert.deepEqual(await cards.locator('strong').allTextContents(),['Maya','Leo','Nadia','Kofi','Elise','Sam'])
  await shot('01-gallery')
  await click('Build your own character',maker)
  assert.ok(await maker.getByRole('checkbox',{name:'Preview the blank face'}).isChecked())
  await name.fill(tom.name)
  await option('Skin tone','Warm')
  await shot('02-blank')
  await click('Choose hair',maker)
  await option('Hairstyle','Curls')
  await option('Hair colour','Chestnut')
  await shot('03-hair')
  await tab('Face')
  await option('Eyes','Round')
  await option('Eyebrows','Straight')
  await option('Nose','Broad')
  await option('Mouth','Show teeth')
  assert.ok(!(await maker.getByRole('checkbox',{name:'Gold earrings'}).isChecked()))
  await button('Full body',maker).waitFor()
  await shot('04-face')
  await tab('Clothing')
  await option('Top','Hoodie')
  await option('Clothing colour','Coral')
  await option('Bottoms','Trousers')
  await option('Shoes','Boots')
  await shot('05-outfit')
  await click('Try a wave',maker)
  await button('Pause',maker).waitFor()
  await shot('06-wave')
  await click('Pause',maker)
  await page.setViewportSize({width:390,height:844})
  await tab('Hair')
  assert.ok(await maker.evaluate(el=>el.closest('dialog').scrollWidth<=el.closest('dialog').clientWidth+1))
  await shot('07-phone')
  await page.setViewportSize(desktop)
  await saveCharacter(tom.name,1)
  const first=await saved()
  assert.equal(first.characters.length,1)
  assert.equal(first.pages[0].timing.stage.setting,'illustrated')
  checkCast(first,0,'pip',tom,'warm','coral')

  await gallery(7)
  await click('Character 2',maker)
  await click(tom.name,maker)
  await click('Customise',maker)
  assert.equal(await name.inputValue(),tom.name)
  await name.fill(amina.name)
  await option('Skin tone','Deep')
  await tab('Hair')
  await option('Hairstyle','Bob')
  await option('Hair colour','Black')
  await tab('Face')
  await option('Eyes','Almond')
  await option('Eyebrows','Arched')
  await option('Mouth','Smile')
  await maker.getByRole('checkbox',{name:'Gold earrings'}).check()
  await tab('Clothing')
  await option('Top','Dress')
  await option('Clothing colour','Teal')
  await option('Shoes','Flats')
  await saveCharacter(amina.name,2)
  await select('Time of day').selectOption('sunset')
  await stage.getByLabel(/Quick direction/).selectOption('celebrate')
  await select('Camera').selectOption('pair')
  await ruler.press('PageUp')
  await shot('08-together')
  const pair=await saved()
  assert.equal(pair.pages.length,1)
  assert.equal(pair.characters.length,2)
  checkCast(pair,0,'pip',tom,'warm','coral')
  checkCast(pair,0,'nori',amina,'deep','teal')

  // This isolated browser starts empty. Discard only the device shelf it
  // just created so a successful reload requires portable project data.
  await page.evaluate(()=>{
    for(const key of Object.keys(localStorage))if(key.endsWith('.characters.v1'))localStorage.removeItem(key)
  })
  await page.reload()
  await page.locator('.pm-root[data-video-mode="animate"]').waitFor()
  await click('2D character',page.locator('.lm-actions'))
  await stage.waitFor()
  assert.equal(await select('Character 1').locator('option:checked').textContent(),tom.name)
  assert.equal(await select('Character 2').locator('option:checked').textContent(),amina.name)
  await gallery(8)
  await maker.getByText('My characters',{exact:true}).waitFor()
  await click(amina.name,maker)
  await shot('09-saved-gallery')
  await page.keyboard.press('Escape')
  await maker.waitFor({state:'hidden'})

  await page.locator('.vm-modes [data-mode="3d"]').click()
  await page.locator('.pv-device:not([data-state="checking"])').waitFor()
  await click('New scene')
  await clips.nth(1).waitFor()
  await click('Solo presenter',inspector)
  await stage.waitFor()
  await gallery(8)
  await click(tom.name,maker)
  await shot('10-3d-preview')
  await click('Use '+tom.name,maker)
  await maker.waitFor({state:'hidden'})
  await stage.getByLabel(/Quick direction/).selectOption('greet')
  await ruler.press('PageUp')
  await shot('11-3d-scene')
  const final=await saved()
  assert.equal(final.pages.length,2)
  assert.equal(final.characters.length,2)
  assert.deepEqual(final.pages[0].timing.stage,pair.pages[0].timing.stage)
  assert.equal(final.pages[1].timing.stage.setting,'studio')
  assert.equal(final.pages[1].timing.stage.pip,'wave')
  checkCast(final,1,'pip',tom,'warm','coral')
  assert.deepEqual(errors,[])
  console.log('Character gallery, building, named variants, portable reload and reuse in 2D and 3D passed')
}catch(error){
  await shot('failed')
  console.error(errors)
  throw error
}finally{await browser.close()}
