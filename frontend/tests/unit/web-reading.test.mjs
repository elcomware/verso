import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readingMinutes} from '../../src/features/articles/webReading.ts'
const article=blocks=>({title:'',excerpt:'',blocks})
const text=(kind,text,extra={})=>({kind,text,id:kind,...extra})
test('reading estimate uses authored visible words, not placeholder/time or media metadata',()=>{
  assert.equal(readingMinutes(article([])),0)
  assert.equal(readingMinutes(article([text('paragraph','word '.repeat(200))])),1)
  assert.equal(readingMinutes(article([text('paragraph','word '.repeat(201))])),2)
  assert.equal(readingMinutes(article([
    text('image','invisible '.repeat(500),{url:'https://example.test/private',alt:'description '.repeat(500)}),
    text('divider','divider '.repeat(500)),text('equation','math '.repeat(500))
  ])),0)
  assert.equal(readingMinutes(article([
    text('image','invisible '.repeat(500),{src:'data:image/png;base64,AA==',caption:'real caption'}),
    text('table','unused '.repeat(500),{cells:[['A','B'],['C','D']]})
  ])),1)
})
test('headline, excerpt and actual French joined words contribute',()=>{
  assert.equal(readingMinutes({title:'L’été à l’école',excerpt:'Au revoir',blocks:[text('paragraph','élève '.repeat(195))]}),1)
  assert.equal(readingMinutes({title:'L’été à l’école',excerpt:'Au revoir',blocks:[text('paragraph','élève '.repeat(196))]}),2)
})
