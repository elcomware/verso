import assert from 'node:assert/strict'
import test from 'node:test'
import {mixBlocks,readMix,trackSegment} from '../../src/features/video/audioMix.ts'
import {defaultEq,eqResponse} from '../../src/features/video/parametricEq.ts'
const rate=48000,frames=2*rate
const bands=defaultEq.map((b,i)=>({...b,db:[-9,6,-6][i],q:[1,1,2][i]}))
const track=(eq,buffer)=>({file:{name:'diagnostic.wav'},buffer,gain:.5,approved:true,muted:false,start:0,trimStart:0,trimEnd:0,fadeIn:0,fadeOut:0,eq})
const buffer={duration:2,length:frames,sampleRate:rate,numberOfChannels:2,getChannelData:ch=>Float32Array.from({length:frames},(_,n)=>.06*Math.sin(2*Math.PI*(ch?1400:160)*n/rate))}
function rendered(eq,block){
 const segment=trackSegment(track(eq,buffer),2)
 const result=[new Float32Array(frames),new Float32Array(frames)]
 for(const {frame,n,plane} of mixBlocks([segment],2,frames,block,1,false))for(let ch=0;ch<2;ch++)result[ch].set(plane.subarray(ch*n,(ch+1)*n),frame)
 return result
}
const peak=(samples,hz)=>{
 let s=0,c=0,n=0;for(let i=rate;i<samples.length;i++,n++){s+=samples[i]*Math.sin(2*Math.PI*hz*i/rate);c+=samples[i]*Math.cos(2*Math.PI*hz*i/rate)}
 return 2*Math.hypot(s,c)/n
}
test('non-destructive track EQ affects mix and true independent channels, persists settings, matches response across block boundaries',()=>{
 const mix=readMix(track(bands,buffer),2)
 assert.deepEqual(mix.eq,bands)
 const before=rendered(undefined,900),after=rendered(bands,900),different=rendered(bands,16384)
 assert.deepEqual(after,different)
 for(const [ch,hz] of [[0,160],[1,1400]]){
  assert.ok(Math.abs(20*Math.log10(peak(after[ch],hz)/peak(before[ch],hz))-eqResponse(bands,hz,rate))<.05)
 }
 assert.deepEqual(rendered(defaultEq,900),before)
 assert.equal(readMix(track(defaultEq,buffer),2).eq,undefined)
 assert.throws(()=>readMix(track([{...bands[0],hz:999999},bands[1],bands[2]],buffer),2))
 assert.throws(()=>readMix(track(null,buffer),2))
})
test('non-rendering trims and same-effect cuts retain EQ; combining different effects requires explicit rendering',async()=>{
 const {trimAudio,cutAudio,joinAudio,excerptAudio}=await import('../../src/features/video/audioCuts.ts')
 const a={...track(bands,buffer),file:new File(['a'],'a.wav'),fadeIn:0,fadeOut:0}
 assert.deepEqual(trimAudio(a,.1,1.8).mix.eq,bands)
 assert.deepEqual(cutAudio(a,.4,.6).mix.eq,bands)
 const b={...a,file:new File(['b'],'b.wav'),start:2}
 assert.deepEqual(joinAudio(a,b).mix.eq,bands)
 assert.throws(()=>joinAudio(a,{...b,eq:defaultEq}),/Render different track EQ/)
 const plain=await excerptAudio({...a,eq:undefined},.5,1.5).arrayBuffer()
 const filtered=await excerptAudio(a,.5,1.5).arrayBuffer()
 assert.notDeepEqual(new Uint8Array(filtered),new Uint8Array(plain))
})
