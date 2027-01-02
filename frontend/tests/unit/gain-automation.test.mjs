import test from 'node:test'
import assert from 'node:assert/strict'
import {automationLevel,gainAutomation,readMix,trackSegment,mixBlocks,mixRate,musicDuckEnvelope} from '../../src/features/video/audioMix.ts'
import {cutAudio,moveAudio,trimAudio,splitAudio} from '../../src/features/video/audioCuts.ts'
const points=[{at:0,gain:.25},{at:1,gain:1},{at:2,gain:0}]
const buffer={duration:3,sampleRate:mixRate,length:3*mixRate,numberOfChannels:1,getChannelData:()=>new Float32Array(3*mixRate).fill(.5)}
const original=new File(['original'],'test.wav',{type:'audio/wav'})
const track=(patch={})=>({...readMix({gain:1,muted:false,approved:true,gainCurve:points,...patch},buffer.duration),buffer,file:original})
test('source-time curve validates strict shape, bounded points, duration and intentional zeros',()=>{
 assert.deepEqual(readMix(track(),3).gainCurve,points)
 assert.equal(readMix({gain:1,muted:false},3).gainCurve,undefined)
 for(const gainCurve of [null,{},[],[{at:0,gain:0},{at:0,gain:1}],[{at:2,gain:1},{at:1,gain:1}],[{at:4,gain:1}],[{at:0,gain:Infinity}],[{at:-1,gain:.5}],[{at:0,gain:1.1}],[{at:0,gain:1,extra:true}],Array.from({length:33},(_,i)=>({at:i/20,gain:1}))])
  assert.throws(()=>readMix({gain:1,muted:false,gainCurve},3))
})
test('timeline move and trim preserve source-time values and seek interpolation',()=>{
 const t=track({start:4,trimStart:.5}),seg=trackSegment(t,10)
 assert.equal(automationLevel(seg,4),.625)
 assert.equal(automationLevel(seg,4.5),1)
 assert.equal(automationLevel(seg,5.5),0)
 assert.deepEqual([...gainAutomation(seg,4.25,5.25)],[{time:4.25,gain:.8125},{time:4.5,gain:1},{time:5.25,gain:.25}])
 const moved=moveAudio(t,6)
 assert.equal(moved.file,original);assert.deepEqual(moved.mix.gainCurve,points)
 const trimmed=trimAudio(t,4.5,6)
 assert.equal(trimmed.file,original);assert.deepEqual(trimmed.mix.gainCurve,points)
 const [left,right]=splitAudio(t,4.5)
 assert.equal(left.file,original);assert.equal(right.file,original)
 assert.deepEqual(left.mix.gainCurve,points);assert.deepEqual(right.mix.gainCurve,points)
})
test('shared PCM clock applies exact interpolated automation and not the source bytes',()=>{
 const s=trackSegment(track(),3)
 const blocks=[...mixBlocks([s],1,3*mixRate,mixRate)]
 assert.ok(Math.abs(blocks[0].plane[0]-.125)<1e-6)
 assert.ok(Math.abs(blocks[0].plane[mixRate/2]-.3125)<1e-6)
 assert.ok(Math.abs(blocks[1].plane[0]-.5)<1e-6)
 assert.ok(Math.abs(blocks[1].plane[mixRate/2]-.25)<1e-6)
 assert.equal(blocks[2].plane[0],0)
 assert.equal(track().file,original)
})
test('voice activity and discontinuous edit respect the audible level',async()=>{
 const music={...trackSegment(track({gainCurve:[{at:0,gain:1}]}),3),role:'soundtrack'}
 const quiet={...trackSegment(track({gainCurve:[{at:0,gain:0}]}),3),role:'voice'}
 assert.equal(musicDuckEnvelope([music,quiet],3,12),undefined)
 const t=track(),edited=cutAudio(t,1,2)
 assert.notEqual(edited.file,original);assert.equal(edited.mix.gainCurve,undefined)
 const view=new DataView(await edited.file.arrayBuffer())
 assert.ok(Math.abs(view.getInt16(44,true)-4096)<=1)
 assert.equal(view.getInt16(44+mixRate*2,true),0)
})
