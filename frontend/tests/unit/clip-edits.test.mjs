import test from 'node:test'
import assert from 'node:assert/strict'
import {cutScenes,resizeClip,sourceSpans} from '../../src/features/video/clipEdits.ts'
import {createProject,blankPage,importProject} from '../../src/features/projects/model.ts'
import {defaults} from '../../src/features/animation/timing.ts'

function clip(asset,offset=3,length=8) {
  return {...blankPage(),duration:length,timing:{...defaults,start:offset,source:{asset,seconds:22}}}
}
const restore=pages=>importProject(JSON.stringify({...createProject(),videoProject:true,pages})).pages
test('Long uploads preserve every complete tenth with no unplayable short tail',()=>{
  assert.deepEqual(sourceSpans(15.6),[{start:0,duration:7.8},{start:7.8,duration:7.8}])
  for(const length of [1,14.9,15,15.1,30,30.04,44.99,1199.9,1200]){
    let time=0
    for(const {start,duration} of sourceSpans(length)){
      assert.ok(duration>=1&&duration<=15)
      assert.equal(start,time/10)
      time+=Math.round(duration*10)
    }
    assert.equal(time,Math.floor(length*10))
  }
  for (const length of [NaN,Infinity,.9,86401])assert.throws(()=>sourceSpans(length))
})
test('A middle cut is reversible, gives the right half a fresh ID and keeps the original source clock',()=>{
  const original=clip('waves')
  original.timing.speed=1.5
  original.timing.overlay={start:1.2,end:7}
  const half=restore(cutScenes([original],2.2,4.5,()=>blankPage().id,false))
  assert.notEqual(half[0].id,half[1].id)
  assert.equal(half[0].id,original.id)
  assert.deepEqual(half.map(p=>p.duration),[2.2,3.5])
  assert.deepEqual(half.map(p=>p.timing.start),[3,9.75])
  assert.deepEqual(half[1].timing.overlay,{start:0,end:2.5})
  assert.equal(original.duration,8)
  assert.equal(original.timing.start,3)
})
test('A range can span several clips and multiple edge drags stay inside source bounds',()=>{
  const original=['day','sea','dusk'].map(k=>clip(k))
  const pages=restore(cutScenes(original,5,17.2,()=>blankPage().id,false))
  assert.deepEqual(pages.map(p=>[p.timing.source.asset,p.duration,p.timing.start]),[['day',5,3],['dusk',6.8,4.2]])
  const extended=resizeClip(pages[1],'start',-8)
  assert.equal(extended.timing.start,0)
  assert.equal(extended.duration,11)
  const shortened=resizeClip(extended,'end',-3)
  assert.equal(restore([shortened])[0].duration,8)
  assert.equal(resizeClip(clip('evening',15,6),'end',2).duration,7)
  assert.throws(()=>cutScenes(original,.5,3,()=>'',false))
  assert.throws(()=>cutScenes(original,0,24,()=>'',false))
})
