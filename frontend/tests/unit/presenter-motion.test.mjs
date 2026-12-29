import { test } from 'node:test'
import assert from 'node:assert/strict'
import {play,elbow} from '../../src/features/video/premium/motion.ts'
import {validStage} from '../../src/features/video/stage3d/validateStage.ts'
import {voiceCurve} from '../../src/features/video/stage3d/voiceCurve.ts'
import {trackSegment} from '../../src/features/video/audioMix.ts'
import {defaults,splitTiming} from '../../src/features/animation/timing.ts'
import {presenters,wear} from '../../src/features/video/characters/wardrobe.ts'

test('presenter replay, seeking, speech gaps and blinks use the project clock',()=>{
  for(const actor of presenters){
    const s=wear({setting:'studio',speechCurve:'0ff00',speechShape:'0a802',talkFrom:1,talkUntil:5},'pip',actor)
    assert.ok(validStage(s))
    assert.equal(play(s,.1,9).jaw,0)
    assert.ok(play(s,.95,9).blink>.94)
    const speaking=play(s,2,9)
    assert.ok(speaking.jaw>.95&&speaking.round>.5)
    assert.equal(play(s,5,9).jaw,0)
    assert.ok(play(s,6.8,9).yaw<-.15)
    assert.deepEqual(play(s,2,9),speaking)
    assert.equal(play({...s,speaker:'none'},2,9).jaw,0)
    assert.equal(play({...s,pip:'reach'},2,9).show,false)
    const [,b]=splitTiming({...defaults,stage:s},3,9)
    assert.equal(b.timing.stage.speechShape,'802')
    assert.ok(validStage(b.timing.stage))
    assert.equal(validStage({...s,speechShape:'080'}),false)
    assert.equal(validStage({...s,speechShape:'080xz'}),false)
  }
})

test('equally loud signals at different frequencies affect mouth shape independently',()=>{
  function speech(freq){
    const channel=Float32Array.from({length:48000},(_,i)=>Math.sin(2*Math.PI*freq*i/48000))
    const track={gain:1,muted:false,start:0,trimStart:0,trimEnd:0,fadeIn:0,fadeOut:0,approved:true,
      buffer:{sampleRate:48000,duration:1,length:48000,numberOfChannels:1,getChannelData:()=>channel}}
    return voiceCurve(trackSegment(track,1),0,1)
  }
  const low=speech(160),high=speech(4000)
  assert.ok(low.speechShape[14]>high.speechShape[14])
  assert.equal(low.speechCurve[14],high.speechCurve[14])
})
test('wrist constraint keeps bones connected and constant length',()=>{
  const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
  for(const side of [-1,1]){
    for(let i=0;i<360;i++){
      const a=[0,500,0],b=[side*130*Math.cos(i/60),650+90*Math.sin(i/60),330]
      const e=elbow(a,b,side,264)
      assert.ok(Math.abs(dist(a,e)-264)<.00001)
      assert.ok(Math.abs(dist(e,b)-264)<.00001)
    }
  }
})
