import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const dir=process.env.STUDIO_RESULTS||'test-results/carousel-editions'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1510,height:1030},serviceWorkers:'block'})
page.setDefaultTimeout(25000)
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
const ready=()=>page.locator('.pe-board canvas[width="1080"]').first().waitFor()
const click=(name,root=page)=>root.getByRole('button',{name,exact:true}).first().click()
async function shot(name) {
  await page.evaluate(async ()=>{
    await document.fonts.ready
    await Promise.all([...document.querySelectorAll('img')].filter(img=>img.getBoundingClientRect().top<innerHeight).map(img=>img.decode().catch(()=>{})))
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
  await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'})
}
async function openCopy(){
  const saved=page.waitForResponse(resp=>resp.request().method()==='PUT'&&resp.url().startsWith(base+'/api/projects/'))
  await click('Open a copy')
  const res=await saved
  assert.equal(res.ok(),true,await res.text())
  await ready()
  return (await res.json()).id
}
async function read(id) {
  return (await page.request.get(base+'/api/projects/'+id)).json()
}
try {
  await page.goto(base+'/#quick')
  await page.locator('.cg-card').filter({hasText:'Garden Grid'}).click()
  await click('Page 3',page.locator('.cg-slides'))
  await shot('gallery')
  const id=await openCopy()
  const doc=await read(id)
  assert.equal(doc.format,'portrait')
  assert.equal(doc.pages.length,5)
  assert.ok(doc.pages[2].layers.some(l=>l.libraryItem==='component.ticket'))
  await shot('garden')
  await page.keyboard.press('Control+/')
  const find=page.getByRole('dialog',{name:'Find a tool'})
  await find.getByRole('searchbox').fill('Creative library')
  await click('Creative library',find)
  const library=page.getByRole('dialog',{name:'Creative library'})
  const search=library.getByRole('searchbox')
  await search.fill('pennant')
  await library.getByTitle('Numbered pennant').click()
  await library.getByRole('spinbutton').fill('27')
  await shot('configure')
  await click('Insert',library)
  await library.waitFor({state:'hidden'})
  await saveLocal(page,false)
  const edited=await read(id)
  const parts=edited.pages[0].layers.filter(l=>l.libraryItem==='component.pennant')
  assert.equal(parts.length,2)
  assert.ok(parts[0].folderId&&parts[0].folderId===parts[1].folderId)
  assert.ok(parts.some(l=>l.kind==='text'&&l.en==='27'&&l.fr==='27'))
  await click('Undo')
  await saveLocal(page,false)
  assert.deepEqual((await read(id)).pages,doc.pages)

  await page.goto(base+'/#quick')
  await click('Design ideas')
  await page.getByRole('combobox',{name:'Layout',exact:true}).selectOption('signal')
  await page.locator('.vi-options button').nth(3).waitFor()
  await click('Edit text')
  const story=[
    ['Grow a reading club','Invite three friends. Bring one story.'],
    ['Choose a short story','Pick one you can read aloud in ten minutes.'],
    ['Meet in a circle','Try the shade under a tree or a quiet corner of the library.'],
    ['Share one line','Read your favourite line and tell the group why it stayed with you.'],
    ['Who picks next?','Pass the book to a new host before everyone leaves.'],
  ]
  await page.getByLabel('Series label',{exact:true}).fill('BOOK CLUB')
  for(const i of [1,2,3,4,0]){
    await click('Edit slide '+(i+1))
    await page.getByLabel('Headline',{exact:true}).fill(story[i][0])
    await page.getByLabel('Body text',{exact:true}).fill(story[i][1])
  }
  await shot('text')
  await page.setViewportSize({width:390,height:842})
  await shot('phone')
  assert.ok(await page.locator('.vi-copy').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await page.setViewportSize({width:1510,height:1030})
  await click('Apply to all layouts')
  await page.getByText('Grow a reading club',{exact:true}).first().waitFor()
  await page.locator('.vi-options canvas[data-rendered]').nth(3).waitFor()
  await page.locator('.vi-options button').nth(2).click()
  await shot('remix')
  const remixed=await read(await openCopy())
  assert.deepEqual(remixed.pages.map(p=>[p.en.title,p.en.body]),story)
  assert.ok(remixed.pages.every(p=>p.en.label==='BOOK CLUB'))
  assert.ok(remixed.pages[0].layers.some(l=>l.libraryItem==='component.ticket'))
  await page.reload()
  await ready()
  const ticket=remixed.pages[0].layers.find(l=>l.libraryItem==='component.ticket')
  await page.locator('.pe-board [data-layer="'+ticket.id+'"]').first().waitFor({state:'attached'})
  await shot('canvas')
  assert.deepEqual(errors,[])
  console.log('Garden Grid, insertion, independent number, undo, cross-layout copy and editable remix passed.')
} catch (e) {
  await shot('failure').catch(()=>{})
  throw e
} finally {
  await browser.close()
}
