import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {unzipSync} from 'fflate'
import {build} from 'esbuild'
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {clonePage} from '../../src/features/projects/model.ts'
import {blankContent} from '../../src/features/creation/blankContent.ts'
import {newMockup} from '../../src/features/mockup/model.ts'

const base='http://127.0.0.1:'+process.env.STUDIO_PORT+'/'
const out=process.env.STUDIO_RESULTS
const catalogue=JSON.parse(await readFile(new URL('../../../internal/domain/plans/catalogue.json',import.meta.url)))
await mkdir(out,{recursive:true})
const temp=await mkdtemp(join(tmpdir(),'verso-prototype-'))
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const errors=[]
const desktop={width:1480,height:960},phone={width:390,height:844}
const button=(scope,name)=>scope.getByRole('button',{name,exact:true})
const visible=(page,label)=>page.getByRole('link',{name:label,exact:true})
const capture=(p,label)=>p.screenshot({path:out+'/'+label+'.png',animations:'disabled'})
async function open(colorScheme){
  const page=await browser.newPage({colorScheme,viewport:desktop})
  await page.addInitScript(()=>{if(window===top&&!localStorage.getItem('social-studio.account-language'))localStorage.setItem('social-studio.account-language','en')})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  return page
}
async function choose(page,preset,size,fromGallery=false){
  await page.setViewportSize(size)
  const scheme=await page.evaluate(()=>matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')
  // Observe native creation before the 650ms autosave can complete.
  const creation=()=>page.waitForResponse(r=>{
    if(r.request().method()!=='PUT'||!r.url().includes('/api/projects/'))return false
    const posted=r.request().postDataJSON()
    return posted?.revision===0&&posted.contentType==='mockup'&&posted.mockup?.preset===preset
  })
  let saved
  if(fromGallery){
    await page.goto(base+'#create')
    const tab=page.locator('.new-modes [data-mode=mockup]')
    await tab.waitFor()
    assert.equal(await tab.getAttribute('data-access'),'create.mockup')
    await tab.click()
    await page.waitForURL('**/#mockup')
    await page.locator('.mockup-gallery').waitFor()
    assert.equal(await tab.getAttribute('aria-current'),'page')
    saved=creation()
    await page.locator('.mockup-gallery [data-mockup-preset='+preset+']').click()
  }else{
    await page.goto(base+'#home')
    await page.locator('.home-primary:visible, .ws-dock .ws-to-create:visible').click()
    await page.locator('[data-format=mockup]').click()
    if(preset==='website'||preset==='mobile')await capture(page,'presets-'+preset+'-'+scheme)
    saved=creation()
    await page.locator('[data-format='+preset+']').click()
  }
  await page.locator('.pe-board canvas').first().waitFor()
  assert.equal(await page.locator('.sv-stage [data-stage=video]').count(),0)
  assert.equal(await page.locator('.sv-stage [data-stage=write]').count(),0)
  await page.keyboard.press('Control+s')
  const response=await saved
  assert.ok(response.ok(),await response.text())
  const doc=await (await page.request.get(response.url())).json()
  assert.equal(doc.revision,1)
  assert.equal(doc.id,response.request().postDataJSON().id)
  assert.equal(doc.contentType,'mockup')
  assert.equal(doc.mockup.preset,preset)
  assert.equal(doc.format,({website:'custom-1440x900',desktop:'custom-1280x800',mobile:'custom-390x844',free:'custom-1200x900'})[preset])
  const reopened=page.waitForResponse(r=>r.request().method()==='GET'&&r.url().split('?')[0]===response.url().split('?')[0])
  await page.reload()
  await page.locator('.pe-board canvas').first().waitFor()
  assert.deepEqual(await(await reopened).json(),doc,'Fresh editor reload must load the exact saved mockup')
  if(size===phone){
    await page.locator('.sv-stage [data-stage=links]').click()
    const panel=page.locator('.proto-links')
    await panel.waitFor()
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.keyboard.press('Escape')
  }
  console.log('Opened and saved',preset,doc.format)
}
function sample(scheme){
  const doc=newMockup(blankContent('posters','en',3),'website')
  doc.name='Museum tour '+scheme
  doc.pages.push(clonePage(doc.pages[0]),clonePage(doc.pages[0]))
  doc.mockup.start=doc.pages[1].id
  doc.pages.forEach((pg,i)=>{
    pg.frame={name:'Collection '+(i+1),layout:i===1?'stack':'free'}
    pg.layers=[{id:'nav',kind:'text',en:'Next '+(i+1),fr:'Suivant',size:44,x:.1,y:.1,w:.65,h:.2,
      interaction:{role:'heading',target:doc.pages[(i+1)%3].id}},
      {id:'note',kind:'text',en:'<museum> {notes} & "plan"',fr:'Plan',x:.1,y:.5,w:.75,h:.35,size:30}]
  })
  return doc
}
async function exampleProof(page,scheme,kind){
  await page.setViewportSize(desktop)
  await page.goto(base+'#mockup')
  const card=page.locator('[data-mockup-example='+kind+']')
  await card.locator('img[data-rendered]').waitFor()
  const saved=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/'))
  await card.click()
  const response=await saved
  assert.ok(response.ok(),await response.text())
  const doc=await (await page.request.get(response.url())).json()
  assert.equal(doc.contentType,'mockup')
  assert.equal(doc.mockup.preset,kind)
  assert.equal(doc.pages.length,2)
  assert.equal(doc.mockup.start,doc.pages[0].id)
  assert.ok(doc.pages.every(pg=>pg.layers.length>=6&&pg.layers.some(l=>l.interaction?.target===doc.pages.find(other=>other.id!==pg.id).id)))
  await page.locator('.pe-board canvas').first().waitFor()
  await capture(page,'example-editor-'+kind+'-'+scheme)
  await page.reload()
  await page.locator('.pe-board canvas').first().waitFor()
  await page.locator('.sv-stage [data-stage=code]').click()
  const dialog=page.locator('.proto-export')
  await dialog.locator('iframe').waitFor()
  const frame=dialog.frameLocator('iframe')
  const linked=doc.pages[0].layers.find(l=>l.interaction?.target===doc.pages[1].id)
  const back=doc.pages[1].layers.find(l=>l.interaction?.target===doc.pages[0].id)
  const forwardName=linked[doc.locale],backName=back[doc.locale]
  await visible(frame,forwardName).click()
  await visible(frame,backName).waitFor()
  await visible(frame,backName).click()
  await dialog.getByLabel('Viewport').selectOption('390')
  await visible(frame,forwardName).waitFor()
  await visible(frame,forwardName).click()
  await visible(frame,backName).waitFor()
  await capture(page,'example-responsive-'+kind+'-'+scheme)
  const download=page.waitForEvent('download')
  await dialog.getByLabel('Code format').selectOption('HTML')
  await dialog.getByRole('button',{name:'Download ZIP',exact:true}).click()
  const file=await download
  const archive=unzipSync(await readFile(await file.path()))
  assert.ok(archive['index.html'])
  const folder=await mkdtemp(join(temp,'example-'+kind+'-'))
  await mkdir(join(folder,'assets'))
  for(const [name,bytes] of Object.entries(archive)){
    assert.match(name,/^(assets\/image-\d+\.png|index\.html|README\.txt)$/)
    await writeFile(join(folder,name),bytes)
  }
  const exported=await open(scheme)
  try{
    await exported.context().setOffline(true)
    for(const width of [320,390,768,1440]){
      await exported.setViewportSize({width,height:900})
      await exported.goto(pathToFileURL(join(folder,'index.html')).href)
      await visible(exported,forwardName).waitFor()
      await visible(exported,forwardName).press('Enter')
      await visible(exported,backName).waitFor()
      assert.ok(await exported.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      const backLink=visible(exported,backName)
      await backLink.scrollIntoViewIfNeeded()
      const before=await backLink.boundingBox()
      const point={x:before.x+before.width/2,y:before.y+before.height/2}
      await exported.mouse.move(point.x,point.y)
      assert.deepEqual(await backLink.boundingBox(),before,kind+' link hit area moved on hover at '+width)
      assert.ok(await backLink.evaluate((el,point)=>el.contains(document.elementFromPoint(point.x,point.y)),point),kind+' link hit target disappeared on hover at '+width)
      await backLink.click()
      await exported.waitForFunction(()=>location.hash==='#screen-1')
      await visible(exported,forwardName).waitFor()
    }
  }finally{await exported.close()}
  await dialog.getByRole('button',{name:'Close',exact:true}).click()
  console.log(scheme,'native editable example',kind,'persisted, linked and exported offline')
}
async function consumer(download,kind){
  const dir=await mkdtemp(join(temp,kind))
  const files=unzipSync(await readFile(await download.path()))
  await mkdir(join(dir,'assets'))
  assert.ok(files['README.txt'])
  for(const [name,contents] of Object.entries(files)){
    assert.match(name,/^(assets\/image-\d+\.png|index\.html|Prototype\.jsx|README\.txt)$/)
    await writeFile(join(dir,name),contents)
  }
  if(kind==='React'){
    const app='import React from "react";import {createRoot} from "react-dom/client";import Prototype from "./Prototype.jsx";createRoot(document.getElementById("app")).render(<Prototype/>)'
    await build({stdin:{contents:app,resolveDir:dir,loader:'jsx'},bundle:true,nodePaths:[join(process.cwd(),'node_modules')],
      format:'iife',define:{'import.meta.url':'document.baseURI'},outfile:join(dir,'app.js')})
    await writeFile(join(dir,'index.html'),'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script src="app.js"></script>')
  }
  const page=await open('light')
  await page.context().setOffline(true)
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:800})
    await page.goto(pathToFileURL(join(dir,'index.html')).href)
    const next=visible(page,'Next 2')
    await next.waitFor()
    assert.equal(await page.locator('museum').count(),0)
    await page.getByText('<museum> {notes} & "plan"',{exact:true}).waitFor()
    await page.evaluate(async()=>Promise.all([...document.images].map(img=>img.decode())))
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await next.focus()
    await page.keyboard.press('Enter')
    await visible(page,'Next 3').waitFor()
    await visible(page,'Next 3').click()
    await visible(page,'Next 1').waitFor()
    await page.goBack()
    await visible(page,'Next 3').waitFor()
    await page.goBack()
    await next.waitFor()
  }
  await page.close()
  console.log(kind,'loaded and navigated offline at five viewport widths')
}
try{
  const locked=await open('light')
  await locked.addInitScript(()=>sessionStorage.setItem('social-studio.preview-plan','free'))
  const tiers=['Free','Mini','Max','Ultimate']
  const matrix=Object.fromEntries(tiers.map((tier,i)=>[tier.toLowerCase(),{
    ...Object.fromEntries(catalogue.map(({key,minimum})=>[key,Number(i>=tiers.indexOf(minimum))])),
    pages:5,'export.pages':5,projects:100000,queue:10000,
  }]))
  matrix.free['create.mockup']=0
  let writes=0
  await locked.route('**/api/**',async route=>{
    const request=route.request()
    const path=new URL(request.url()).pathname
    if(request.method()==='PUT'&&path.startsWith('/api/projects/'))writes++
    if(request.method()==='GET'&&path==='/api/billing'){
      const response=await route.fetch()
      return route.fulfill({response,json:{...await response.json(),matrix}})
    }
    return route.continue()
  })
  await locked.goto(base+'#create')
  await locked.locator('#active-plan').filter({hasText:'Free'}).waitFor()
  await locked.locator('.new-modes [data-mode=mockup]').click()
  await locked.locator('dialog[open]').waitFor()
  assert.equal(await locked.locator('.mockup-gallery').count(),0)
  assert.equal(writes,0)
  await locked.goto(base+'#mockup')
  await locked.locator('dialog[open]').waitFor()
  assert.equal(await locked.locator('.mockup-gallery').count(),0)
  assert.equal(writes,0)
  await locked.close()
  for(const scheme of ['light','dark']){
    const page=await open(scheme)
    try{
      await page.goto(base+'#create')
      for(const lang of ['en','fr']){
        await page.evaluate(lang=>localStorage.setItem('social-studio.account-language',lang),lang)
        await page.goto(base+'#mockup')
        await page.reload()
        const gallery=page.locator('.mockup-gallery')
        await gallery.waitFor()
        const tab=page.locator('.new-modes [data-mode=mockup]')
        await tab.waitFor()
        assert.equal(await tab.innerText(),lang==='fr'?'Maquettes':'Mockups')
        assert.equal(await tab.getAttribute('aria-current'),'page')
        assert.equal(await gallery.locator('[data-mockup-preset]').count(),4)
        assert.equal(await gallery.locator('[data-mockup-example]').count(),3)
        await gallery.locator('[data-mockup-example] img[data-rendered]').nth(2).waitFor()
        for(const width of [320,390,768,1024,1480]){
          await page.setViewportSize({width,height:width<500?844:960})
          const nav=page.locator('.new-modes')
          assert.equal(await nav.locator('[data-mode]').count(),9)
          assert.ok(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'nine mode tabs fit '+width+' '+lang)
          assert.ok(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'preset panel fits '+width+' '+lang)
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
          for(const name of ['website','desktop','mobile','free']){
            const card=gallery.locator('[data-mockup-preset='+name+']')
            assert.ok(await card.isVisible())
            assert.ok((await card.boundingBox()).width>=44)
          }
          await capture(page,'gallery-'+lang+'-'+width+'-'+scheme)
        }
      }
      await page.evaluate(()=>localStorage.setItem('social-studio.account-language','en'))
      await page.reload()
      for(const [preset,size] of [['website',desktop],['mobile',phone],['desktop',desktop],['free',phone]]){
        await choose(page,preset,size,true)
      }
      for(const kind of ['website','mobile','desktop'])await exampleProof(page,scheme,kind)
      for(const [preset,size] of [['website',desktop],['mobile',phone],['desktop',desktop],['free',phone]]){
        await choose(page,preset,size)
      }
      await page.setViewportSize(desktop)
      const source=sample(scheme)
      const endpoint=base+'api/projects/'+source.id
      const response=await page.request.put(endpoint,{data:source})
      assert.ok(response.ok(),await response.text())
      await page.goto(base+'#projects')
      await page.reload()
      await button(page,'My content').click()
      await page.locator('.ws-open').filter({hasText:source.name}).first().click()
      const dock=page.locator('.sv-stage')
      await dock.locator('[data-stage=links]').click()
      const setup=page.locator('.proto-links')
      await setup.getByLabel('Frame name').fill('Exhibitions')
      await setup.getByLabel('Hover & focus').selectOption('lift')
      await capture(page,'links-'+scheme)
      await button(setup,'Apply').click()
      await page.keyboard.press('Control+z')
      await dock.locator('[data-stage=links]').click()
      assert.equal(await setup.getByLabel('Frame name').inputValue(),'Collection 1')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Control+Shift+z')
      await dock.locator('[data-stage=links]').click()
      assert.equal(await setup.getByLabel('Frame name').inputValue(),'Exhibitions')
      await button(setup,'Cancel').click()
      await dock.locator('[data-stage=code]').click()
      const dialog=page.locator('.proto-export')
      await dialog.locator('iframe').waitFor()
      const frame=dialog.frameLocator('iframe')
      await visible(frame,'Next 2').click()
      await visible(frame,'Next 3').waitFor()
      await dialog.getByLabel('Viewport').selectOption('390')
      await dialog.getByLabel('Layout').selectOption('0')
      await visible(frame,'Next 2').waitFor()
      await capture(page,'preview-'+scheme)
      await dialog.getByLabel('Layout').selectOption('1')
      for(const kind of ['HTML','React']){
        await dialog.getByLabel('Code format').selectOption(kind)
        const [download]=await Promise.all([page.waitForEvent('download'),button(dialog,'Download ZIP').click()])
        if(scheme==='light')await consumer(download,kind)
      }
      await button(dialog,'Close').click()
      await page.goto(base+'#publish')
      await page.locator('.pe-root').waitFor()
      assert.equal(await page.locator('.sv-stage [data-stage=publish]').count(),0)
      const broken=sample(scheme)
      broken.name='Incomplete '+scheme
      broken.pages[0].layers[0].interaction.target='deleted'
      const invalid=await page.request.put(base+'api/projects/'+broken.id,{data:broken})
      assert.ok(invalid.ok(),await invalid.text())
      await page.goto(base+'#projects')
      await page.reload()
      await button(page,'My content').click()
      await page.locator('.ws-open').filter({hasText:broken.name}).first().click()
      await dock.locator('[data-stage=code]').click()
      await dialog.getByText(/Missing destination/).waitFor()
      assert.ok(await button(dialog,'Download ZIP').isDisabled())
      await capture(page,'missing-target-'+scheme)
      assert.deepEqual(errors,[])
    }catch(err){
      await capture(page,'failed-'+scheme).catch(()=>{})
      console.log(errors)
      throw err
    }finally{await page.close()}
  }
}finally{
  await browser.close()
  await rm(temp,{recursive:true,force:true})
}
