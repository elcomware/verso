import assert from 'node:assert/strict'
import test from 'node:test'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { defaults, splitTiming, validTiming } from '../../src/features/animation/timing.ts'
import { getSceneAccess } from '../../src/features/animation/motionAccess.ts'
import { allows } from '../../src/features/plans/catalogue.ts'
import { cutScenes, resizeClip } from '../../src/features/video/clipEdits.ts'
import { newWheel, wheelViews, withWheelRadius } from '../../src/features/video/wheel/model.ts'

test('every wheel view retains fractional turns, colour, seed and zero values in a portable file',()=>{
  const doc=createProject()
  doc.videoProject=true
  for(const view of Object.keys(wheelViews)){
    for(const turns of [0,.125,3.375,6]){
      const timing={...defaults,wheel:{...newWheel(view),turns,accent:'#FFBB52',seed:0,start:0,span:8}}
      doc.pages[0].timing=timing
      assert.deepEqual(importProject(JSON.stringify(doc)).pages[0].timing,timing)
      assert.deepEqual(getSceneAccess(timing),['video.lesson'])
    }
  }
  for(const gate of ['video.lesson','video.animation'])
    assert.equal(allows('Ultimate','video.lesson',{ultimate:{[gate]:0}}),false)
})

test('wheel bounds, source exclusion and closed import schema',()=>{
  for(const change of [
    {view:'other'},{radius:9},{radius:10.5},{radius:51},{turns:undefined},{turns:-1},{turns:6.01},
    {turns:NaN},{turns:null},{accent:'red'},{accent:12},{start:-.1},{span:0},{start:8,span:1},
    {seed:1.2},{seed:-1},{seed:2**32},{other:0},
  ])assert.equal(validTiming({...defaults,wheel:{...newWheel(),...change}},5),false)
  for(const change of [
    {stage:{setting:'studio'}},{source:{asset:'A',seconds:9}},
    {lesson:{topic:'fractions',step:'ask',value:1,total:2}},
  ])assert.equal(validTiming({...defaults,wheel:newWheel(),...change},5),false)
})

test('wheel position follows the take clock across edits and holds at the end',()=>{
  const timing={...defaults,wheel:newWheel('spin')}
  const scene={id:'a',duration:12,timing}
  const [first,last]=splitTiming(timing,3,12)
  assert.deepEqual(first.timing.wheel,{...timing.wheel,start:0,span:12})
  assert.deepEqual(last.timing.wheel,{...timing.wheel,start:3,span:12})
  const [,tail]=splitTiming(last.timing,4,9)
  assert.deepEqual(tail.timing.wheel,{...timing.wheel,start:7,span:12})
  const [a,b]=cutScenes([scene],3,7,()=> 'b',false)
  assert.deepEqual(a.timing.wheel,first.timing.wheel)
  assert.deepEqual(b.timing.wheel,tail.timing.wheel)
  const extended=resizeClip(b,'end',5)
  const [,after]=splitTiming(extended.timing,7,extended.duration)
  assert.deepEqual(after.timing.wheel,{...timing.wheel,start:12,span:12})
  assert.ok(validTiming(after.timing,after.duration))
})

test('whole-film radius changes preserve other parameters and ordinary scenes for undo',()=>{
  const pages=[{timing:{...defaults,wheel:newWheel('ratio',20)}},{timing:defaults},{timing:{...defaults,wheel:newWheel('turn')}}]
  const next=withWheelRadius(pages,20)
  assert.equal(next[0],pages[0])
  assert.equal(next[1],pages[1])
  assert.deepEqual(next[2].timing.wheel,newWheel('turn',20))
  assert.deepEqual(pages[2].timing.wheel,newWheel('turn'))
})
