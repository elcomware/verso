// Only provider transport is replaced. Browser, search handlers, provider URL
// selection, licence checks, image transformation, tickets and storage are real.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const gateway=process.env.STUDIO_SOURCES_ROOT
if(!gateway){
  const result=spawnSync('go',['test','-count=1','-timeout=140s','-v','-run','^TestStudioSourcesCapture$','../internal/adapters/media'],{
    stdio:'inherit',env:{...process.env,STUDIO_SOURCES_CAPTURE:'1'}
  })
  if(result.error)throw result.error
  process.exit(result.status??1)
}
assert.equal(new URL(gateway).hostname,'127.0.0.1')
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,serviceWorkers:'block'})
  const errors=[],queries=[],imports=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  let offline=false
  await page.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url())
    if(u.origin!==base)return route.abort()
    if(!['/api/media/search','/api/media/sources','/api/media/import'].includes(u.pathname))return route.continue()
    if(offline)return route.abort('internetdisconnected')
    const headers={'X-Source-Test':process.env.STUDIO_SOURCES_TOKEN,'Content-Type':'application/json'}
    if(u.pathname.endsWith('/search'))queries.push(Object.fromEntries(u.searchParams))
    if(u.pathname.endsWith('/import'))imports.push(r.postDataJSON())
    const response=await page.request.fetch(gateway+u.pathname+u.search,{headers,method:r.method(),data:r.postDataBuffer()??undefined})
    return route.fulfill({response})
  })
  const btn=(name,where=page)=>where.getByRole('button',{name,exact:true}).first()
  const click=(name,where)=>btn(name,where).click()
  const source=name=>page.getByRole('checkbox',{name,exact:true})
  const results=page.locator('.sk-grid button')
  const search=page.getByLabel('Search images',{exact:true})
  const photo=name=>results.filter({has:page.getByAltText(name,{exact:true})})
  const inspect=page.locator('.sk-inspect')
  await page.goto(base+'/#media')
  await page.getByLabel('Search media').fill('studio')
  await click('Find media')
  await source('Openverse').waitFor()
  assert.deepEqual(queries,[])
  await click('Search')
  await btn('Retry failed sources').waitFor()
  assert.equal(queries[0].source,'all')
  await photo('clay').click()
  const credit=await page.getByLabel('Photo credit').inputValue()
  assert.ok(credit.includes('Creative Studio')&&credit.includes('CC BY 4.0'))
  await click('Retry failed sources')
  await page.getByAltText('Flower.jpg',{exact:true}).first().waitFor()
  assert.equal(queries[1].source,'wikimedia')
  assert.equal(await page.getByLabel('Photo credit').inputValue(),credit)
  await click('Back to results',inspect)
  await page.locator('.sk-inline .sk-toggle').click()
  await source('All available sources').uncheck()
  await source('Openverse').check()
  await page.getByLabel('Orientation',{exact:true}).selectOption('square')
  await page.getByLabel('Licence',{exact:true}).selectOption('by')
  await click('Search')
  await results.nth(7).waitFor()
  assert.equal(queries[2].source,'openverse')
  assert.deepEqual(imports,[])
  await click('Audio',page.locator('.gen-head'))
  await page.getByRole('searchbox',{name:'Search recordings'}).waitFor()
  await click('Images',page.locator('.gen-head'))
  assert.equal(await search.inputValue(),'studio')
  assert.equal(await results.count(),8)
  const cardSource=results.first().locator('.sk-origin b')
  assert.equal(await cardSource.textContent(),'WordPress Photo Directory')
  assert.equal(await cardSource.getAttribute('title'),'WordPress Photo Directory via Openverse')
  assert.match(await results.first().getAttribute('aria-label'),/WordPress Photo Directory via Openverse/)
  assert.equal(queries.length,3)
  assert.equal(await page.locator('.sk-grid .sk-preview-action').count(),8,'Actual provider results expose an attribution-preview action')
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('.sk-grid img')].map(i=>i.decode()))
      await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
    })
    assert.ok(await page.locator('.stock-picker').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.screenshot({path:out+'/media-find-'+colorScheme+'.png',animations:'disabled'})
    console.log(colorScheme,'media-find')
  }
  await photo('clay').click()
  assert.ok(await inspect.getByRole('link',{name:'CC BY 4.0'}).isVisible())
  await page.keyboard.press('Escape')
  await inspect.waitFor({state:'hidden'})
  await photo('clay').click()
  assert.deepEqual(imports,[])
  await click('Save to library',inspect)
  await page.locator('.ml-credit').first().waitFor()
  assert.equal(imports.length,1)
  assert.deepEqual(Object.keys(imports[0]),['id'])
  offline=true
  await page.reload()
  await click('My uploads')
  await click('Preview clay')
  await page.locator('.ml-credit').filter({hasText:credit}).first().waitFor()
  const [provider,digest]=await page.evaluate(async()=>{
    const name=(await indexedDB.databases()).find(d=>d.name.startsWith('studio-media-')).name
    const read=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
    const db=await read(indexedDB.open(name))
    const [entry]=await read(db.transaction('media').objectStore('media').getAll())
    db.close()
    return [entry.provider,entry.digest]
  })
  const jpeg=await readFile('../assets/builtin/images/photographs/clay.jpg')
  assert.equal(digest,createHash('sha256').update(jpeg).digest('hex'))
  assert.equal(provider.license,'CC BY 4.0')
  assert.equal(provider.source,'openverse')
  await click('New background design')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await saveLocal(page)
  const project=async()=>page.evaluate(async()=>{
    const [row]=await (await fetch('/api/projects')).json()
    return (await fetch('/api/projects/'+row.id)).json()
  })
  const before=await project()
  assert.equal(before.pages[0].en.caption,credit)
  assert.equal(before.pages[0].fr.caption,credit)
  offline=false
  await click('Media',page.getByRole('navigation',{name:'Editor tools'}))
  await click('Find free images',page.locator('.sv-gallery'))
  await source('Openverse').waitFor()
  await search.fill('studio')
  await click('Search')
  await photo('facade').click()
  const more=await page.getByLabel('Photo credit').inputValue()
  await click('Use image',inspect)
  await inspect.waitFor({state:'hidden'})
  await saveLocal(page,false)
  const after=await project()
  assert.equal(after.id,before.id)
  assert.equal(after.pages[0].id,before.pages[0].id)
  assert.deepEqual(after.pages[0].background,before.pages[0].background)
  assert.equal(after.pages[0].en.caption,credit+'\n\n'+more)
  assert.equal(after.pages[0].fr.caption,credit+'\n\n'+more)
  assert.equal(imports.length,2)
  assert.deepEqual(errors,[])
  console.log('Real adapter transport fixture verified filtered search, retry, credit, byte identity, offline load and editor return.')
}finally{await browser.close()}
