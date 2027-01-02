import assert from 'node:assert/strict'
import test from 'node:test'
import {truePeakMeter} from '../../src/features/video/truePeak.ts'
import {createTruePeakGuard,truePeakDelay} from '../../src/features/video/masterLimiter.ts'

const ceiling=10**(-1/20)
const measure=values=>{const meter=truePeakMeter();for(const v of values)meter.push(v);return meter.finish()}
function guard(left,right){
 const process=createTruePeakGuard(48000,2), input=new Float64Array(2),output=new Float64Array(2),result=[[],[]]
 for(let frame=0;frame<left.length+truePeakDelay;frame++){
  input[0]=left[frame]??0;input[1]=right[frame]??0
  process(input,output)
  if(frame>=truePeakDelay)for(let ch=0;ch<2;ch++)result[ch].push(output[ch])
 }
 return result
}
test('4x estimated intersample peak guard protects real overshoot and keeps stereo relationships',()=>{
 const left=Float32Array.from({length:8195},(_,i)=>.8*Math.sign(Math.sin(Math.PI/2*i+Math.PI/4)))
 const right=Float32Array.from(left,v=>v*.5)
 assert.ok(Math.max(...left)<ceiling)
 assert.ok(measure(left)>ceiling,'fixture has genuine intersample overshoot')
 const result=guard(left,right)
 assert.equal(result[0].length,left.length)
 assert.ok(measure(result[0])<=ceiling+1e-7)
 assert.ok(measure(result[1])<=ceiling+1e-7)
 assert.ok(result[0].every((v,i)=>Math.abs(result[1][i]-.5*v)<1e-6))
 assert.ok(result[0].some(v=>Math.abs(v)>.2),'guard must not silence input')
})
test('Quiet input is preserved exactly and large final samples are flushed, not cut',()=>{
 const left=Float32Array.from({length:35},(_,i)=>i===34?1.6:.02*Math.sin(i))
 const right=Float32Array.from(left,v=>v*.25)
 const result=guard(left,right)
 assert.deepEqual(result[0].slice(0,20),[...left.slice(0,20)])
 assert.ok(result[0].at(-1)>.2&&result[0].at(-1)<ceiling)
 assert.ok(measure(result[0])<=ceiling)
})
test('The conservative bound holds for linked stereo with changing gain and deterministic hostile samples',()=>{
 let seed=123456789
 const sample=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return ((seed/2**32)*2-1)*3}
 const left=Float32Array.from({length:12001},sample),right=Float32Array.from({length:left.length},sample)
 const result=guard(left,right)
 for(const channel of result){
  assert.ok(measure(channel)<=ceiling+1e-7)
  assert.ok(channel.every(Number.isFinite))
 }
 for(let i=0;i<left.length;i++){
  if(Math.abs(left[i])>.01&&Math.abs(right[i])>.01)assert.ok(Math.abs(result[0][i]/left[i]-result[1][i]/right[i])<1e-6)
 }
})

test('Real mixer true-peak mode is block-invariant and keeps exact final frame count',async()=>{
 const {mixBlocks,mixRate,trackSegment,readMix,pcmBlocks}=await import('../../src/features/video/audioMix.ts')
 const left=Float32Array.from({length:4803},(_,i)=>.8*Math.sign(Math.sin(Math.PI/2*i+Math.PI/4)))
 const right=Float32Array.from(left,v=>v*.5)
 const buffer={duration:left.length/mixRate,numberOfChannels:2,getChannelData:ch=>ch?right:left}
 const lane=trackSegment({...readMix({gain:1,muted:false,approved:true},buffer.duration),buffer},buffer.duration)
 const gather=(block,mode)=>{const values=[[],[]];let frame=0;for(const item of mixBlocks([lane],2,left.length,block,1,true,0,true,undefined,mode)){assert.equal(item.frame,frame);frame+=item.n;for(let ch=0;ch<2;ch++)values[ch].push(...item.plane.slice(ch*item.n,(ch+1)*item.n))}assert.equal(frame,left.length);return values}
 assert.ok(measure(gather(71,undefined)[0])>ceiling)
 const result=gather(71,'true-peak')
 assert.deepEqual(result,gather(1024,'true-peak'))
 assert.ok(measure(result[0])<=ceiling)
 const chunks=[...pcmBlocks([lane],2,left.length/mixRate,1,0,true,undefined,'true-peak')]
 const bytes=await new Blob(chunks).arrayBuffer()
 assert.equal(bytes.byteLength,left.length*4)
 const pcm=new DataView(bytes)
 const channel=Array.from({length:left.length},(_,i)=>pcm.getInt16(i*4,true)/32767)
 assert.ok(measure(channel)<=ceiling)
 assert.equal(left[0],Math.fround(.8))
})
