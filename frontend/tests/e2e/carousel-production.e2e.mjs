import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir,readFile } from 'node:fs/promises'
import { PDFDocument,PDFName,PDFDict } from 'pdf-lib'
import { unzipSync } from 'fflate'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
      colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    page.setDefaultTimeout(10000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
    const shot=async name=>{
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(1,1)
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'/#create')
    await button('Official projects').click()
    await button('Filters').click()
    await page.locator('.facet-sheet').getByLabel('Format',{exact:true}).selectOption('carousels')
    await button('Show starters').click()
    await page.locator('.official .sh-tile .sh-open').first().click()
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),
      button('Use starter').click(),
    ])
    assert.ok(response.ok(),await response.text())
    const {id}=await response.json()
    const read=async()=> (await page.request.get(root+'/api/projects/'+id)).json()
    const original=await read()
    const ids=original.pages.map(p=>p.id)
    assert.ok(ids.length>=3)
    const strip=page.locator('.pe-pages')
    const tiles=strip.locator('.pe-tile:not(.empty)')
    const tool=name=>strip.getByTitle(name,{exact:true})
    const active=async n=>assert.equal(await tiles.nth(n).getAttribute('aria-pressed'),'true')
    await page.locator('.pe-board canvas').first().waitFor()
    await tiles.nth(1).click()
    await active(1)
    await shot('carousel')
    const dialog=page.getByRole('dialog')
    const cards=dialog.locator('.order-list button')
    const order=()=>cards.evaluateAll(els=>els.map(el=>el.dataset.page))
    const reorder=async()=>{
      await tool('Reorder pages').click()
      await cards.first().waitFor()
    }
    await reorder()
    await dialog.locator('.order-list img[data-rendered]').last().waitFor()
    await shot('sortpages')
    assert.deepEqual(await order(),ids)
    assert.ok(await button('Save order',dialog).isDisabled())
    await cards.first().dragTo(cards.nth(2))
    assert.deepEqual(await order(),[ids[1],ids[2],ids[0],...ids.slice(3)])
    await button('Cancel',dialog).click()
    await active(1)
    await reorder()
    assert.deepEqual(await order(),ids)
    await cards.nth(1).press('ArrowLeft')
    const changed=[ids[1],ids[0],...ids.slice(2)]
    assert.deepEqual(await order(),changed)
    await button('Save order',dialog).click()
    await active(0)
    const check=async expected=>{
      // Wait on persisted order instead of a previous toast. An autosave
      // may have already committed this version by the time Ctrl+S runs.
      await page.keyboard.press('Control+s')
      // An async waitForFunction predicate can resolve on the Promise
      // itself. Poll the saved revision directly, then compare its full pages.
      const deadline=Date.now()+10000
      let saved=await read()
      while(Date.now()<deadline && (saved.pages.length!==expected.length ||
        !saved.pages.every((p,n)=>p.id===expected[n]))){
        await page.waitForTimeout(100)
        saved=await read()
      }
      assert.deepEqual(saved.pages,expected.map(id=>original.pages.find(p=>p.id===id)))
    }
    await check(changed)
    await page.getByTitle('Undo',{exact:true}).first().click()
    await check(ids)
    await page.getByTitle('Redo',{exact:true}).first().click()
    await check(changed)
    await reorder()
    await page.setViewportSize({width:390,height:800})
    await cards.first().click()
    await button('Move right',dialog).click()
    assert.deepEqual(await order(),ids)
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth))
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await page.setViewportSize({width:1480,height:960})
    await check(changed)
    await tiles.last().click()
    await tool('Add page').click()
    assert.equal(await tiles.count(),ids.length+1)
    await tool('Duplicate page').click()
    assert.equal(await tiles.count(),ids.length+2)
    for(let n=0;n<2;n++){
      await tool('Delete current page').click()
      await page.getByTitle('Delete page',{exact:true}).click()
    }
    assert.equal(await tiles.count(),ids.length)
    await check(changed)
    await tiles.nth(1).click()
    await page.locator('.sv-modes [data-stage=publish]').click()
    const exportPages=async()=>{
      await button('Export pages').click()
      await dialog.locator('.ce-project img[data-rendered]').waitFor()
    }
    const choose=async(name,value)=>dialog.getByRole('combobox',{name,exact:true}).selectOption(value)
    const download=async label=>{
      const [file]=await Promise.all([page.waitForEvent('download'),button(label,dialog).click()])
      assert.equal(await file.failure(),null)
      await dialog.waitFor({state:'hidden'})
      return readFile(await file.path())
    }
    await page.locator('.toast').waitFor({state:'hidden'})
    const before=await read()
    await exportPages()
    await shot('carouselexport')
    await choose('Pages','range')
    await dialog.getByLabel('From',{exact:true}).fill('2')
    const to=dialog.getByLabel('To',{exact:true})
    for(const invalid of ['1','2.5','0','4','']){
      await to.fill(invalid)
      assert.ok(await button('Export PDF',dialog).isDisabled())
    }
    await to.fill('3')
    const doc=await PDFDocument.load(await download('Export PDF'))
    assert.equal(doc.getPageCount(),2)
    assert.deepEqual(doc.getPage(0).getSize(),{width:1080,height:1080})
    const names=doc.catalog.lookup(PDFName.of('Names'),PDFDict)
    assert.ok(names.has(PDFName.of('EmbeddedFiles')))
    await exportPages()
    await choose('Output','zip')
    await choose('Pages','current')
    await dialog.getByLabel('Include text descriptions').uncheck()
    const files=unzipSync(await download('Export ZIP'))
    const parts=JSON.parse(Buffer.from(files['manifest.json']))
    assert.deepEqual(parts.pages.map(p=>p.id),[changed[1]])
    assert.equal(parts.pages[0].alt,undefined)
    assert.equal(Buffer.from(files['01.txt']).toString(),parts.pages[0].caption)
    assert.equal(Buffer.from(files['01.png']).readUInt32BE(16),1080)
    assert.equal(Buffer.from(files['01.jpg']).readUInt16BE(0),0xffd8)
    await exportPages()
    await page.setViewportSize({width:390,height:800})
    await choose('Pages','range')
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth))
    await button('Cancel',dialog).click()
    await dialog.waitFor({state:'hidden'})
    assert.deepEqual((await read()).pages,before.pages)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
