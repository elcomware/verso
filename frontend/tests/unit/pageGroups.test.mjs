import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createPageGroup,movePageToGroup,groupsOf,groupPath,renamePageGroup,moveGroupInto,movePageGroup,ungroupPages,validPageGroups,withGroupPath} from '../../src/features/projects/pageGroups.ts'
const names=pages=>pages.map(p=>p.id)
const p=(id)=>({id,data:{untouched:id}})
const g=(id,name=id)=>({id,name})
test('real nested membership, explicit move, rename, promotion and group order retain every payload',()=>{
  const old=['a','b','c','d','e'].map(p)
  let pages=createPageGroup(old,'a','',g('one','One'))
  pages=movePageToGroup(pages,'b','one')
  pages=createPageGroup(pages,'b','one',g('nested','Nested'))
  assert.deepEqual(names(pages),names(old))
  assert.deepEqual(groupPath(pages[1]).map(g=>g.id),['one','nested'])
  pages=renamePageGroup(pages,'one','Renamed')
  assert.equal(groupPath(pages[1])[0].name,'Renamed')
  pages=createPageGroup(pages,'c','',g('two','Two'))
  pages=movePageToGroup(pages,'d','two')
  pages=movePageGroup(pages,'two',-1)
  assert.deepEqual(names(pages),['c','d','a','b','e'])
  assert.deepEqual(groupsOf(pages).get('two').indices,[0,1])
  pages=moveGroupInto(pages,'nested','two')
  assert.deepEqual(names(pages),['c','d','b','a','e'])
  assert.deepEqual(groupPath(pages[2]).map(g=>g.id),['two','nested'])
  pages=ungroupPages(pages,'two')
  assert.deepEqual(groupPath(pages[2]).map(g=>g.id),['nested'])
  assert.deepEqual(names(pages),['c','d','b','a','e'])
  assert.ok(validPageGroups(pages))
  assert.deepEqual(pages.map(p=>p.data.untouched),names(pages))
  assert.deepEqual(old.map(p=>p.outlineGroups),[undefined,undefined,undefined,undefined,undefined])
})
test('continued groups remain valid in actual order; block move refuses noncontiguous membership',()=>{
  const pages=[withGroupPath(p('a'),[g('one')]),p('b'),withGroupPath(p('c'),[g('one')]),p('d')]
  assert.ok(validPageGroups(pages))
  assert.equal(movePageGroup(pages,'one',1),undefined)
  assert.deepEqual(names(pages),['a','b','c','d'])
  assert.equal(groupsOf(pages).get('one').indices.length,2)
})
test('portable validation rejects conflicting names/parents, invalid IDs, cycles, depth, legacy groups',()=>{
  const a=withGroupPath(p('a'),[g('root'),g('child')])
  for(const invalid of [
    [a,withGroupPath(p('b'),[g('root','Other')])],
    [a,withGroupPath(p('b'),[g('other'),g('child')])],
    [withGroupPath(p('a'),[g('root'),g('root')])],
    [withGroupPath(p('a'),['a','b','c','d','e'].map(x=>g(x)))],
    [withGroupPath(p('a'),[g('bad id')])],
    [withGroupPath(p('a'),[g('ok','bad\nname')])],
    [{id:'a',outlineGroups:[]}],
    [{id:'a',outlineGroups:null}],
  ]) assert.equal(validPageGroups(invalid),false)
  assert.equal(validPageGroups([a],1),false)
  assert.ok(validPageGroups([p('a')],1))
  assert.equal(moveGroupInto([a],'root','child'),undefined)
})
