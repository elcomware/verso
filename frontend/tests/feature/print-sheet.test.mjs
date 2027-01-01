import assert from 'node:assert/strict'
import test from 'node:test'
import {printSheet,sheetSize} from '../../src/features/articles/printSheet.ts'
import {makeBookCover} from '../../src/features/articles/bookCover.ts'
import {defaultLayout,bookMargins,printMargins,validBookLayout,editorialMargins} from '../../src/features/articles/bookDesign.ts'
import {newArticle,articleFile,readArticleFile} from '../../src/features/articles/articlePlan.ts'

test('Crop marks and bleed extend the trim without reducing the interior text column',()=>{
  assert.equal(sheetSize('A4',false,false).widthMM,210)
  assert.equal(sheetSize('A4',true,false).widthMM,216)
  assert.equal(sheetSize('A5',true,true).heightMM,226)
  assert.equal(sheetSize('Letter',true,false).heightMM,285.4)
  const book={
    ...newArticle('UTC','en','book'),title:'Test',layout:{...defaultLayout,cover:makeBookCover()},
    blocks:[{id:'intro',kind:'h2',text:'Opening'},{id:'split',kind:'pagebreak',text:''},{id:'end',kind:'h2',text:'End'}],
  }
  const options={paper:'A5',first:1,last:2,count:2,toc:true,cover:true,marks:true,bleed:true}
  const full=printSheet(book,false,options)
  assert.match(full,/@page jacket \{size:164mm 226mm;margin:0\}/)
  assert.match(full,/margin:21mm 21mm 24mm;/)
  assert.match(full,/class="print-jacket"/)
  assert.match(full,/class="print-marks"/)
  assert.match(full,/@bottom-right-corner/)
  const partial=printSheet(book,false,{...options,first:2,marks:false,bleed:false})
  assert.doesNotMatch(partial,/class="print-jacket"|class="print-marks"|Opening|@bottom-right-corner/)
  assert.match(partial,/End/)
  assert.equal(book.layout.paper,'A4')
})
test('Optional physical margins round trip, preserve paper defaults and mirror only real page sides',()=>{
  const layout={...defaultLayout,paper:'A5',margins:{top:18,bottom:22,inside:26,outside:12,mirror:true}}
  assert.deepEqual(bookMargins({...defaultLayout,paper:'A5'}),{top:13,bottom:16,inside:13,outside:13,mirror:false})
  assert.equal(printMargins(defaultLayout).normal,'16mm 18mm 19mm')
  for(const bad of [{inside:7},{outside:33},{top:8.5},{bottom:null},{mirror:'true'},{unexpected:10}]){
    assert.equal(validBookLayout({...layout,margins:{...layout.margins,...bad}}),false)
  }
  const book={...newArticle('UTC','en','book'),title:'Margins',layout,
    blocks:[{id:'intro',kind:'h2',text:'Opening'},{id:'split',kind:'pagebreak',text:''},{id:'end',kind:'h2',text:'End'}]}
  assert.deepEqual(readArticleFile(articleFile(book)).layout,layout)
  const full=printSheet(book,false,{paper:'A5',first:1,last:2,count:2,toc:false,cover:false,marks:true,bleed:true})
  assert.match(full,/margin:26mm 20mm 30mm 34mm;/)
  assert.match(full,/@page :left \{margin-left:20mm;margin-right:34mm;\}/)
  assert.match(full,/@page :right \{margin-left:34mm;margin-right:20mm;\}/)
  assert.match(full,/@page jacket \{size:164mm 226mm;margin:0\}/)
  const left=editorialMargins(layout,0),right=editorialMargins(layout,1)
  assert.equal(left['--book-margin-left'],right['--book-margin-right'])
  assert.equal(left['--book-margin-right'],right['--book-margin-left'])
  const fixed={...layout,margins:{...layout.margins,mirror:false}}
  assert.equal(printMargins(fixed).normal,'18mm 12mm 22mm 26mm')
  assert.equal(printMargins(fixed).mirror,'')
  assert.equal(editorialMargins(defaultLayout,0),undefined)
})
