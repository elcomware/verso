import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { blankPage, createProject, formats, importProject } from '../../src/features/projects/model.ts'
import { groupInsert, duplicateLayers } from '../../src/features/layers/layerFolders.ts'
import { stack, validLayers } from '../../src/features/layers/layers.ts'

// Use the renderer’s line breaking with deterministic font metrics.
const bundle=await build({
  stdin:{contents:"export * from './editor/tableCells.ts';export {compose} from './rendering/scene.ts'",
    resolveDir:fileURLToPath(new URL('../../src/features/',import.meta.url))},
  bundle:true,format:'esm',write:false,
})
const {makeTable,writingTable,editTable,compose}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const ruler={measureText(s){return {width:s.length*Number(this.font.match(/([\d.]+)px/)[1])*.5}}}
globalThis.document={createElement:()=>({getContext:()=>ruler})}
after(()=>{delete globalThis.document})

function example(format='portrait',fr=false){
  const page=blankPage()
  const group=groupInsert(makeTable(page,format,fr),'Custom name')
  return {...page,layers:[...stack(page),...group]}
}
const grid=page=>writingTable(page,page.layers.at(-1))
const addRow={axis:'rows',delta:1},addCol={axis:'columns',delta:1}
function edit(page,cell,patch,fr=false,format='portrait'){
  const before=structuredClone(page)
  const next=editTable(page,format,fr,cell,patch)
  assert.deepEqual(page,before)
  assert.ok(next)
  const result={...page,layers:next.layers}
  assert.ok(validLayers(result))
  assert.ok(next.layers.some(l=>l.id===next.selection))
  return result
}

test('a saved native group remains editable in every format and after duplication',()=>{
  for(const format of [...Object.keys(formats),'custom-128x512']){
    const page=example(format,true)
    const {cells}=grid(page)
    assert.deepEqual(cells.map(row=>row.length),[3,3,3])
    const scene=compose(page,format,'fr')
    assert.equal(scene.overflow,false)
    const copy=duplicateLayers(page,scene,cells[0][0],false)
    const restored=importProject(JSON.stringify({...createProject(),pages:[{...page,layers:copy.layers}],format}))
    const saved=restored.pages[0]
    assert.notEqual(grid(saved).folder,grid(page).folder)
    assert.equal(grid(saved).cells.flat().length,9)
    assert.equal(writingTable(saved,cells[1][1]).cells.flat().length,9)
  }
})

test('edits preserve rich runs, timing, both languages, ancestry and unrelated layers',()=>{
  const page=example()
  const cells=grid(page).cells
  for(const l of cells.flat())l.ancestors=[{id:'outer',name:'Section'}]
  const cell=cells[1][0]
  Object.assign(cell,{en:'Hello',fr:'Salut',runs:{fr:[{from:0,to:5,bold:true}]},motion:{drawDuration:410},
    window:{start:.1,end:.8},textBackground:'#123456',align:'center',size:27,face:'Inter'})
  let next=edit(page,cell,{cell:cell.id,value:'Hello from the writing workspace with multiple lines'})
  const {items}=compose(next,'portrait','en')
  const selected=items.find(it=>it.l.id===cell.id)
  const peer=items.find(it=>it.l.id===cells[1][1].id)
  const below=items.find(it=>it.l.id===cells[2][0].id)
  assert.ok(selected.h+selected.y<=below.y+.01)
  assert.ok(Math.abs(selected.h-peer.h)<.01)
  next=edit(next,cell,{cell:cell.id,value:'Salut !'},true)
  next=edit(next,cell,addRow)
  next=edit(next,cell,addCol)
  const result=grid(next).cells
  assert.deepEqual(result.map(row=>row.length),[4,4,4,4])
  assert.deepEqual(next.layers.slice(0,5),page.layers.slice(0,5))
  assert.ok(result.flat().every(l=>l.ancestors[0].id==='outer'))
  const changed=result[1][0]
  assert.equal(changed.en,selected.raw)
  assert.equal(changed.fr,'Salut !')
  assert.equal(changed.runs.fr[0].bold,true)
  for(const key of ['id','textBackground','align','size','face','motion','window'])assert.deepEqual(changed[key],cell[key])
  next=edit(next,result[3][3],{axis:'columns',delta:-1})
  next=edit(next,grid(next).cells[3][2],{axis:'rows',delta:-1})
  assert.deepEqual(grid(next).cells.flat().map(l=>l.id),cells.flat().map(l=>l.id))
})

test('locked, broken and manually positioned tables cannot be rebuilt over a design',()=>{
  const page=example()
  const {cells}=grid(page),first=cells[0][0],last=cells.at(-1).at(-1)
  first.locked=true
  assert.equal(editTable(page,'portrait',false,last,addRow),undefined)
  assert.equal(editTable(page,'portrait',false,last,{cell:last.id,value:'No'}),undefined)
  delete first.locked
  first.x=.15
  const moved=edit(page,last,{cell:last.id,value:'Text'})
  assert.deepEqual(grid(moved).cells[0][0],first)
  assert.equal(editTable(page,'portrait',false,last,addCol),undefined)
  first.name='My heading'
  assert.equal(grid(page).cells[0][0].name,'My heading')
  first.id='unrelated'
  first.name='Table · A1'
  assert.equal(grid(page),undefined)
  first.id=last.id
  assert.equal(grid(page),undefined)
})

test('the 64-layer limit applies to all page objects and every structural edit',()=>{
  const page=blankPage()
  page.layers=Array.from({length:60},(_,i)=>({id:'box'+i,kind:'box'}))
  const added=makeTable(page,'story',false)
  assert.equal(added.length,4)
  page.layers.push(...added)
  assert.equal(editTable(page,'story',false,added[0],addCol),undefined)
  assert.equal(editTable(page,'story',false,added[0],addRow),undefined)
  const next=edit(page,added[0],{cell:added[0].id,value:'Still editable'},false,'story')
  assert.equal(next.layers.length,64)
  assert.equal(grid(next).cells[0][0].en,'Still editable')
})


test('design names, custom padding and alternating row finishes survive structural edits',()=>{
  const page=example(),{cells}=grid(page)
  const cell=cells[1][0]
  cell.name='Topic'
  cell.padding={top:.12,left:.06,bottom:.07,right:.04}
  cell.motion={drawDuration:260,handAssetId:'stylus'}
  const expanded=grid(edit(page,cell,addRow)).cells
  assert.equal(expanded[1][0].name,'Topic')
  assert.deepEqual(expanded[1][0].padding,cell.padding)
  assert.equal(expanded[3][0].textBackground,cell.textBackground)
  assert.equal(expanded[3][0].motion,undefined)
  assert.deepEqual(expanded[1][0].motion,cell.motion)
})
