import {test} from 'node:test'
import assert from 'node:assert/strict'
import {layerGroup,flowGroup} from '../../src/features/layers/layerGroupGeometry.ts'
const item=(id,w,h)=>({l:{id,kind:'box',x:.2,y:.3,w:w/1080,h:h/1080,folderId:'row',folderName:'Main'},x:216,y:324,w,h})
const scene=()=>({w:1080,h:1080,items:[item('wide',200,160),item('short',100,60)]})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`)
test('preferred spacing and cross alignment reposition real frames without resizing when space permits',()=>{
 const doc=scene(),group=layerGroup(doc,doc.items[0].l)
 const [a,b]=flowGroup(doc,group,'row',group,{gap:40,align:'start'})
 close((b.x-a.x-a.w)*1080,40)
 close(a.y,b.y)
 close(a.w,200/1080);close(b.h,60/1080)
 const [c,d]=flowGroup(doc,group,'row',group,{gap:0,align:'end'})
 close(c.x+c.w,d.x)
 close(c.y+c.h,d.y+d.h)
 const [e,f]=flowGroup(doc,group,'column',group,{gap:24,align:'end'})
 close((f.y-e.y-e.h)*1080,24)
 close(e.x+e.w,f.x+f.w)
 assert.deepEqual(doc,scene())
})
test('legacy default spacing and centre unchanged; malformed and protected config cannot arrange',()=>{
 const doc=scene(),group=layerGroup(doc,doc.items[0].l)
 const legacy=flowGroup(doc,group,'row',group)
 assert.deepEqual(legacy,flowGroup(doc,group,'row',group,{gap:16,align:'center'}))
 assert.equal(flowGroup(doc,group,'row',group,{gap:-1}),undefined)
 assert.equal(flowGroup(doc,group,'row',group,{align:'left'}),undefined)
 assert.equal(flowGroup(doc,{...group,locked:true},'row',group,{gap:40}),undefined)
})
