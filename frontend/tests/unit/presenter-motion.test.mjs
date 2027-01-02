import { test } from 'node:test'
import assert from 'node:assert/strict'
import {play,elbow} from '../../src/features/video/premium/motion.ts'
import {penPose,bookPose} from '../../src/features/video/premium/staging.ts'
import {validStage} from '../../src/features/video/stage3d/validateStage.ts'
import {voiceCurve} from '../../src/features/video/stage3d/voiceCurve.ts'
import {trackSegment} from '../../src/features/video/audioMix.ts'
import {defaults,splitTiming} from '../../src/features/animation/timing.ts'
import {presenters,wear} from '../../src/features/video/characters/wardrobe.ts'
import {setPresenterStyle} from '../../src/features/video/stage3d/characterDirection.ts'

const withProps=(stage,person)=>setPresenterStyle(wear(stage,'pip',person),'illustration')

test('presenter replay, seeking, speech gaps and blinks use the project clock',()=>{
  for(const actor of presenters){
    const s=withProps({setting:'studio',speechCurve:'0ff00',speechShape:'0a802',talkFrom:1,talkUntil:5},actor)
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

test('presenter sleeves keep a visible forearm and follow the two prop contacts',()=>{
  for(const person of presenters){
    for(const pip of ['idle','reach','point','look','wave']){
      const stage={...withProps({setting:'studio'},person),pip,speechCurve:'f0d080f4'.repeat(34)}
      const length=person.look.edition==='ada'?264:279
      for(let frame=0;frame<=270;frame++){
        const p=play(stage,frame/30,9)
        const arms=p.ada?[{...penPose(p),side:-1}]:bookPose(p).arms
        for(const {shoulder,wrist,side} of arms){
          const joint=elbow(shoulder,wrist,side,length)
          for(const end of [shoulder,wrist]){
            const d=joint.map((x,i)=>x-end[i])
            assert.ok(Math.abs(Math.hypot(...d)-length)<.001)
            assert.ok(Math.hypot(d[0],d[1])>80,'Arm folded into camera at '+frame+' '+person.look.name+' '+pip)
          }
        }
        if(p.ada){
          const {angle,wristAngle}=penPose(p)
          assert.ok(Math.abs(angle-wristAngle-Math.PI/5)<=.61)
        }else{
          const {roll,arms,left,ly,right,ry,x,y}=bookPose(p)
          for(const {side,wrist:[wx,wy]} of arms){
            const u=(wx-x)*Math.cos(roll)+(wy-y)*Math.sin(roll)
            const v=(wy-y)*Math.cos(roll)-(wx-x)*Math.sin(roll)
            assert.ok(Math.abs(u-(side<0?left-16:right+12))<.001)
            assert.ok(Math.abs(v-(side<0?ly+3:ry+8))<.001)
          }
        }
      }
    }
  }
})

test('a single syllable moves the mouth without jerking the arms',()=>{
  const s=withProps({setting:'studio',speechCurve:'0'.repeat(30)+'f'+'0'.repeat(30)},presenters[0])
  const central=play(s,1,2)
  assert.ok(central.jaw>.3)
  assert.ok(central.beat<.12)
  assert.deepEqual(play(s,1,2),central)
})

test('Legacy and reduced speech intensity use identical action clocks in premium illustration',()=>{
  const scene=withProps({setting:'studio',talkFrom:1,talkUntil:5,speechCurve:'fffff',speechShape:'fffff'},presenters[0])
  const original=play(scene,2,6),quiet=play({...scene,speechIntensity:.7},2,6)
  assert.ok(original.jaw>.9&&original.round>.9)
  assert.equal(quiet.jaw,original.jaw*.7)
  assert.equal(quiet.round,original.round*.7)
  assert.equal(quiet.beat,original.beat)
  assert.equal(quiet.draw,original.draw)
  assert.equal(play({...scene,speechIntensity:0},2,6).jaw,0)
})

test('Premium prop actions have an independent speed from camera fraction and speech clock',()=>{
  const scene=withProps({setting:'studio',pip:'point',talkFrom:0,talkUntil:6,speechCurve:'fffff',speechShape:'fffff'},presenters[0])
  const base=play(scene,1,6),fast=play({...scene,pipActionSpeed:1.5},1,6)
  assert.equal(fast.f,base.f)
  assert.equal(fast.actionF,.25)
  assert.equal(fast.draw,play(scene,1.5,6).draw)
  assert.notEqual(fast.draw,base.draw)
  for(const key of ['jaw','round','beat','blink','breathe','t'])assert.equal(fast[key],base[key],key)
})
