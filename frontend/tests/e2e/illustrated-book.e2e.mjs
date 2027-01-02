// A genuine editable photo/chapter spread, not a screenshot placed in a book.
// Art is the rights-cleared Open Air starter photograph already bundled.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {importBookFixture,openDocumentGroups} from '../helpers/document-folds.mjs'
import {makeBlock} from '../../src/features/articles/articleText.ts'
import {bookStructure} from '../../src/features/articles/bookDesign.ts'
import {printSheet} from '../../src/features/articles/printSheet.ts'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const source=new URL('../../../assets/builtin/starters/posters/showcase-open-air/',import.meta.url)
const manifest=JSON.parse(await readFile(new URL('manifest.json',source),'utf8'))
assert.match(manifest.license,/editable in-app copy/)
const project=JSON.parse(await readFile(new URL('project.json',source),'utf8'))
const photo=project.pages[0].layers.find(l=>l.name==='Open Air'&&l.kind==='image')?.photo
assert.ok(photo)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await page.goto(base+'/#books')
  const para=text=>({...makeBlock('paragraph'),text,font:'serif',size:16,leading:150})
  const heading=text=>({...makeBlock('h2'),text,font:'serif',size:42})
  const blocks=[
    {...heading('Opening pages'),print:{part:'front',pageTitle:'Opening pages'}},para('A field guide to more comfortable places.'),makeBlock('pagebreak'),
    {...heading('A place to gather'),print:{part:'body',division:'Open air'}},para('A welcoming place uses shade, plants and the movement of air.'),makeBlock('pagebreak'),
    {...makeBlock('image'),src:photo,alt:'A shaded courtyard with a tree and an archway',caption:'Open air · Lomé',placement:'wide',print:{pageTitle:'Courtyard photograph'}},makeBlock('pagebreak'),
    {...heading('The art of making shade'),print:{pageTitle:'Chapter two'}},
    para('At midday, a shaded seat offers a place to read and talk. A courtyard can become an outdoor room without a roof. Light changes throughout the day, and every opening can help people find a comfortable place to pause.'),
    para('Begin with the people who will use the space. Watch where they gather, where they move, and when the sun reaches the walls. Then design for the way they live.')
  ]
  await importBookFixture(page,'School code',book=>({...book,title:'Open air',excerpt:'Spaces for learning in a warmer world',layout:{...book.layout,paper:'A5',author:'Form editions',style:'classic',accent:'#795f46',toc:false,margins:{top:16,bottom:18,inside:18,outside:14,mirror:true}},blocks}))
  const board=page.locator('dialog.studio-articles'),story=board.locator('.ar-story')
  const btn=(name,scope=board)=>scope.getByRole('button',{name,exact:true})
  const image=story.locator('.ab-block[data-kind=image]')
  await image.click()
  await openDocumentGroups(page,'Print settings')
  await board.getByRole('checkbox',{name:'Full-page photo',exact:true}).check()
  const sheet=story.locator('.wr-sheet[data-photo-page=true]')
  await sheet.waitFor()
  await btn('Spread').click()
  const right=story.locator('.ab-block[data-kind=h2] .ab-field').filter({hasText:'The art of making shade'})
  await right.focus()
  await btn('Fit whole spread').click()
  await page.waitForFunction(()=>document.querySelector('.ar-story')?.dataset.fit==='true')
  const geometry=await sheet.evaluate(el=>{
   const img=el.querySelector('figure img'),sb=el.getBoundingClientRect(),ib=img.getBoundingClientRect(),right=el.nextElementSibling.getBoundingClientRect(),v=el.closest('.ar-story').getBoundingClientRect()
   return {photo:sb.toJSON(),image:ib.toJSON(),right:right.toJSON(),view:v.toJSON(),fit:getComputedStyle(img).objectFit,source:img.getAttribute('src')}
  })
  assert.equal(geometry.source,photo)
  assert.equal(geometry.fit,'cover')
  assert.ok(Math.abs(geometry.image.x-geometry.photo.x)<=2&&Math.abs(geometry.image.y-geometry.photo.y)<=2&&Math.abs(geometry.image.width-geometry.photo.width)<=2&&Math.abs(geometry.image.height-geometry.photo.height)<=2,'Real artwork fills the actual paper, not a viewport-sized imitation')
  assert.ok(Math.abs(geometry.photo.y-geometry.right.y)<2&&geometry.right.x>=geometry.photo.right-2)
  assert.ok(geometry.photo.top>=geometry.view.top-1&&geometry.right.bottom<=geometry.view.bottom+1,'Both actual pages fit within the workbench')
  await board.getByRole('tab',{name:'Layout',exact:true}).click()
  await openDocumentGroups(page,'Page layout')
  await openDocumentGroups(page,'Page margins')
  await page.waitForFunction(()=>{ const story=document.querySelector('.ar-story'), sheets=[...story.querySelectorAll('.wr-sheet[data-fit-page]')]; if(sheets.length!==2)return false; const r=story.getBoundingClientRect(), a=sheets[0].getBoundingClientRect(),b=sheets[1].getBoundingClientRect();return Math.abs((Math.min(a.top,b.top)+Math.max(a.bottom,b.bottom))/2-(r.top+r.bottom)/2)<8&&[...story.querySelectorAll('.wr-sheet:not([data-fit-page])')].every(p=>getComputedStyle(p).opacity==='0') },undefined,{timeout:2500})
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:out+'/wrBook-photo-'+theme+'.png',animations:'disabled'})
  // Actual normal save, then independent generated print document from persisted source.
  const savedResponse=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/articles/'))
  await btn('Save draft').click()
  const response=await savedResponse;assert.ok(response.ok())
  const saved=await response.json()
  const art=saved.blocks.find(b=>b.kind==='image')
  assert.equal(art.src,photo);assert.equal(art.print.photoPage,true)
  const sheets=bookStructure(saved.blocks,false,saved.layout)
  assert.equal(sheets.at(-1).sheet,4)
  const html=printSheet(saved,false,{paper:'A5',cover:false,bleed:false,marks:false,toc:false,first:1,last:4,count:4})
  assert.match(html,/class="book-photo-page"/)
  assert.ok(html.includes(photo))
  if(theme==='light'){
   await writeFile(out+'/illustrated-interior.html',html)
   const proof=await browser.newPage()
   await proof.route('**/*',r=>r.abort())
   await proof.setContent(html,{waitUntil:'load'})
   const pdf=await proof.pdf({preferCSSPageSize:true,printBackground:true})
   assert.ok(pdf.subarray(0,5).toString()==='%PDF-')
   await writeFile(out+'/illustrated-interior.pdf',pdf)
   await proof.close()
  }
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
