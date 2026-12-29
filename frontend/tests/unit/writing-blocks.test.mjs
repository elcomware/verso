import test from 'node:test'
import assert from 'node:assert/strict'
import { blankPage, createProject, importProject } from '../../src/features/projects/model.ts'
import { stack, validLayers } from '../../src/features/layers/layers.ts'
import { listBreak, paragraphKinds, styleBlock, writingLayer, writingTop } from '../../src/features/editor/writingBlocks.ts'
import { contrast } from '../../src/features/brand/brand.ts'

test('Writing presets produce portable, editable native artwork using the brand palette',()=>{
  const page=blankPage()
  const scene={items:[],h:1080}
  const added=paragraphKinds.map(k=>writingLayer(k,k,page,scene))
  assert.ok(added.every(l=>l.kind==='text'))
  const button=added.at(-1)
  assert.equal(button.textBackground,page.brand.accent)
  assert.ok(contrast(button.ink,button.textBackground)>4.5)
  const layers=[...stack(page),...added,writingLayer('divider','Divider',page,scene)]
  const project={...createProject(),pages:[{...page,layers}]}
  assert.ok(validLayers(project.pages[0]))
  const back=importProject(JSON.stringify(project))
  assert.deepEqual(back.pages[0].layers.map(l=>l.id),layers.map(l=>l.id))
})

test('Changing list markers preserves translations, timing, IDs and inline style ranges',()=>{
  const pg=blankPage()
  const text='Red\nGreen 🌳\nBlue'
  const l={...writingLayer('paragraph','Paragraph',pg,{items:[],h:1080}),en:text,fr:'Rouge',
    window:{start:.2,end:.9},runs:{en:[{from:4,to:12,bold:true}],fr:[{from:0,to:5,italic:true}]}}
  const page={...pg,layers:[l]}
  const numbered=styleBlock(page,l,'en','ordered','Numbered list','paragraph').layers[0]
  assert.equal(numbered.en,'1. Red\n2. Green 🌳\n3. Blue')
  const {from,to}=numbered.runs.en[0]
  assert.equal(numbered.en.slice(from,to),'Green 🌳')
  assert.ok(validLayers({...page,layers:[numbered]}))
  const next=styleBlock({...page,layers:[numbered]},numbered,'en','paragraph','Paragraph','ordered').layers[0]
  for(const key of ['id','en','fr','window','runs'])assert.deepEqual(next[key],l[key])
  assert.equal(styleBlock(page,{...l,locked:true},'en','h2','Heading'),undefined)
  const long={...l,en:'a'.repeat(4000)}
  assert.equal(styleBlock({...page,layers:[long]},long,'en','ordered','Numbered list'),undefined)
})

test('List entry continues a numbered or bullet line, and leaves an empty marker',()=>{
  assert.deepEqual(listBreak('9. Alpha',8),{from:8,text:'\n10. '})
  assert.deepEqual(listBreak('• Alpha',7),{from:7,text:'\n• '})
  assert.deepEqual(listBreak('• A\n• ',6),{from:4,text:''})
  assert.equal(listBreak('Plain line',10),undefined)
})

test('New layers follow existing text when there is space and avoid hidden items',()=>{
  const first={l:{kind:'text',field:'title'},raw:'First',y:340,h:100}
  const hidden={l:{kind:'text',hidden:true},raw:'Old',y:510,h:450}
  const second={l:{kind:'text'},raw:'Second',y:500,h:440}
  assert.ok(Math.abs(writingTop({h:1000,items:[first,hidden]},.1)-.464)<.001)
  assert.equal(writingTop({h:1000,items:[first,second]},.1),.09)
})
