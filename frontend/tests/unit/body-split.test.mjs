import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,splitTiming,validTiming} from '../../src/features/animation/timing.ts'
import {wear,presenters} from '../../src/features/video/characters/wardrobe.ts'
import {bodyActions,validStage} from '../../src/features/video/stage3d/validateStage.ts'
import {setCast,localVoice,matchVoice,setPresenterAction,setPresenterStyle} from '../../src/features/video/stage3d/characterDirection.ts'
import {performanceAt,footwork,takeClock} from '../../src/features/video/native/pose.ts'
import {cutScenes,resizeClip} from '../../src/features/video/clipEdits.ts'

const original=wear({setting:'studio',talkFrom:.52,talkUntil:8.1,speechCurve:'0acd90f',speechShape:'8bd5504',speechArticulation:'0123456'},'pip',presenters[0])
const take=stage=>({...defaults,stage})
function compare(segment,source,start,times){
  const {timing,duration}=JSON.parse(JSON.stringify(segment))
  assert.ok(validTiming(timing,duration))
  const {stage}=timing
  for(const time of times){
    // The camera, shoe anchors and the complete speaking pose must agree
    // with the uncut source, including when scrubbing backwards.
    assert.deepEqual(takeClock(stage,time,duration),takeClock(source,start+time,9))
    assert.deepEqual(footwork(stage,time,duration),footwork(source,start+time,9))
    assert.deepEqual(performanceAt(stage,time,duration),performanceAt(source,start+time,9))
  }
}

test('splitting twice keeps the original walk, blink, gesture, voice and camera clocks',()=>{
  for(const pip of bodyActions)for(const move of ['dolly','pull']){
    const stage={...original,pip,move}
    if(move==='dolly')delete stage.talkUntil
    const [a,b]=splitTiming(take(stage),3,9)
    const [c,d]=splitTiming(b.timing,2,b.duration)
    compare(a,stage,0,[2.99,.94,0,3])
    compare(c,stage,3,[2,1.61,1/60,0])
    compare(d,stage,5,[0,.52,3.09,3.33,4])
    assert.deepEqual(performanceAt(c.timing.stage,2,2),performanceAt(d.timing.stage,0,4))
  }
})

test('removing a range and trimming either edge preserve the correct source frames',()=>{
  const page={id:'a',duration:9,timing:take(original)}
  const [a,b]=cutScenes([page],2,5,()=> 'b',false)
  compare(a,original,0,[0,.5,1.98])
  compare(b,original,5,[0,.25,2.47])
  compare(resizeClip(b,'start',1),original,6,[0,.5,2.96])
  compare(resizeClip(b,'end',-1),original,5,[0,.5,2.96])
})

test('re-matching changes only the voice clock, the new segment can be cut again',()=>{
  const [,b]=splitTiming(take(original),3,9)
  const stage=b.timing.stage
  const local=localVoice(stage,6)
  assert.equal(local.talkFrom,0)
  assert.equal(local.talkUntil,5.1)
  assert.ok(validStage(local))
  const voiced=matchVoice(stage,{talkFrom:1,talkUntil:3,speechCurve:'0f0',speechShape:'0f0',speechArticulation:'030'})
  assert.ok(validStage(voiced))
  assert.equal(voiced.voiceStart,undefined)
  assert.equal(performanceAt(voiced,.5,6).expression.jaw,0)
  assert.ok(performanceAt(voiced,2,6).expression.jaw>.8)
  assert.equal(performanceAt(voiced,3.5,6).expression.jaw,0)
  assert.deepEqual(footwork(voiced,2,6),footwork(original,5,9))
  const [,c]=splitTiming(take(voiced),2,6)
  assert.deepEqual(performanceAt(c.timing.stage,.125,4),performanceAt(voiced,2.125,6))
  const greet=setPresenterAction(stage,'wave')
  assert.equal(greet.takeStart,undefined)
  assert.equal(greet.takeDuration,undefined)
  assert.equal(greet.voiceStart,3)
  assert.ok(validStage(greet))
  assert.equal(performanceAt(greet,1,6).expression.jaw,performanceAt(original,4,9).expression.jaw)
  for(const classic of [setCast(stage,'pip','maya'),setPresenterStyle(stage,'illustration')]){
    assert.ok(validStage(classic))
    for(const field of ['takeStart','takeDuration','voiceStart'])assert.ok(!Object.hasOwn(classic,field))
    assert.equal(classic.talkUntil,5.1)
  }
})

test('a longer replacement voice continues past the last frame of a trimmed take',()=>{
  const [,tail]=splitTiming(take(original),7,9)
  const {timing,duration}=resizeClip(tail,'end',3)
  assert.equal(duration,5)
  const voiced=matchVoice(timing.stage,{talkFrom:0,talkUntil:5,speechCurve:'00f00',speechShape:'00f00',speechArticulation:'00300'})
  const at=t=>performanceAt(voiced,t,duration)
  const held=at(2).pose
  for(const t of [2.5,3.75,4.5,5]){
    assert.deepEqual(at(t).pose,held)
    assert.deepEqual(takeClock(voiced,t,duration),{t:9,duration:9})
  }
  assert.ok(at(2.5).expression.jaw>.8)
  assert.ok(at(2.5).expression.round>.8)
  assert.equal(at(4.5).expression.jaw,0)
  assert.equal(at(4.5).expression.seal,1)
})

test('source metadata is exclusive to full bodies and articulation symbols are bounded',()=>{
  for(const bad of [{takeStart:2},{takeDuration:0},{takeStart:86401,takeDuration:3},{takeStart:-1,takeDuration:3},
    {takeDuration:Infinity},{takeDuration:'5'},{voiceStart:-1},{voiceStart:86401},
    {speechArticulation:'0123457'},{speechArticulation:'012345f'},{speechArticulation:'012345'}]){
    assert.equal(validStage({...original,...bad}),false)
  }
  assert.equal(validStage({voiceStart:0,talkUntil:2}),false)
  assert.equal(validStage({takeDuration:9}),false)
})

test('cutting a held final pose keeps the body and the voice on one clock',()=>{
  // A scene stretched past its take holds the last pose. The second half of
  // a cut in that hold starts past the end of the take.
  for(const voice of [{talkUntil:9},matchVoice(original,{talkFrom:.5,talkUntil:2.6,speechCurve:'1f7',speechShape:'804',speechArticulation:'563'})]){
    const [,b]=splitTiming(take({...original,...voice}),7.4,9)
    const long=4.1
    for(const at of [1.2,2.3]){
      const [left,right]=splitTiming(b.timing,at,long)
      assert.ok(validTiming(right.timing,right.duration))
      for(const t of [0,.4,1.6])assert.deepEqual(
        performanceAt(right.timing.stage,t,right.duration),performanceAt(b.timing.stage,at+t,long))
      for(const t of [0,at])assert.deepEqual(
        performanceAt(left.timing.stage,t,left.duration),performanceAt(b.timing.stage,t,long))
    }
  }
})
