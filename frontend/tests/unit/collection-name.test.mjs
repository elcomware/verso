import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createProject,importProject,validCollectionName} from '../../src/features/projects/model.ts'

test('collection metadata is optional portable page data, not authored copy or brand',()=>{
  const source=createProject()
  const project={...source,pages:[{...source.pages[0],collectionName:'Resort 27'}]}
  const restored=importProject(JSON.stringify(project))
  assert.equal(restored.pages[0].collectionName,'Resort 27')
  assert.deepEqual(restored.pages[0].en,source.pages[0].en)
  assert.deepEqual(restored.pages[0].fr,source.pages[0].fr)
  assert.deepEqual(restored.pages[0].brand,source.pages[0].brand)
  assert.equal(importProject(JSON.stringify(source)).pages[0].collectionName,undefined)
  for(const bad of [' ', 'name ', 'one\ntwo','x\u007fy','x\u0085y','a'.repeat(81),'😀'.repeat(41),42,{},null]){
    assert.equal(validCollectionName(bad),false)
    assert.throws(()=>importProject(JSON.stringify({...project,pages:[{...project.pages[0],collectionName:bad}]})))
  }
  assert.ok(validCollectionName('Été 2027'))
  assert.ok(validCollectionName(undefined))
})
