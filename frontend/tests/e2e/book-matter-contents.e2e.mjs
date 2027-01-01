// Reader-facing group links are opt-in, with real saved page order and folios.
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {strFromU8,unzipSync} from 'fflate'
import {importBookFixture} from '../helpers/document-folds.mjs'
import {documentProjects} from '../helpers/writing-gallery.mjs'
import {makeBlock} from '../../src/features/articles/articleText.ts'
import {defaultContents,defaultLayout} from '../../src/features/articles/bookDesign.ts'
const out=process.env.STUDIO_RESULTS,root='http://127.0.0.1:'+process.env.STUDIO_PORT
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const projectTitle='Grouped reader book '+theme
  const editor=page.locator('dialog.studio-articles'),btn=(name,scope=editor)=>scope.getByRole('button',{name,exact:true}).first()
  const nav=editor.locator('.wr-page-list'),numbers=()=>nav.locator('.wr-page-link small').allTextContents()
  const block=(text,print,kind='paragraph')=>({...makeBlock(kind),text,print})
  const pb=()=>makeBlock('pagebreak')
  await page.goto(root+'/#books')
  await importBookFixture(page,'School code',book=>({...book,title:projectTitle,layout:{...(book.layout||defaultLayout),toc:true,contents:{...defaultContents,include:'chapters',title:'Contents',list:'numbered',leader:'dots'}},blocks:[
    block('First preface prose',{part:'front',matterGroup:'Preface collection',pageTitle:'Opening'}),
    pb(),block('Second preface prose',{part:'front',matterGroup:'Preface collection',pageTitle:'Continuation'}),
    pb(),block('Chapter one',{part:'body'},'h2'),block('Chapter body'),block('Section one',undefined,'h3'),block('Section body'),
    pb(),block('Bibliography prose',{part:'back',matterGroup:'Bibliography collection',pageTitle:'Bibliography'}),
    pb(),block('Evidence prose',{part:'back',matterGroup:'Appendix A',pageTitle:'Evidence'}),
    pb(),block('Evidence continued',{part:'back',matterGroup:'Appendix A',pageTitle:'Evidence continuation'})
  ]}))
  await btn('Collapse Appendix A').waitFor()
  assert.deepEqual(await numbers(),['i','ii','1','2','3','4'])
  await btn('Page 3 · Evidence').click()
  await btn('Page options 3').click()
  const actions=editor.locator('.wr-actions')
  await actions.getByLabel('Apply group changes to all 2 pages',{exact:true}).check()
  await btn('Move group up',actions).click()
  await btn('Apply',actions).click()
  await btn('Page 2 · Evidence').waitFor()
  await btn('Page 3 · Evidence continuation').waitFor()
  await btn('Page 4 · Bibliography').waitFor()
  assert.deepEqual(await numbers(),['i','ii','1','2','3','4'])
  await btn('Save draft').click()
  await editor.getByText(/Draft saved/).waitFor()
  await page.reload()
  await (await documentProjects(page,'book')).filter({hasText:projectTitle}).click()
  await btn('Page 2 · Evidence').waitFor()
  await btn('Page 4 · Bibliography').waitFor()
  // EPUB nav is required, but default private group labels are absent.
  await btn('Publish').click()
  await btn('Digital book').click()
  const output=editor.locator('.wr-book-output')
  const download=async()=>{
    const pending=page.waitForEvent('download')
    await btn('Export book',output).click()
    return unzipSync(await readFile(await (await pending).path()))
  }
  const before=await download()
  assert.doesNotMatch(strFromU8(before['EPUB/nav.xhtml']),/Preface collection|Appendix A|Bibliography collection/)
  await btn('Cancel',output).click()
  await btn('Write').click()
  await btn('Contents').click()
  const index=editor.locator('.wr-index-settings'),contents=editor.locator('.wr-contents')
  const option=index.getByLabel('Include named matter groups',{exact:true})
  assert.equal(await option.isChecked(),false)
  assert.doesNotMatch(await contents.innerText(),/Preface collection|Appendix A|Bibliography collection/)
  await option.check()
  const entries=contents.locator('button')
  const labels=()=>entries.evaluateAll(nodes=>nodes.map(n=>({label:n.querySelector('span')?.textContent,folio:n.querySelector('b')?.textContent})))
  assert.deepEqual(await labels(),[{label:'Preface collection',folio:'i'},{label:'Chapter one',folio:'1'},{label:'Appendix A',folio:'2'},{label:'Bibliography collection',folio:'4'}])
  await index.getByLabel('Include front matter').uncheck()
  assert.equal(await contents.getByText('Preface collection',{exact:true}).count(),0)
  await index.getByLabel('Include front matter').check()
  assert.equal(await btn('Include contents in book',index).count(),0)
  await index.getByText('Contents up to date',{exact:false}).waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:out+'/matter-contents-'+theme+'.png',animations:'disabled'})
  await contents.getByRole('button',{name:/Appendix A/}).click()
  await page.waitForFunction(()=>document.activeElement?.innerText==='Evidence prose')
  await btn('Save draft').click()
  await editor.getByText(/Draft saved/).waitFor()
  await page.reload()
  await (await documentProjects(page,'book')).filter({hasText:projectTitle}).click()
  await btn('Contents').click()
  assert.ok(await option.isChecked())
  assert.deepEqual(await labels(),[{label:'Preface collection',folio:'i'},{label:'Chapter one',folio:'1'},{label:'Appendix A',folio:'2'},{label:'Bibliography collection',folio:'4'}])
  await btn('Back to book').click()
  await btn('Publish').click()
  await btn('Digital book').click()
  const epub=await download(),epubNav=strFromU8(epub['EPUB/nav.xhtml']),epubBody=strFromU8(epub['EPUB/book.xhtml'])
  for(const label of ['Preface collection','Appendix A','Bibliography collection']){
    assert.equal((epubNav.match(new RegExp(label,'g'))||[]).length,1)
  }
  assert.ok(epubNav.indexOf('Appendix A')<epubNav.indexOf('Bibliography collection'))
  assert.ok(epubBody.indexOf('Evidence continued')<epubBody.indexOf('Bibliography prose'))
  for(const match of epubNav.matchAll(/href="book.xhtml#([^"]+)"/g))assert.ok(epubBody.includes('id="'+match[1]+'"'))
  await output.getByLabel('Format',{exact:true}).selectOption('html')
  const html=strFromU8((await download())['index.html'])
  const htmlNav=html.match(/<nav aria-labelledby="contents"[^]*?<\/nav>/)[0]
  assert.match(htmlNav,/Appendix A<\/a><i><\/i><b>2<\/b>/)
  assert.equal((htmlNav.match(/Appendix A/g)||[]).length,1)
  assert.ok(html.indexOf('Evidence continued')<html.indexOf('Bibliography prose'))
  for(const match of htmlNav.matchAll(/href="#([^"]+)"/g))assert.ok(html.includes('id="'+match[1]+'"'))
  await btn('Cancel',output).click()
  await btn('Write').click()
  await btn('Contents').click()
  await index.getByLabel('Include',{exact:true}).selectOption('sections')
  await index.getByLabel('Include front matter').uncheck()
  await contents.getByText('Section one',{exact:true}).waitFor()
  assert.equal(await contents.getByText('Preface collection',{exact:true}).count(),0)
  await btn('Back to book').click()
  await btn('Publish').click()
  await btn('Digital book').click()
  const sections=await download()
  const sectionNav=strFromU8(sections['EPUB/nav.xhtml']),sectionBody=strFromU8(sections['EPUB/book.xhtml'])
  assert.match(sectionNav,/Section one/)
  assert.doesNotMatch(sectionNav,/Preface collection/)
  const sectionLink=sectionNav.match(/href="book.xhtml#([^"]+)">Section one<\/a>/)[1]
  assert.ok(sectionBody.includes('id="'+sectionLink+'"'))
  await btn('Cancel',output).click()
  await btn('Write').click()
  await btn('Contents').click()
  await index.getByLabel('Include',{exact:true}).selectOption('chapters')
  await index.getByLabel('Include front matter').check()
  await btn('Back to book').click()
  await btn('Publish').click()
  await btn('Print PDF').click()
  await page.evaluate(()=>{
    window.printSource=''
    const observer=new MutationObserver(()=>{
      const frame=document.querySelector('iframe[sandbox*="allow-modals"][srcdoc]')
      if(frame){window.printSource=frame.srcdoc;observer.disconnect()}
    })
    observer.observe(document.body,{childList:true})
  })
  await btn('Print',output).click()
  await page.waitForFunction(()=>!!window.printSource)
  const print=await page.evaluate(()=>window.printSource)
  assert.match(print,/Appendix A<\/a><i><\/i><b>2<\/b>/)
  assert.ok(print.indexOf('Evidence continued')<print.indexOf('Bibliography prose'))
  assert.deepEqual(errors,[])
  console.log(theme,'Group reorder, saved folios, opt-in links, offline HTML, EPUB and print passed')
  await page.close()
 }
}finally{await browser.close()}
