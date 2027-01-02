import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sceneVoices, voiceCurve, voiceAuditionRange } from '../../src/features/video/stage3d/voiceCurve.ts'
import { validStage } from '../../src/features/video/stage3d/validateStage.ts'
import { trackSegment } from '../../src/features/video/audioMix.ts'

function testTrack(signal) {
  const samples=Float32Array.from({length:48000},(_,i)=>signal(i/8000))
  const right=samples.map(v=>-v)
  return {gain:1,muted:false,start:5,trimStart:1,trimEnd:1,fadeIn:0,fadeOut:0,approved:true,
    buffer:{sampleRate:8000,duration:6,length:samples.length,numberOfChannels:2,
      getChannelData:i=>i===0?samples:right}}
}

test('Only audible voiceover lanes overlapping this scene can be matched',()=>{
  const track=testTrack(()=>1)
  const audio={start:4,projectDuration:11,tracks:{
    soundtrack:track,voice:track,'voice-2':{...track,muted:true},'voice-3':{...track,gain:0},
    'voice-4':{...track,start:8},effects:track,
  }}
  assert.deepEqual(sceneVoices(audio,1),[])
  assert.deepEqual(sceneVoices(audio,4).map(v=>v.slot),['voice'])
  assert.deepEqual(sceneVoices(audio,5).map(v=>v.slot),['voice','voice-4'])
  assert.deepEqual(sceneVoices({...audio,start:11},5),[])
})

test('Voice matching honours trim, scene offsets, silence and opposite-phase stereo',()=>{
  const source=testTrack(t=>t>2&&t<3?.25:0)
  const segment=trackSegment(source,11)
  const first=voiceCurve(segment,4,3)
  assert.equal(first.talkFrom,1)
  assert.equal(first.talkUntil,3)
  assert.equal(first.speechCurve[4],'0')
  assert.equal(first.speechCurve[45],'f')
  const next=voiceCurve(segment,6.5,4)
  assert.equal(next.talkFrom,0)
  assert.equal(next.talkUntil,2.5)
  assert.equal(next.speechCurve[3],'f')
  assert.equal(next.speechCurve[60],'0')
  assert.ok(validStage({...next,pipModel:'maya',speaker:'pip'}))
  assert.equal(voiceCurve(segment,7,2),undefined)
  assert.equal(voiceCurve(segment,9,1),undefined)
})

test('Fades affect local jaw movement and the compact result survives saving',()=>{
  const full=testTrack(()=>.5)
  const cue=voiceCurve(trackSegment({...full,fadeIn:1,fadeOut:1},11),5,4)
  assert.ok(parseInt(cue.speechCurve[1],16)<parseInt(cue.speechCurve[60],16))
  assert.ok(parseInt(cue.speechCurve.at(-2),16)<parseInt(cue.speechCurve[60],16))
  assert.ok(validStage(JSON.parse(JSON.stringify(cue))))
  assert.equal(voiceCurve(trackSegment(testTrack(()=>0),11),5,4),undefined)
})

test('Speech audition intersects the actor cue with the actual trimmed voice and scene, not the entire recording',()=>{
  const segment=trackSegment(testTrack(()=>.5),11)
  assert.deepEqual(voiceAuditionRange(segment,4,3,0,3),{from:5,until:7})
  assert.deepEqual(voiceAuditionRange(segment,4,3,2,2.6),{from:6,until:6.6})
  assert.deepEqual(voiceAuditionRange(segment,8,5,0,5),{from:8,until:9})
  for(const [start,duration,from,until] of [[0,4,0,4],[4,3,0,.5],[4,3,2,1],[4,3,NaN,3],[4,3,0,Infinity]])
    assert.equal(voiceAuditionRange(segment,start,duration,from,until),undefined)
})
