import test from 'node:test'
import assert from 'node:assert/strict'
import { blankPage, createProject, formats, importProject } from '../../src/features/projects/model.ts'
import { blockLayers } from '../../src/features/editor/insertLayouts.ts'
import { layoutSettings, changeLayout } from '../../src/features/layers/gridSettings.ts'
import { groupInsert } from '../../src/features/layers/layerFolders.ts'
import { pathOf, withPath } from '../../src/features/layers/folderTree.ts'
import { validLayers } from '../../src/features/layers/layers.ts'

function fixture(kind='columns',options={},format='square') {
  const page=blankPage()
  page.layers=groupInsert(blockLayers(kind,page,format,'data:image/jpeg;base64,QQ==',options),'My renamed layout')
  const key=page.layers[0].folderId
  const read=()=>layoutSettings(page,key)
  const apply=(patch,measure)=>{
    const before=structuredClone(page)
    const result=changeLayout(page,key,format,patch,measure)
    assert.deepEqual(page,before)
    assert.ok(result.layers,'Expected a valid edit for '+kind+' / '+format+' / '+result.error)
    page.layers=result.layers
    assert.ok(validLayers(page))
    return read()
  }
  return {page,key,apply,read}
}

test('all insert recipes survive Inspector edits, including portable round trips',()=>{
  for(const format of Object.keys(formats))for(const kind of ['columns','three','article','list','briefing','aside','feature','reading']){
    const {page,read,apply}=fixture(kind,{fr:true},format)
    const {grid,list,split}=read()
    assert.equal(read().kind,kind)
    const state=apply({align:'right',...(list?{marker:'letter'}:{}),
      ...(split?{firstWidth:40}:{}),...(grid?{rows:2}:{}),
      ...(split||grid||list?{gap:43,padding:47}:{})})
    assert.equal(state.align,'right')
    if(grid)assert.equal(state.rows,2)
    if(split)assert.equal(state.firstWidth,40)
    if(list)assert.equal(state.marker,'letter')
    if(split||grid||list)assert.deepEqual([state.gap,state.padding],[43,47])
    const copy=importProject(JSON.stringify({...createProject(),format,pages:[page]}))
    assert.deepEqual(copy.pages[0].layers,page.layers)
  }
})

test('grid geometry retains the bilingual styled text, nested paths, IDs and outside layers',()=>{
  const {page,key,apply}=fixture()
  const parent={id:'root',name:'Collection'}
  page.layers=page.layers.map(l=>withPath(l,[parent,...pathOf(l)]))
  const outside={id:'outside',kind:'line',x:.1,y:.1,w:.4,h:.001}
  page.layers.push(outside)
  const text=page.layers[2]
  Object.assign(text,{en:'Morning',fr:'Matin',ink:'#737373',size:28,window:{start:.3,end:.7},
    runs:{en:[{from:0,to:3,bold:true}],fr:[{from:1,to:2,italic:true}]}})
  const measure=layers=>layers.map(l=>l.name==='Heading'?.035:l.en==='Morning'?.14:.09)
  const first=apply({rows:2,firstWidth:60,gap:42,padding:30,cell:.5},measure)
  assert.equal(first.members.length,9)
  const heading=first.members[1],right=first.members[3]
  assert.ok(Math.abs(heading.w/(heading.w+right.w)-.6)<.00001)
  assert.ok(Math.abs(right.x-heading.x-heading.w-42/1080)<.00001)
  assert.ok(right.y>heading.y)
  const second=apply({columns:3,cell:1},measure)
  assert.equal(second.members.length,13)
  assert.equal(second.members[0].folderId,key)
  assert.ok(second.members.slice(1).every(l=>pathOf(l)[0].id==='root'&&pathOf(l)[1].id===key))
  assert.equal(page.layers.at(-1),outside)
  const edited=second.members.find(l=>l.id===text.id)
  for(const property of ['size','en','fr','runs','ink','window','folderId'])assert.deepEqual(edited[property],text[property])
  apply({rows:1},measure)
  assert.equal(apply({columns:2},measure).members.length,5)
})

test('edited cells move to spare slots or safely block reductions when none fit',()=>{
  const {page,key,apply}=fixture('columns',{rows:2})
  Object.assign(page.layers[8],{fr:'Dernière note',ink:'#8128CA'})
  const id=page.layers[8].id
  const reduced=apply({rows:1})
  assert.ok(reduced.members.some(l=>l.id===id&&l.fr==='Dernière note'&&l.ink==='#8128CA'))
  apply({rows:2})
  page.layers[2].en='Edited'
  page.layers[6].runs={en:[{from:0,to:1,bold:true}]}
  assert.deepEqual(changeLayout(page,key,'square',{rows:1}),{error:'content'})
  assert.equal(page.layers.length,9)
})

test('photo crops and list styles survive split changes and custom markers cannot be overwritten',()=>{
  const {page,key,apply,read}=fixture('briefing')
  const photo=page.layers[1]
  Object.assign(photo,{mask:'ellipse',cropY:.71,flipX:true})
  const index=page.layers.find(l=>l.name==='Index')
  index.runs={en:[{from:0,to:2,underline:true}]}
  page.layers.find(l=>l.name==='Point').en='Check the agenda'
  apply({firstWidth:60})
  const updated=apply({marker:'bullet',align:'center'})
  assert.equal(updated.members[1].photo,photo.photo)
  assert.equal(updated.members[1].cropY,.71)
  assert.equal(updated.members[1].mask,'ellipse')
  assert.equal(updated.members[1].flipX,true)
  assert.equal(updated.members.find(l=>l.name==='Point').en,'Check the agenda')
  const marker=updated.members.find(l=>l.id===index.id)
  assert.equal(marker.en,'•')
  assert.deepEqual(marker.runs.en,[{from:0,to:1,underline:true}])
  marker.fr='Ajusté'
  assert.equal(read().marker,undefined)
  assert.deepEqual(changeLayout(page,key,'square',{marker:'number'}),{error:'custom'})
  assert.equal(apply({firstWidth:40}).members.find(l=>l.id===index.id).fr,'Ajusté')
})

test('impossible, locked, structurally altered and oversized grids are left untouched',()=>{
  const {page,key,read}=fixture()
  const change=measure=>changeLayout(page,key,'square',{rows:3},measure)
  assert.deepEqual(change(layers=>layers.map(()=>.8)),{error:'size'})
  page.layers[1].locked=true
  assert.deepEqual(change(),{error:'changed'})
  delete page.layers[1].locked
  const last=page.layers.pop()
  assert.equal(read(),undefined)
  assert.deepEqual(change(),{error:'changed'})
  page.layers.push(last)
  for(let i=0;i<58;i++)page.layers.push({kind:'line',id:'shape'+i,x:.1,y:.1,w:.4,h:.001})
  assert.deepEqual(change(),{error:'capacity'})
})
