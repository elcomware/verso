import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mixBlocks,mixRate,pcmBlocks,trackSegment,readMix} from '../../src/features/video/audioMix.ts'
import {measureMixPeak,headroomGain} from '../../src/features/video/masterHeadroom.ts'

test('Headroom measures the real unclamped overlap and lowers only the master; final native PCM stays under target',async()=>{
  const samples=Float32Array.from([.75,-.75,.75,-.75,0,0,0,0])
  const buffer={duration:8/mixRate,numberOfChannels:1,getChannelData:()=>samples}
  const lane=trackSegment({...readMix({gain:1,muted:false,approved:true},buffer.duration),buffer},buffer.duration)
  const segments=[lane,{...lane,pan:-.5}]
  const peak=await measureMixPeak(segments,buffer.duration,()=>{})
  assert.equal(peak,1.5)
  assert.equal(headroomGain(peak,1),.59)
  const blocks=[...mixBlocks(segments,2,8,3,.59)]
  assert.ok(blocks.every(b=>b.plane.every(v=>Math.abs(v)<=10**(-1/20))))
  const [pcm]=[...pcmBlocks(segments,2,buffer.duration,.59)]
  const data=new DataView(await pcm.arrayBuffer());let maximum=0
  for(let i=0;i<data.byteLength;i+=2)maximum=Math.max(maximum,Math.abs(data.getInt16(i,true))/32767)
  assert.ok(maximum<=10**(-1/20))
  assert.equal(headroomGain(peak,.2),.2,'Never raise an existing quieter master')
  assert.equal(headroomGain(0,.25),.25)
  assert.throws(()=>headroomGain(NaN,1))
  assert.equal(lane.gain,1)
  assert.deepEqual([...samples],[.75,-.75,.75,-.75,0,0,0,0])
})
test('Headroom respects stale analysis guard before and during bounded scan',async()=>{
  const samples=new Float32Array(mixRate).fill(.5)
  const buffer={duration:1,numberOfChannels:1,getChannelData:()=>samples}
  const lane=trackSegment({...readMix({gain:1,muted:false,approved:true},1),buffer},1)
  let checks=0
  await assert.rejects(measureMixPeak([lane],1,()=>{if(++checks>3)throw Error('Changed')}),/Changed/)
})
