import { editorialProofs } from '../helpers/editorial-proofs.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { profileKeys } from '../../src/adapters/profileKeys.ts'

const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/industry-library'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1480,height:980},colorScheme:'light'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(12000)
const at=s=>page.locator(s)
const btn=name=>page.getByRole('button',{name,exact:true}).first()
const choose=(name,value)=>page.getByRole('combobox',{name,exact:true}).selectOption(value)
const cards=at('.il-card')
async function shot(name){
  await page.mouse.move(1,1)
  await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].filter(i=>i.closest('.il-card,.pk-display')).map(i=>i.decode()))
  })
  await page.waitForTimeout(350)
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
}
async function plan(name){
  await page.goto(base+'/#packs')
  await at('.show-plans').click()
  await btn('Preview '+name).click()
  await page.getByTitle('Close plan').click()
  await page.goto(base+'/#create')
  await btn('Industries').click()
  await cards.first().waitFor()
}
try{
  await plan('Free')
  await cards.filter({has:at('svg')}).first().click()
  await at('.pk-edition canvas[data-rendered]').waitFor()
  assert.equal(await btn('Open a copy').count(),0)
  await btn('Close').click()
  await at('.il-tools input').check()
  assert.equal(await cards.count(),5)
  await plan('Ultimate')
  await at('.il-photo img').nth(7).waitFor()
  await shot('library')
  const titles=await cards.allInnerTexts()
  await btn('More industries').click()
  titles.push(...await cards.allInnerTexts())
  assert.equal(new Set(titles).size,15)
  await shot('more')
  const search=at('.sv-gallery-bar input').first()
  await search.fill('xxxxx')
  await btn('Reset filters').click()
  await search.fill('Hôtels')
  await cards.filter({hasText:'Hotels & resorts'}).click()
  await at('.pk-edition canvas[data-rendered]').waitFor()
  await shot('photo')
  const sample=async key=>{
    await choose('Resource',key)
    if(key==='article'||key==='book')await at('.pk-edition img').waitFor()
    else if(key==='video')await at('.pk-playback').waitFor()
    else await at('.pk-edition canvas[data-rendered]').waitFor()
    await shot(key)
  }
  for(const key of ['type','steps','sequence','diagram','campaign','pattern','artwork','article','book'])await sample(key)
  await choose('Cover','spread')
  await shot('spread')
  await choose('Cover','back')
  await shot('back')
  await sample('video')
  await btn('Play preview').click()
  await page.waitForFunction(()=>Number(document.querySelector('.pk-playback input')?.value)>.25)
  await btn('Pause preview').click()
  await btn('Open a copy').click()
  await at('.pm-root').waitFor()
  await shot('timeline')
  await page.goto(base+'/#create')
  await page.evaluate(key=>localStorage.setItem(key,'fr'),profileKeys.language)
  await page.emulateMedia({colorScheme:'dark'})
  await page.reload()
  await btn('Secteurs').click()
  for(const [width,height] of [[320,680],[390,844],[768,1024],[1280,800],[1920,1080]]){
    await page.setViewportSize({width,height})
    await cards.first().waitFor()
    await shot('fr-'+width)
    const overflow=await at('.il-library,.il-card,.il-tools,.sv-library-switch,.sh-find').evaluateAll(nodes=>
      nodes.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.scrollWidth,n.clientWidth]))
    assert.deepEqual(overflow,[],String(width)+' '+JSON.stringify(overflow))
  }
  await editorialProofs(page,out)
  assert.deepEqual(errors,[])
  console.log('15 industries, plan filters, bilingual search, 11 resources, video copy and 5 viewports passed.')
}catch(error){
  await page.screenshot({path:out+'/failure.png'})
  throw error
}finally{await browser.close()}
