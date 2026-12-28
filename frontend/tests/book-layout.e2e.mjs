// Exercise the real inspector, body, wraparound cover and exported files.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright'
import { newArticle, readArticleFile } from '../src/features/articles/articlePlan.ts'
import { articleBook } from '../src/features/articles/articleBook.ts'
import { makeBlock } from '../src/features/articles/articleText.ts'
import { defaultLayout } from '../src/features/articles/bookDesign.ts'

const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/book-layout'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true})
page.setDefaultTimeout(8000)
const issues=[]
page.on('pageerror',e=>issues.push(e.message))
const dlg=page.locator('dialog.studio-articles')
const button=(name,root=dlg)=>root.getByRole('button',{name,exact:true})
const field=name=>['Columns','Paper','Marker','Divider style'].includes(name)?dlg.getByRole('combobox',{name,exact:true}):dlg.getByLabel(name,{exact:true})
const click=name=>button(name).click()
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
const shot=async name=>{await settle();await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})}
async function fit(stage) {
  for(const width of [320,360,390,768,880,881,980,1100,1101,1280,1440]) {
    await page.setViewportSize({width,height:width===980?460:900})
    await settle()
    const bad=await dlg.locator('.ar-scroll,.ar-columns,.ar-story,.wr-mobile,aside,.book-cover,.bc-work,.wr-outline,.bk-preview').evaluateAll(nodes=>
      nodes.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]))
    if(bad.length||[320,390,768,1440].includes(width))await shot(stage+'-'+width)
    if(bad.length)issues.push([stage,width,bad])
  }
}
try {
  await page.goto(base+'/#books')
  await button('School code',page).waitFor()
  await shot('gallery')
  await button('School code',page).click()
  await field('Heading 1').waitFor()
  await fit('design')
  await dlg.getByRole('tab',{name:'Layout'}).click()
  await field('Columns').selectOption('2')
  await field('Paper').selectOption('A5')
  await field('Author or organisation').fill('The readers')
  await dlg.getByRole('tab',{name:'Content'}).click()
  await field('Insert after selection').selectOption('law')
  await click('Insert')
  await dlg.locator('.ab-block').nth(1).locator('.ab-field').fill('A shared reading hour')
  await field('Bookmark').fill('Opening hour')
  await field('Marker').selectOption('diamond')
  await field('Insert after selection').selectOption('divider')
  await click('Insert')
  await field('Divider style').selectOption('ornament')
  await click('Cover')
  await dlg.locator('.bc-artboard img').evaluate(el=>el.decode())
  await fit('spread')
  await click('Front')
  await field('Cover title').fill('The reading room')
  await click('Spine')
  await field('Spine title').fill('Our club')
  await dlg.locator('.bc-field input[type=range]').press('ArrowRight')
  await click('Back')
  await dlg.getByRole('textbox',{name:'Back cover text'}).fill('Bring a book. Read together.')
  await click('Save draft')
  await dlg.getByText(/Draft saved/).waitFor()
  await click('Close books')
  await page.reload()
  await page.locator('.wr-entry').filter({hasText:'Our Reading Room'}).click()
  await dlg.getByRole('tab',{name:'Layout'}).click()
  await field('Columns').waitFor()
  assert.equal(await field('Columns').inputValue(),'2')
  await click('Preview')
  await page.frameLocator('.bk-preview iframe').locator('#contents').waitFor()
  await fit('preview')
  const pending=page.waitForEvent('download')
  await click('Export book ZIP')
  const files=unzipSync(await readFile(await (await pending).path()))
  const text=name=>strFromU8(files[name])
  const a=readArticleFile(text('article.json'))
  assert.equal(a.layout.cover.spineMM,13)
  assert.equal(a.layout.cover.blurb,'Bring a book. Read together.')
  assert.equal(a.layout.cover.title,'The reading room')
  assert.equal(a.layout.cover.spineTitle,'Our club')
  assert.equal(a.layout.author,'The readers')
  const reader=await browser.newPage({viewport:{width:1050,height:850}})
  await reader.setContent(text('book.html'))
  assert.ok(await reader.locator('.number').filter({hasText:'Law 1'}).count()===1)
  assert.equal(await reader.locator('#block-2 .marker').innerText(),'◆')
  assert.equal(await reader.locator('#block-3 .ornament').count(),1)
  await reader.getByRole('link',{name:'Opening hour'}).click()
  assert.equal(await reader.evaluate(()=>location.hash),'#block-2')
  await reader.setContent(text('cover.html'))
  assert.equal(await reader.locator('[data-panel]').count(),3)
  await reader.screenshot({path:out+'/cover.png'})
  const wrap=await PDFDocument.load(await reader.pdf({preferCSSPageSize:true,printBackground:true}))
  assert.equal(wrap.getPageCount(),1)
  const dimensions=wrap.getPage(0).getSize()
  assert.ok(Math.abs(dimensions.width*25.4/72-309)<1 && Math.abs(dimensions.height*25.4/72-210)<1)
  const long=newArticle('UTC','fr','book')
  long.layout={...defaultLayout,toc:false}
  long.title='Cahier de lecture'
  long.blocks=Array.from({length:92},(_,i)=>[
    ...(i?[makeBlock('pagebreak')]:[]),{...makeBlock('h2'),text:'Lecture '+(i+1)},
    {...makeBlock('paragraph'),text:'Observation du jour.'}
  ]).flat()
  await reader.setContent(articleBook(long,true))
  const pdf=await PDFDocument.load(await reader.pdf({preferCSSPageSize:true}))
  assert.equal(pdf.getPageCount(),92)
  assert.deepEqual(issues,[])
  console.log('33 book layouts, actual save/reopen, numbering, marker, bookmark, rules, 309 × 210 mm wrap and 92 printed A4 pages passed.')
} catch(err) {
  console.log(issues)
  await shot('failed')
  throw err
} finally {await browser.close()}
