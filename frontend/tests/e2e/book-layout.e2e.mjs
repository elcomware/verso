// Exercise the real inspector, body, wraparound cover and exported files.
import { importBookFixture, openDocumentGroups } from '../helpers/document-folds.mjs'
import { documentProjects } from '../helpers/writing-gallery.mjs'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright'
import { newArticle, readArticleFile } from '../../src/features/articles/articlePlan.ts'
import { articleBook } from '../../src/features/articles/articleBook.ts'
import { makeBlock } from '../../src/features/articles/articleText.ts'
import { defaultLayout } from '../../src/features/articles/bookDesign.ts'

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
  await button('New book',page).waitFor()
  await shot('gallery')
  await importBookFixture(page, 'School code')
  await field('Heading 1').waitFor()
  await fit('design')
  await dlg.getByRole('tab',{name:'Layout'}).click()
  await openDocumentGroups(page, 'Page layout', 'Book details')
  await field('Columns').selectOption('2')
  await field('Paper').selectOption('A5')
  await openDocumentGroups(page,'Page margins')
  assert.equal(await field('Top margin in mm').inputValue(),'13')
  await dlg.getByLabel('Mirror margins',{exact:true}).check()
  for(const [name,value] of [['Top','18'],['Bottom','22'],['Inside','26'],['Outside','12']]){
    const input=field(name+' margin in mm')
    await input.fill(value)
    await input.press('Enter')
    assert.equal(await input.inputValue(),value)
  }
  await field('Author or organisation').fill('The readers')
  await dlg.getByRole('tab',{name:'Content'}).click()
  assert.equal(await dlg.locator('.wr-sheet').first().getAttribute('data-page'),'i')
  await openDocumentGroups(page, 'Insert a block')
  assert.equal(await field('Insert after selection').locator('option[value="law"]').count(),0)
  await click('Page 1 · Sharing the hour')
  await openDocumentGroups(page, 'Insert a block')
  await field('Insert after selection').selectOption('law')
  await click('Insert')
  await dlg.locator('.ab-block[data-active=true] .ab-field').fill('A shared reading hour')
  await openDocumentGroups(page, 'Print settings')
  await field('Bookmark').fill('Opening hour')
  await field('Marker').selectOption('diamond')
  await openDocumentGroups(page, 'Insert a block')
  await field('Insert after selection').selectOption('divider')
  await click('Insert')
  await openDocumentGroups(page, 'Print settings')
  await field('Divider style').selectOption('ornament')
  await click('Cover')
  await dlg.locator('.bc-artboard img').evaluate(el=>el.decode())
  await fit('spread')
  await click('Front')
  await openDocumentGroups(page, 'Front text')
  await field('Cover title').fill('The reading room')
  await click('Spine')
  await openDocumentGroups(page, 'Spine settings')
  await field('Spine title').fill('Our club')
  await dlg.locator('.bc-field input[type=range]').press('ArrowRight')
  await click('Back')
  await openDocumentGroups(page, 'Back text')
  await dlg.getByRole('textbox',{name:'Back cover text'}).fill('Bring a book. Read together.')
  await click('Save draft')
  await dlg.getByText(/Draft saved/).waitFor()
  await click('Close books')
  await page.reload()
  await (await documentProjects(page, 'book')).filter({hasText:'Our Reading Room'}).click()
  await dlg.getByRole('tab',{name:'Layout'}).click()
  await openDocumentGroups(page, 'Page layout')
  await field('Columns').waitFor()
  assert.equal(await field('Columns').inputValue(),'2')
  await openDocumentGroups(page,'Page margins')
  assert.ok(await dlg.getByLabel('Mirror margins',{exact:true}).isChecked())
  assert.equal(await field('Inside margin in mm').inputValue(),'26')
  assert.equal(await field('Outside margin in mm').inputValue(),'12')
  // The same actual authoring sheets reflect the saved facing margins.
  await click('Spread')
  const sheets=await dlg.locator('.wr-sheet').evaluateAll(rows=>rows.slice(0,2).map(row=>{
    const style=getComputedStyle(row)
    return {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight),guide:style.backgroundOrigin,pattern:style.backgroundImage}
  }))
  assert.ok(sheets[0].left<sheets[0].right&&sheets[1].left>sheets[1].right)
  assert.ok(sheets.every(s=>s.guide.split(',').every(v=>v.trim()==='content-box')&&s.pattern.includes('repeating-linear-gradient')))
  await click('Spread')
  await click('Preview')
  await page.frameLocator('.bk-preview iframe').locator('#contents').waitFor()
  await fit('preview')
  const pending=page.waitForEvent('download')
  await openDocumentGroups(page, 'Editable archive')
  await click('Export book ZIP')
  const files=unzipSync(await readFile(await (await pending).path()))
  const text=name=>strFromU8(files[name])
  const a=readArticleFile(strFromU8(unzipSync(files['draft.verso'])['article.json']))
  assert.equal(a.layout.cover.spineMM,13)
  assert.equal(a.layout.cover.blurb,'Bring a book. Read together.')
  assert.equal(a.layout.cover.title,'The reading room')
  assert.equal(a.layout.cover.spineTitle,'Our club')
  assert.equal(a.layout.author,'The readers')
  const reader=await browser.newPage({viewport:{width:1050,height:850}})
  await reader.setContent(text('book.html'))
  assert.ok(await reader.locator('.number').filter({hasText:'Law 1'}).count()===1)
  const position=a.blocks.findIndex(b=>b.text==='A shared reading hour')
  assert.ok(position>1)
  const anchor='#block-'+(position+1)
  assert.equal(await reader.locator(anchor+' .marker').innerText(),'◆')
  assert.equal(await reader.locator('#block-'+(position+2)+' .ornament').count(),1)
  const numbers=await reader.locator('.folio b').allTextContents()
  assert.equal(numbers[0],'i')
  assert.equal(numbers[1],'1')
  assert.equal(numbers.at(-1),String(numbers.length-1))
  assert.equal(await reader.locator('nav[aria-labelledby=contents] li span').first().textContent(),'i')
  assert.equal(await reader.locator('#chapter-1 h2').textContent(),'Sharing the hour')
  await reader.pdf({path:out+'/school-code.pdf',preferCSSPageSize:true,printBackground:true})
  await reader.getByRole('link',{name:'Opening hour'}).click()
  assert.equal(await reader.evaluate(()=>location.hash),anchor)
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
