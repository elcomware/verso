import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogue } from '../../src/features/creative/catalogue.ts'
import { topics, interpret, ideaPalette, styles } from '../../src/features/creative/ideaTopics.ts'
import { validBrand } from '../../src/features/brand/brand.ts'

test('the bilingual idea dictionary resolves every illustration and step through the shared catalogue',()=>{
  const vectors=new Set(catalogue.filter(e=>e.kind==='vector'&&!e.pack).map(e=>e.asset.id))
  for(const topic of Object.values(topics)){
    assert.ok(vectors.has(topic.artwork))
    assert.equal(topic.steps.length,3)
    for(const step of topic.steps){
      assert.ok(vectors.has(step.symbol))
      for(const text of [...step.label,...step.note,...topic.title,...topic.intro])assert.ok(text.trim())
    }
  }
})

test('brief words select the topic, medium and artwork in either language',()=>{
  assert.deepEqual(interpret('Carrousel vintage pour une école'),{topic:'Campus life',kind:'carousel',style:'vintage'})
  assert.deepEqual(interpret('Modern fragrance poster with photo'),{topic:'The ritual',kind:'poster',artwork:'photo',style:'modern'})
  assert.deepEqual(interpret('Schéma du processus de travail'),{topic:'studio',kind:'diagram'})
  assert.deepEqual(interpret('unmatched'),{})
})

test('fresh batches rotate colours unless a saved palette is active',()=>{
  for(const style of Object.keys(styles)){
    const first=Array.from({length:4},(_,i)=>ideaPalette({style},i,0))
    assert.equal(new Set(first.map(p=>p.accent)).size,4)
    assert.ok(first.every(validBrand))
    assert.notDeepEqual(ideaPalette({style},0,1),first[0])
    const brand={...first[0],name:'Test',logo:'data:image/png;base64,/9j/'}
    assert.deepEqual(ideaPalette({style},1,1,brand),{...brand,logo:''})
    assert.equal(brand.logo,'data:image/png;base64,/9j/')
  }
})
