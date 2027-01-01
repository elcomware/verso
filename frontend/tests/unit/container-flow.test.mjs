import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { blankPage } from '../../src/features/projects/model.ts'
import { validLayers } from '../../src/features/layers/layers.ts'
import { moveContainer,validContainers,editContainer } from '../../src/features/layers/containers.ts'

// Bundle the same measured scene used by canvas and motion. The deterministic
// canvas ruler below avoids depending on installed fonts in the Node suite.
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../../src/features/layers/containerFlow.ts',import.meta.url))],
  bundle: true, format: 'esm', write: false,
})
const { flowPatch } = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const ruler = { measureText(s) { return {width:s.length * Number(this.font.match(/([\d.]+)px/)[1]) * .5} } }
globalThis.document = {createElement:()=>({getContext:()=>ruler})}
after(()=>{ delete globalThis.document })

const root = {id:'main',name:'Main'}
const row = {...root,layout:'row'}
const column = {...root,layout:'column'}
const child = {id:'child',name:'Card',parent:root.id}
const nested = {ancestors:[root],folderId:'child',folderName:'Card'}
const box = (id,props={})=>({id,kind:'box',x:.35,y:.35,w:.3,h:.3,folderId:'main',folderName:'Main',...props})
const example = (containers=[row],layers=[box('a')])=>({...blankPage(),containers,layers})
const edit = (page,patch,format='square')=>{
  const before=structuredClone({page,patch})
  const updated={...page,...flowPatch(page,patch,format,'fr')}
  assert.deepEqual({page,patch},before)
  assert.ok(validLayers(updated))
  return updated
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)
const fits=l=>l.x>=0&&l.y>=0&&l.x+l.w<=1.00001&&l.y+l.h<=1.00001

test('adding, reordering and removing siblings flows in paint order around the old centre',()=>{
  const page=example([row],[box('a',{x:.2,y:.1})])
  const second=box('b',{x:.8,y:.7,w:.1,h:.1})
  const added=edit(page,{layers:[...page.layers,second]})
  const [a,b]=added.layers
  assert.ok(a.x+a.w<b.x)
  close(a.x+b.x+b.w,.7)
  close(a.y+a.h/2,b.y+b.h/2)
  close(a.y,.1)
  close(b.w,second.w)
  const reordered=edit(added,{layers:[b,a]})
  assert.ok(reordered.layers[0].x<reordered.layers[1].x)
  const one=edit(reordered,{layers:[reordered.layers[0]]})
  close(one.layers[0].x+one.layers[0].w/2,.35)
  close(one.layers[0].y+one.layers[0].h/2,.25)
})

test('a first enclosing rectangle is a regular member, switching axis and repeated sorting keep the size',()=>{
  const items=[box('a',{x:.25,y:.25,w:.5,h:.5}),box('b')]
  const vertical=edit(example([root],items),{containers:[column]})
  const [a,b]=vertical.layers
  assert.ok(a.y+a.h<b.y)
  close(a.x+a.w/2,b.x+b.w/2)
  let page=edit(vertical,{containers:[row]})
  assert.ok(page.layers[0].x+.5<page.layers[1].x)
  for(let i=0;i<8;i++)page=edit(page,{layers:page.layers.slice().reverse()})
  assert.deepEqual(page.layers.map(l=>l.w),[.5,.3])
})

test('only oversized blocks shrink and successive equal additions keep identical dimensions',()=>{
  let page=example([row],[box('a',{w:.74,x:.01})])
  for(const id of ['b','c','d']){
    page=edit(page,{layers:[...page.layers,box(id,{w:.74,x:.01})]})
    for(const [i,l] of page.layers.entries()){
      assert.ok(fits(l))
      close(l.w,page.layers[0].w)
      close(l.h/l.w,.3/.74)
      if(i)assert.ok(page.layers[i-1].x+page.layers[i-1].w<l.x)
    }
  }
  const widths=page.layers.map(l=>l.w)
  for(let i=0;i<12;i++)page=edit(page,{layers:page.layers.slice().reverse()})
  page.layers.forEach((l,i)=>close(l.w,widths[i]))
})

test('automatic layout honours nested cards as one block, sizes inner flows before their parent',()=>{
  const card=[box('image',{...nested,x:.25,y:.25,w:.2,h:.2}),box('caption',{...nested,x:.28,y:.45,w:.15,h:.1})]
  const page=example([root,child],[...card,box('outside')])
  const manual=edit(page,{containers:[row,child]})
  let [photo,note,peer]=manual.layers
  close(note.x-photo.x,.03)
  close(note.y-photo.y,.2)
  assert.ok(peer.x>photo.x+photo.w)
  const inner=edit(manual,{containers:[row,{...child,layout:'row'}]})
  ;[photo,note,peer]=inner.layers
  assert.ok(note.x>photo.x+photo.w && peer.x>note.x+note.w)
  close(note.y+note.h/2,peer.y+peer.h/2)
  const extra=box('extra',{...nested,x:.15,y:.6,w:.1,h:.1})
  const extended=edit(inner,{layers:[...inner.layers,extra]})
  const [first,second,neighbour,third]=extended.layers
  assert.ok(first.x<second.x&&second.x<third.x&&third.x+third.w<neighbour.x)
})

test('reparenting, typography, photos, rotation and other page controls survive the same patch',()=>{
  const text=box('words',{kind:'text',en:'Hello',fr:'Bonjour',size:30,bold:true,runs:{fr:[{from:0,to:3,italic:true}]} })
  delete text.h
  const photo=box('image',{kind:'image',angle:30,photo:'data:image/jpeg;base64,QQ==',cropX:.62,mask:'round',window:{start:.1,end:.5}})
  delete photo.folderId
  delete photo.folderName
  const outside={id:'unrelated',kind:'ellipse',x:.1,y:.2,w:.1,h:.1}
  const page=example([row],[text,photo,outside])
  const next=edit(page,{...moveContainer(page,{layer:'image'},'main'),duration:8},'portrait')
  const [words,image]=next.layers
  assert.equal(next.duration,8)
  assert.equal(next.layers[2],outside)
  assert.ok(words.x+words.w<image.x)
  assert.equal(image.angle,photo.angle)
  assert.equal(image.cropX,photo.cropX)
  assert.equal(image.mask,photo.mask)
  assert.equal(image.photo,photo.photo)
  assert.deepEqual(image.window,photo.window)
  assert.equal(words.size,text.size)
  assert.deepEqual(words.runs,text.runs)
  assert.equal(words.fr,text.fr)
})

test('ordinary edits, manual arrangements, disabled layouts, empty groups and locks never trigger geometry updates',()=>{
  const page=example([row],[box('a'),box('b')])
  const unchanged=[
    {fill:'#333333'},
    {layers:page.layers.map(l=>({...l,x:.7,y:.25,ink:'#918172'}))},
    {containers:[root]},
    {containers:[row,{id:'empty',name:'Unused',layout:'row'}]},
    {layers:[...page.layers,box('new',{locked:true})]},
    {containers:[{...row,name:'Renamed'}],layers:page.layers.map(l=>({...l,folderName:'Renamed'}))},
  ]
  for(const patch of unchanged)assert.equal(flowPatch(page,patch,'square','en'),patch)
  const add={layers:[...page.layers,box('new')]}
  assert.equal(flowPatch({...page,containers:[root]},add,'square','en'),add)
})

test('preferred flow options persist, reflow on explicit option change, and clear when switching Free',()=>{
  const page=example([row],[box('a',{x:.2,y:.2,w:.2,h:.18}),box('b',{x:.5,y:.5,w:.1,h:.1})])
  const patch=editContainer(page,'main','Main','row',{gap:40,align:'end'})
  assert.ok(patch)
  const updated=edit(page,patch)
  assert.deepEqual(updated.containers[0],{...row,gap:40,align:'end'})
  const [a,b]=updated.layers
  close((b.x-a.x-a.w)*1080,40)
  close(a.y+a.h,b.y+b.h)
  assert.deepEqual(JSON.parse(JSON.stringify(updated.containers)),updated.containers)
  const free=editContainer(updated,'main','Main',undefined)
  assert.deepEqual(free.containers[0],{...root,layout:undefined})
  assert.deepEqual(free.layers,updated.layers)
  assert.equal(editContainer(page,'main','Main','row',{gap:241}),undefined)
  assert.equal(editContainer(page,'main','Main','column',{align:'left'}),undefined)
  assert.equal(validContainers({...page,containers:[{...root,gap:10}]}),false)
  const renamed=editContainer(updated,'main','Renamed','row')
  assert.deepEqual(renamed.containers[0],{...row,name:'Renamed',gap:40,align:'end'})
})
