import {checkPosterPortalTheme} from '../helpers/poster-portal-theme.mjs'
// Test-only visual companion to carousel-production: the approved Review 03
// portrait composition uses five separate official poster pages. Compose those
// already editable in-app assets in a disposable project; do not alter the
// starter catalogue or redistribute their media.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile,mkdir } from 'node:fs/promises'
import { createProject } from '../../src/features/projects/model.ts'
import { PDFDocument } from 'pdf-lib'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const starters=[
  'showcase-built-for-learning',
  'showcase-follow-the-light',
  'showcase-make-room',
  'showcase-materials',
  'showcase-build-for-learning',
]
const pages=await Promise.all(starters.map(async name=>{
  const base=new URL('../../../assets/builtin/starters/posters/'+name+'/',import.meta.url)
  const manifest=JSON.parse(await readFile(new URL('manifest.json',base),'utf8'))
  assert.match(manifest.license,/editable in-app copy/)
  const item=JSON.parse(await readFile(new URL('project.json',base),'utf8'))
  assert.equal(item.format,'portrait')
  assert.equal(item.contentType,'poster')
  assert.equal(item.pages.length,1)
  assert.ok(item.pages[0].layers.some(l=>l.kind==='image'&&l.photo))
  assert.ok(item.pages[0].layers.some(l=>l.kind==='text'))
  return item.pages[0]
}))
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,locale:'en-GB',
      colorScheme:theme,serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const p={...createProject(),name:'Built for Learning',contentType:'carousel',format:'portrait',
      pages:structuredClone(pages),updated:new Date().toISOString()}
    const api=root+'/api/projects/'+p.id
    const put=await page.request.put(api,{data:p})
    assert.ok(put.ok(),await put.text())
    const get=async()=> (await page.request.get(api)).json()
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const shot=async name=>{
      await page.locator('.toast').waitFor({state:'hidden'})
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(1,1)
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'/#canvas')
    await page.locator('.pe-board canvas').first().waitFor()
    const structure=page.locator('.pe-layers[data-canvas-structure]')
    await structure.waitFor()
    const strip=page.locator('.pe-pages')
    const board=page.locator('.pe-board')
    const expanded=await board.boundingBox()
    assert.equal(await strip.locator('.pe-thumbs .pe-tile:not(.empty)').count(),5)
    await button('Pages in structure',structure).click()
    // Both rails must not consume the work area by default when the complete
    // Pages tab is selected; explicit user re-expansion stays available.
    await page.waitForFunction(()=>document.querySelector('.pe-pages')?.classList.contains('mini'))
    await page.waitForFunction(height=>document.querySelector('.pe-board').getBoundingClientRect().height>height+25,expanded.height)
    assert.equal(await strip.locator('.pe-thumbs').count(),0)
    await strip.getByTitle('Expand pages',{exact:true}).click()
    assert.equal(await strip.locator('.pe-thumbs .pe-tile:not(.empty)').count(),5)
    await strip.getByTitle('Collapse pages',{exact:true}).click()
    assert.equal(await strip.locator('.pe-thumbs').count(),0)
    assert.ok(await strip.getByTitle('Reorder pages',{exact:true}).isVisible())
    const rows=structure.locator('.ss-page-list button')
    await rows.nth(4).waitFor()
    assert.equal(await rows.count(),5)
    assert.equal(await structure.locator('.ss-layers-bar').count(),0)
    assert.equal(await structure.locator('.ss-grip-pages').count(),0)
    assert.ok((await rows.first().boundingBox()).height>=96)
    assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
    await structure.locator('.ss-page-list img[data-rendered]').last().waitFor()
    await rows.nth(2).click()
    assert.equal(await rows.nth(2).getAttribute('aria-pressed'),'true')
    await rows.first().click()
    assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
    await shot('carousel')
    // Show the genuine five editable approved poster pages in Studio Board.
    const storedBeforeBoard=await get()
    await strip.locator(':scope > button').first().click()
    const artboard=page.getByRole('dialog',{name:'Studio board',exact:true})
    await artboard.locator('.studio-board-card img[data-rendered]').last().waitFor()
    assert.equal(await artboard.locator('.studio-board-card').count(),5)
    assert.deepEqual(await artboard.locator('.studio-board-card').evaluateAll(rows=>rows.map(el=>el.dataset.boardPage)),p.pages.map(pg=>pg.id))
    await artboard.locator('.studio-board-card').nth(2).click()
    await shot('premium-studio-board')
    await artboard.getByRole('button',{name:'Close',exact:true}).click()
    await artboard.waitFor({state:'hidden'})
    assert.deepEqual((await get()).pages,storedBeforeBoard.pages)
    // Exercise the actual editor, not a rendered collage.
    await strip.getByTitle('Reorder pages',{exact:true}).click()
    const dialog=page.getByRole('dialog')
    const cards=dialog.locator('.order-list button')
    await dialog.locator('.order-list img[data-rendered]').last().waitFor()
    assert.equal(await cards.count(),5)
    assert.deepEqual(await cards.evaluateAll(els=>els.map(el=>el.dataset.page)),p.pages.map(pg=>pg.id))
    await shot('sortpages')
    await button('Cancel',dialog).click()
    await dialog.waitFor({state:'hidden'})
    await page.locator('.sv-modes [data-stage=publish]').click()
    await button('Export pages').click()
    await dialog.locator('.ce-project img[data-rendered]').waitFor()
    await checkPosterPortalTheme(dialog,theme)
    await shot('carouselexport')
    const [file]=await Promise.all([page.waitForEvent('download'),button('Export PDF',dialog).click()])
    assert.equal(await file.failure(),null)
    const pdf=await PDFDocument.load(await readFile(await file.path()))
    assert.equal(pdf.getPageCount(),5)
    assert.deepEqual(pdf.getPage(0).getSize(),{width:1080,height:1350})
    assert.deepEqual((await get()).pages,p.pages)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
