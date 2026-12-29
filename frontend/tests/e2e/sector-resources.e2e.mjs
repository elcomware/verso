// Check both preview-only and writable starter resources using a disposable profile.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const app='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1280,height:800}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(9000)
const click=name=>page.getByRole('button',{name,exact:true}).first().click()
const choose=(name,value)=>page.getByRole("combobox",{name,exact:true}).selectOption(value)
const ready=()=>page.locator('.pk-edition canvas[data-rendered]').waitFor()
const enter=async name=>{
  await page.goto(app+'/#packs')
  await click('Preview '+name)
  await click('Resources')
  await ready()
}
try{
  await page.goto(app+'/#packs')
  await page.locator('.show-plans').click()
  await click('Preview Free')
  await page.getByTitle('Close plan').click()
  await enter('Hotel essentials')
  assert.equal(await page.getByRole('button',{name:'Open a copy'}).count(),0)
  await click('Close')
  await page.locator('.show-plans').click()
  await click('Preview Ultimate')
  await page.getByTitle('Close plan').click()
  await enter('Studio collection')
  for(const [width,height] of [[320,680],[390,844],[768,1024],[1280,800],[1920,1080]]){
    await page.setViewportSize({width,height})
    for(const k of ['post','steps','diagram','sequence']){
      await choose('Resource',k)
      await ready()
      if(k==='sequence'){await choose('Page','2');await ready()}
      const overflow=await page.locator('dialog[open],.pk-detail,.pk-resources').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className))
      assert.deepEqual(overflow,[],String(width)+' '+k+JSON.stringify(overflow))
    }
  }
  await choose('Resource','post')
  for(const f of ['square','wide','landscape','pin','story','cover','portrait']){
    await choose('Canvas size',f)
    await ready()
  }
  await choose('Photograph','a')
  await choose('Palette','dark')
  await choose('Language','fr')
  await ready()
  await click('Open a copy')
  await page.locator('.pk-detail').waitFor({state:'detached'})
  for(const [k,name,lang] of [['book','Campus life','fr'],['article','Field report','en']]){
    await page.reload()
    await enter(name)
    await choose('Language',lang)
    await choose('Resource',k)
    const preview=page.locator('.pk-edition article h2')
    const title=await preview.innerText()
    assert.ok(title.length>4)
    await click('Open a copy')
    await page.locator('dialog.studio-articles .ab-field').first().waitFor()
    assert.ok(await page.locator('dialog.studio-articles').evaluate((d,s)=>d.innerText.includes(s)||[...d.querySelectorAll('input')].some(i=>i.value===s),title),title)
  }
  assert.deepEqual(errors,[])
  console.log('Subscriber and preview modes, 5 viewports, 7 presets, graphic copy and two editorial imports passed.')
}finally{await browser.close()}
