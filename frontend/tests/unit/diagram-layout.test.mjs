import {test} from 'node:test'
import assert from 'node:assert/strict'
import {layoutDiagram} from '../../src/features/datagraphics/diagramLayout.ts'
const node=(id,x,y)=>({l:{id,kind:'box',x:x/1000,y:y/1000,w:.1,h:.05,visual:{kind:'block'}},x,y,w:100,h:50})
const edge=(id,from,to)=>({l:{id,kind:'box',visual:{kind:'connector',from,to}},x:0,y:0,w:1,h:1})
function scene(){
 return {w:1000,h:1000,items:[node('a',200,200),node('b',220,350),node('c',450,650),node('d',120,650),node('unrelated',800,800),edge('1','a','b'),edge('2','b','c'),edge('3','b','d'),edge('4','c','b')]}
}
test('layout follows actual graph incl retry, keeps node sizes and unrelated members',()=>{
 const before=scene(),result=layoutDiagram(before,'b','vertical',32)
 assert.ok(result.ok)
 assert.equal(result.positions.size,4)
 assert.ok(!result.positions.has('unrelated'))
 const {positions:p}=result
 assert.ok(p.get('a').y<p.get('b').y)
 assert.ok(p.get('b').y<p.get('c').y)
 assert.equal(p.get('c').y,p.get('d').y)
 assert.ok(Math.abs(p.get('d').x-p.get('c').x)>=.132-1e-9)
 assert.deepEqual(before,scene(),'analysis cannot mutate the scene')
})
test('rejects locked or grouped connected blocks and insufficient room',()=>{
 const locked=scene();locked.items[2].l.locked=true
 assert.deepEqual(layoutDiagram(locked,'a','vertical',32),{ok:false,reason:'protected'})
 const grouped=scene();grouped.items[2].l.folderId='g'
 assert.deepEqual(layoutDiagram(grouped,'a','vertical',32),{ok:false,reason:'protected'})
 assert.deepEqual(layoutDiagram(scene(),'a','horizontal',120),{ok:false,reason:'space'})
 assert.deepEqual(layoutDiagram(scene(),'unrelated','vertical',32),{ok:false,reason:'single'})
})
