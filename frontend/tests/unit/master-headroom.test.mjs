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

test('Integrated gated loudness is calibrated to 1 kHz, is stereo linked and reflects the exact master gain',async()=>{
  const {measureMix}=await import('../../src/features/video/masterHeadroom.ts')
  assert.equal(typeof measureMix,'function')
  const samples=Float32Array.from({length:3*mixRate},(_,i)=>.1*Math.sin(2*Math.PI*1000*i/mixRate))
  const buffer={duration:3,numberOfChannels:1,getChannelData:()=>samples}
  const lane=trackSegment({...readMix({gain:1,muted:false,approved:true},3),buffer},3)
  const mono=await measureMix([lane],3,()=>{})
  // The independently calibrated 48 kHz 1 kHz tone at -20 dBFS peak is -23.0 LUFS.
  assert.ok(Math.abs(mono.loudnessAtGain(1)+23)<.15)
  assert.ok(Math.abs(mono.loudnessAtGain(.5)-mono.loudnessAtGain(1)-20*Math.log10(.5))<.001)
  assert.equal(mono.loudnessAtGain(0),undefined)
  assert.ok(Math.abs(mono.peak-.1)<1e-6)
  const stereo=await measureMix([{...lane,buffer:{...buffer,numberOfChannels:2}}],3,()=>{})
  assert.ok(Math.abs(stereo.loudnessAtGain(1)-mono.loudnessAtGain(1)-10*Math.log10(2))<.001)
  assert.equal((await measureMix([lane],.2,()=>{})).loudnessAtGain(1),undefined)
  const quiet=await measureMix([{...lane,gain:1e-5}],3,()=>{})
  assert.equal(quiet.loudnessAtGain(1),undefined,'No gated blocks is unavailable, not a fictitious target')
})

test('4x interpolated meter detects inter-sample peaks missed by the original 48 kHz sample meter',async()=>{
 const {measureMix}=await import('../../src/features/video/masterHeadroom.ts')
 const samples=Float32Array.from({length:mixRate},(_,i)=>Math.min(1,i/2400,(mixRate-i-1)/2400)*.9*Math.sin(Math.PI*i/2+Math.PI/4))
 const buffer={duration:1,numberOfChannels:1,getChannelData:()=>samples}
 const lane=trackSegment({...readMix({gain:1,muted:false,approved:true},1),buffer},1)
 const m=await measureMix([lane],1,()=>{})
 assert.ok(Math.abs(m.peak-.9/Math.SQRT2)<.00001)
 assert.ok(m.truePeak>.87&&m.truePeak<.94,'Measured interpolated peak must approach the real .9 sine amplitude: '+m.truePeak)
 assert.ok(20*Math.log10(m.truePeak/m.peak)>2.6,'Inter-sample error is detected')
 assert.ok(headroomGain(Math.max(m.peak,m.truePeak),1)*m.truePeak<=10**(-1/20))
})
