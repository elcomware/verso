import test from 'node:test'
import assert from 'node:assert/strict'
import {bookStructure} from '../../src/features/articles/bookDesign.ts'
import {moveChapter,pageInfo,sheetsOf} from '../../src/features/articles/documentPages.ts'
const block=(id,kind='paragraph',print,groups)=>({id,kind,text:kind==='pagebreak'?'':id,...(print?{print}:{}),...(groups?{groups}:{})})
const group=[{id:'illustrations',name:'Illustrations'}]
const fixture=[
  block('Preface','paragraph',{part:'front',matterGroup:'Opening'}),
  block('A','h2',{part:'body',division:'First part',accent:'#123456'}),
  block('A1'),block('breakA','pagebreak'),
  block('A2','h3',{division:'First part',pageTitle:'A continuation'}),
  block('A3','paragraph',undefined,group),block('breakA2','pagebreak'),
  block('B','h2',{division:'First part'}),block('B1'),
  block('breakB','pagebreak'),
  block('C','h2',{division:'Second part'}),block('C1'),
  block('Appendix','paragraph',{part:'back',matterGroup:'Sources'}),
]
const pagesOf=blocks=>{const lines=bookStructure(blocks,false);return pageInfo(sheetsOf(blocks,lines),lines)}
test('Move the whole chapter with its continuation pages while preserving all content, groups and separators',()=>{
  const before=fixture.map(b=>b.id)
  const result=moveChapter(fixture,pagesOf(fixture),'A',1)
  assert.ok(result,'A complete chapter can move after its sibling')
  assert.deepEqual(result.blocks.map(b=>b.id),['Preface','B','B1','breakA','A','A1','breakA2','A2','A3','breakB','C','C1','Appendix'])
  assert.equal(result.blocks[result.index].id,'A')
  assert.deepEqual(result.blocks.find(b=>b.id==='A3').groups,group)
  assert.equal(result.blocks.find(b=>b.id==='A2').print.pageTitle,'A continuation')
  assert.equal(result.blocks.find(b=>b.id==='A').print.accent,'#123456')
  const after=pagesOf(result.blocks)
  assert.deepEqual(after.map(p=>[p.folio,p.heading?.block.id]),[['i',undefined],['1','B'],['2','A'],['3','A'],['4','C'],['5',undefined]])
  assert.deepEqual(result.blocks.map(b=>b.id).sort(),before.sort())
  const undo=moveChapter(result.blocks,after,'A',-1)
  assert.ok(undo)
  assert.deepEqual(undo.blocks,fixture)
})
test('Do not cross matter/part boundaries or drag a chapter mixed into a shared page',()=>{
  assert.equal(moveChapter(fixture,pagesOf(fixture),'B',1),undefined)
  assert.equal(moveChapter(fixture,pagesOf(fixture),'A',-1),undefined)
  const mixed=[block('Intro'),block('A','h2'),block('A1'),block('break','pagebreak'),block('B','h2'),block('B1')]
  assert.equal(moveChapter(mixed,pagesOf(mixed),'A',1),undefined)
  assert.equal(moveChapter(mixed,pagesOf(mixed),'B',-1),undefined)
})
