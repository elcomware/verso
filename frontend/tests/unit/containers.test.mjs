import test from 'node:test'
import assert from 'node:assert/strict'
import {blankPage,createProject,importProject} from '../../src/features/projects/model.ts'
import {createContainer,editContainer,validContainers,moveContainer,withoutContainer} from '../../src/features/layers/containers.ts'
import {captureLayers,duplicateLayers,pasteLayers,removeLayer,ungroup} from '../../src/features/layers/layerFolders.ts'
import {pathOf} from '../../src/features/layers/folderTree.ts'

const row={id:'row',name:'Campaign',layout:'row'}
const first={id:'first',name:'Left',parent:'row',layout:'column'}
const second={id:'second',name:'Right',parent:'row',layout:'column'}
const box={id:'sample',kind:'box',w:.25,h:.25,x:.1,y:.1}
const page=()=>({...blankPage(),layers:[box],containers:[second,first,row]})

test('empty groups survive portable import without changing the paint stack',()=>{
  const doc=createProject()
  const p=page()
  doc.pages=[p]
  const file=importProject(JSON.stringify(doc))
  assert.deepEqual(file.pages[0].containers,p.containers)
  assert.deepEqual(file.pages[0].layers,[box])
  for(const invalid of [[first],[row,row],[{...row,parent:'row'}],[{...row,layout:'float'}]]){
    const bad={...p,containers:invalid}
    assert.equal(validContainers(bad),false)
    assert.throws(()=>importProject(JSON.stringify({...doc,pages:[bad]})))
  }
})
test('rename, detach and remove the last layer without erasing the container',()=>{
  let p=page()
  p={...p,...moveContainer(p,{layer:box.id},first.id)}
  p={...p,...editContainer(p,row.id,'New name','column')}
  assert.equal(pathOf(p.layers[0])[0].name,'New name')
  assert.ok(validContainers(p))
  assert.equal(moveContainer(p,{layer:box.id,folder:row.id},first.id),undefined)
  assert.equal(moveContainer({...p,layers:[{...p.layers[0],locked:true}]},{layer:box.id},second.id),undefined)
  const moved={...p,...moveContainer(p,{layer:'',folder:second.id},first.id)}
  assert.equal(moved.containers[0].parent,first.id)
  const ungrouped={...moved,layers:ungroup(moved,first.id),containers:withoutContainer(moved,first.id,true)}
  assert.equal(ungrouped.containers[0].parent,row.id)
  assert.ok(validContainers(ungrouped))
  assert.ok(validContainers({...p,layers:removeLayer(p,p.layers[0])}))
})
test('copying an occupied row preserves its empty columns with independent identifiers',()=>{
  const p={...page(),...moveContainer(page(),{layer:box.id},first.id)}
  const l=p.layers[0]
  const scene={w:100,h:100,items:[{l,x:10,y:10,w:25,h:25,ink:'#000000'}]}
  const clip=captureLayers(p,scene,l,false,row.id)
  const result=pasteLayers(p,clip)
  assert.equal(result.containers.length,6)
  const [right,left,parent]=result.containers.slice(3)
  assert.equal(parent.name,'Campaign copy')
  assert.equal(parent.layout,'row')
  assert.equal(left.layout,'column')
  assert.equal(right.parent,parent.id)
  assert.equal(left.parent,parent.id)
  assert.equal(result.layers[1].folderId,left.id)
  assert.equal(new Set(result.containers.map(c=>c.id)).size,6)
  assert.ok(validContainers({...p,...result}))
})
test('depth checks include empty descendants when moving a branch',()=>{
  let p=page()
  let parent='first'
  for(let i=3;i<=8;i++){
    const next=createContainer(p,{id:'c'+i,parent,name:'Level '+i})
    assert.ok(next)
    p={...p,...next}
    parent='c'+i
  }
  assert.equal(createContainer(p,{id:'ninth',parent,name:'Too deep'}),undefined)
  assert.equal(moveContainer(p,{layer:'',folder:'first'},second.id),undefined)
})

test('duplicate keeps the selected layer or branch in place while a clipboard copy remains portable',()=>{
  const p={...page(),...moveContainer(page(),{layer:box.id},first.id)}
  p.containers.push({id:'empty',name:'Notes',parent:first.id})
  const l=p.layers[0]
  const scene={w:100,h:100,items:[{l,x:10,y:10,w:25,h:25,ink:'#000000'}]}
  const member=duplicateLayers(p,scene,l,true)
  const copy=member.layers[1]
  assert.equal(member.selection,copy.id)
  assert.notEqual(copy.id,l.id)
  assert.deepEqual(pathOf(copy),pathOf(l))
  assert.equal(member.folder,undefined)
  assert.equal(pasteLayers(p,captureLayers(p,scene,l,true)).layers[1].folderId,undefined)
  const branch=duplicateLayers(p,scene,l,false,first.id)
  const parent=branch.containers.find(c=>c.id===branch.folder)
  assert.notEqual(parent.id,first.id)
  assert.equal(parent.layout,'column')
  assert.equal(parent.parent,row.id)
  assert.equal(branch.layers[1].folderId,parent.id)
  assert.ok(branch.containers.some(c=>c.parent===parent.id&&c.name==='Notes'))
  assert.ok(validContainers({...p,...branch}))
  assert.equal(p.layers.length,1)
  assert.equal(p.containers.length,4)
  const locked={...p,layers:[l,{...l,id:'locked',locked:true}]}
  assert.equal(duplicateLayers(locked,scene,l,true),undefined)
})
