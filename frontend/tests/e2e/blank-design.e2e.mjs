import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { saveLocal } from '../helpers/save-local.mjs'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
      colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const button=name=>page.getByRole('button',{name,exact:true}).first()
    const tool=name=>page.locator('.sv-tools').getByTitle(name,{exact:true}).first()
    const board=page.locator('.pe-board')
    await page.goto(root+'/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format=posters]').click()
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),
      page.locator('.new-title').getByRole('button',{name:'Blank poster'}).click(),
    ])
    assert.ok(response.ok(),await response.text())
    const {id}=await response.json()
    const read=async()=> (await page.request.get(root+'/api/projects/'+id)).json()
    await board.locator('canvas').first().waitFor()
    const background=page.locator('.pe-inspect [data-setting=Background] .pe-summary')
    await background.waitFor()
    await page.locator('.ss-page-list[data-cards=true] img[data-rendered]').waitFor()
    await page.locator('.sv-rulers').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    await page.mouse.move(1,1)
    assert.equal(await board.locator('.hit.picked,.grip-frame').count(),0)
    await page.screenshot({path:out+'/blank-'+theme+'.png',animations:'disabled'})
    console.log(theme,'blank')
    const inspect=page.locator('.pe-inspect.design-page')
    const check=name=>inspect.getByRole('checkbox',{name,exact:true})
    await check('Show safe area').check()
    await board.locator('.safe-guide').waitFor()
    await check('Show safe area').uncheck()
    await inspect.locator('[data-setting=Guides] .pe-summary').click()
    await check('Show rulers').uncheck()
    await page.locator('.sv-rulers').waitFor({state:'hidden'})
    await check('Show rulers').check()
    await check('Show grid').check()
    await board.locator('.sv-grid').waitFor()
    await check('Show grid').uncheck()
    await inspect.locator('[data-setting=Accessibility] .pe-summary').click()
    await inspect.getByLabel('Image description',{exact:true}).fill('A chair on the coastline')
    if(await background.getAttribute('aria-expanded')!=='true')await background.click()
    await button('Choose background').click()
    const color=page.getByLabel('Page colour hex')
    await color.fill('#CADAEE')
    await color.press('Enter')
    await tool('Text').click()
    await board.locator('.hit.picked').waitFor()
    await page.keyboard.insertText('Coastline')
    await page.keyboard.press('Control+Enter')
    await page.locator('.sv-tools [data-gallery=elements]').first().click()
    await page.locator('.pe-layers .ve-grid button').first().click()
    await tool('Media').click()
    const chair=fileURLToPath(new URL('../../../assets/builtin/images/photographs/chair.jpg',import.meta.url))
    await page.locator('.object-panel input[type=file]').setInputFiles(chair)
    await board.locator('.hit.picked[aria-label=Image]').waitFor()
    await tool('Draw').click()
    const surface=page.locator('.canvas-pen')
    await surface.waitFor()
    const bounds=await surface.boundingBox()
    await page.mouse.move(bounds.x+50,bounds.y+50)
    await page.mouse.down()
    await page.mouse.move(bounds.x+170,bounds.y+90,{steps:16})
    await page.mouse.move(bounds.x+270,bounds.y+50,{steps:16})
    await page.mouse.up()
    await surface.waitFor({state:'hidden'})
    await saveLocal(page)
    const saved=await read()
    const pg=saved.pages[0]
    assert.equal(pg.fill.toUpperCase(),'#CADAEE')
    assert.equal(pg.en.alt,'A chair on the coastline')
    for(const kind of ['text','element','image','line'])assert.ok(pg.layers.some(l=>l.kind===kind),kind)
    assert.ok(pg.layers.some(l=>l.kind==='text'&&l.en?.includes('Coastline')))
    await page.reload()
    await board.locator('[data-layer="'+pg.layers.at(-1).id+'"]').waitFor()
    assert.deepEqual((await read()).pages,saved.pages)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
