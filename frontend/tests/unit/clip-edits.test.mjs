import test from 'node:test'
import assert from 'node:assert/strict'
import {cutScenes,resizeClip,sourceSpans,slipLimit,slipTiming,stepSlip,rollCut,rollChoices} from '../../src/features/video/clipEdits.ts'
import {createProject,blankPage,importProject} from '../../src/features/projects/model.ts'
import {defaults,frameClock} from '../../src/features/animation/timing.ts'

function clip(asset,offset=3,length=8) {
  return {...blankPage(),duration:length,timing:{...defaults,start:offset,source:{asset,seconds:22}}}
}
const restore=pages=>importProject(JSON.stringify({...createProject(),videoProject:true,pages})).pages
test('Slip changes only source start, not duration, original identity, layer timing, scene position or other cuts',()=>{
  const page=clip('checked',2,6)
  page.timing={...page.timing,fps:24,speed:1.5,source:{asset:'checked',seconds:22,name:'original.webm',sha256:'a'.repeat(64)},
    clipGain:.7,overlay:{start:.3,end:5.8},keys:[{time:0,scale:100},{time:5.5,scale:120}],crop:{x:.5,y:.5,zoom:1.2},dissolve:.4}
  page.layers=[{kind:'text',id:'title',en:'Title',fr:'Titre',window:{start:.2,end:.7}}]
  const original=structuredClone(page),other=clip('next',1,5),clock=frameClock([page,other])
  assert.equal(slipLimit(page.timing,page.duration),13)
  const changed=slipTiming(page.timing,page.duration,9.125)
  assert.deepEqual(changed,{...page.timing,start:9.125})
  assert.strictEqual(changed.source,page.timing.source)
  assert.strictEqual(changed.keys,page.timing.keys)
  assert.strictEqual(changed.overlay,page.timing.overlay)
  assert.deepEqual(page,original)
  const reloaded=restore([{...page,timing:changed},other])
  assert.equal(reloaded[0].timing.start,9.125)
  assert.deepEqual(reloaded[0].timing.source,page.timing.source)
  assert.deepEqual(reloaded[0].layers,page.layers)
  assert.deepEqual(frameClock(reloaded).cuts,clock.cuts)
  assert.equal(frameClock(reloaded).frames,clock.frames)
  assert.equal(stepSlip(page.timing,page.duration,9.125,1),9.1875)
  assert.equal(stepSlip(page.timing,page.duration,13,1),13)
  assert.equal(stepSlip(page.timing,page.duration,0,-1),0)
  assert.strictEqual(slipTiming(page.timing,page.duration,page.timing.start),page.timing)
  for(const n of [-1,13.000001,NaN,Infinity])assert.throws(()=>slipTiming(page.timing,page.duration,n),/exceed/)
  assert.throws(()=>slipTiming(defaults,6,1),/exceed/)
  assert.equal(slipLimit({...defaults,source:{asset:'full',seconds:6}},6),0)
})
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

test('Roll only moves the adjacent verified source boundary and preserves total duration and subsequent frames',()=>{
  const a=clip('left',1,4),b=clip('right',2,5),last=clip('last',0,2)
  a.timing={...a.timing,effect:'None',source:{...a.timing.source,sha256:'a'.repeat(64)}}
  b.timing={...b.timing,effect:'None',speed:1.5,source:{...b.timing.source,sha256:'b'.repeat(64)}}
  const before=structuredClone([a,b,last]); const next=rollCut(a,b,1.2)
  assert.deepEqual(next,[{...a,duration:5.2},{...b,duration:3.8,timing:{...b.timing,start:3.8}}])
  assert.strictEqual(next[0].timing.source,a.timing.source)
  assert.strictEqual(next[1].timing.source,b.timing.source)
  assert.deepEqual([a,b,last],before)
  assert.deepEqual(frameClock([...next,last]).cuts[2],frameClock([a,b,last]).cuts[2])
  assert.equal(frameClock(next).frames,frameClock([a,b]).frames)
  assert.deepEqual(restore(next),next)
  assert.deepEqual(rollCut(a,b,-1),[{...a,duration:3},{...b,duration:6,timing:{...b.timing,start:.5}}])
  assert.strictEqual(rollCut(a,b,0)[0],a)
  assert.ok(rollChoices(a,b).includes(1.2))
  for(const invalid of [-1.4,4.1,NaN,Infinity,.03])assert.throws(()=>rollCut(a,b,invalid))
  for(const unsafe of [{...b,layers:[{kind:'text',id:'title'}]},{...b,timing:{...b.timing,overlay:{start:0,end:5}}},{...b,timing:{...b.timing,fps:24}},{...b,timing:{...b.timing,source:{asset:'legacy',seconds:22}}},{...b,en:{...b.en,title:'Scene text'}}]){
    assert.deepEqual(rollChoices(a,unsafe),[])
    assert.throws(()=>rollCut(a,unsafe,.5))
  }
})
