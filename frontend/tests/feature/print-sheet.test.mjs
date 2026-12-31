import assert from 'node:assert/strict'
import test from 'node:test'
import {printSheet,sheetSize} from '../../src/features/articles/printSheet.ts'
import {makeBookCover} from '../../src/features/articles/bookCover.ts'
import {defaultLayout} from '../../src/features/articles/bookDesign.ts'
import {newArticle} from '../../src/features/articles/articlePlan.ts'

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
