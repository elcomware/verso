import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {validLayers} from '../../src/features/layers/layers.ts'
import {capabilities} from '../../src/features/layers/properties.ts'
import {layersAt} from '../../src/features/animation/timing.ts'
import {entrancePhase} from '../../src/features/animation/entrance.ts'
import {sizeFromGrip,grips} from '../../src/features/canvas/geometry.ts'
const cases=JSON.parse(readFileSync(new URL('../../../internal/domain/project/testdata/layer-properties.json',import.meta.url)))
test('every layer kind agrees with the project storage contract',()=>{
  assert.deepEqual(Object.keys(capabilities).sort(),cases.valid.map(l=>l.kind).sort())
  for(const [key,rows] of Object.entries(cases))for(const l of rows){
    assert.equal(validLayers({layers:[{...l,id:'test'}]}),key==='valid',JSON.stringify(l))
  }
  for(const row of [{shadowX:NaN},{frameWidth:Infinity},{mirrorY:1},{lockRatio:null},{textureInk:0}]){
    assert.equal(validLayers({layers:[{kind:'box',id:'x',...row}]}),false)
  }
})
test('entrances begin inside the layer window without modifying the source artwork',()=>{
  const l={kind:'box',id:'x',window:{start:.25,end:.75},entrance:'slide',entranceDelay:500,entranceDuration:1000}
  const page={layers:[l],duration:8}
  const frame=t=>layersAt(page,t).layers[0]
  assert.equal(frame(1).hidden,true)
  assert.equal(frame(2.4)[entrancePhase],0)
  assert.equal(frame(3)[entrancePhase],.875)
  assert.equal(frame(3.5),l)
  assert.equal(frame(6).hidden,true)
  assert.equal(JSON.stringify(frame(3)),JSON.stringify(l))
  assert.equal(l[entrancePhase],undefined)
})
test('a locked shape keeps proportions on a single edge resize',()=>{
  const it={x:200,y:200,w:300,h:120,l:{kind:'box',lockRatio:true}}
  const result=sizeFromGrip(it,grips[3],100,0,1000,1000)
  assert.equal(result.w,.4)
  assert.equal(result.h,.16)
})
test('size limits constrain direct and proportional resizing',()=>{
  const l={kind:'box',limits:{minW:.2,maxW:.5,minH:.08,maxH:.16}}
  const it={x:200,y:200,w:300,h:120,l}
  assert.equal(sizeFromGrip(it,grips[3],600,0,1000,1000).w,.5)
  assert.equal(sizeFromGrip(it,grips[3],-600,0,1000,1000).w,.2)
  l.lockRatio=true
  const limited=sizeFromGrip(it,grips[3],600,0,1000,1000)
  assert.equal(limited.w,.4)
  assert.equal(limited.h,.16)
})
