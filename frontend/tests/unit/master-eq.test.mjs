import test from 'node:test'
import assert from 'node:assert/strict'
import {mixBlocks,trackSegment} from '../../src/features/video/audioMix.ts'
import {measureMix} from '../../src/features/video/masterHeadroom.ts'
import {defaultEq,eqResponse} from '../../src/features/video/parametricEq.ts'
import {createProject,importProject} from '../../src/features/projects/model.ts'
const rate=48000,frames=rate*2
const bands=defaultEq.map((b,i)=>({...b,db:[-6,6,-3][i],q:2}))
const buffer={duration:2,length:frames,sampleRate:rate,numberOfChannels:2,getChannelData:ch=>Float32Array.from({length:frames},(_,n)=>.1*Math.sin(2*Math.PI*(ch?1400:160)*n/rate))}
const segment=trackSegment({buffer,gain:1,approved:true,muted:false,start:0,trimStart:0,trimEnd:0,fadeIn:0,fadeOut:0},2)
function render(eq,block,limit=false){
 const output=[new Float32Array(frames),new Float32Array(frames)]
 for(const {frame,n,plane} of mixBlocks([segment,segment],2,frames,block,1,false,0,limit,eq))for(let ch=0;ch<2;ch++)output[ch].set(plane.subarray(ch*n,(ch+1)*n),frame)
 return output
}
function amplitude(samples,hz){let r=0,i=0;for(let n=rate;n<samples.length;n++){r+=samples[n]*Math.cos(2*Math.PI*hz*n/rate);i+=samples[n]*Math.sin(2*Math.PI*hz*n/rate)}return Math.hypot(r,i)*2/rate}
test('master EQ applies after sum, on both channels, with persistent block state and measured headroom',async()=>{
 const old=render(undefined,900),filtered=render(bands,900)
 assert.deepEqual(filtered,render(bands,16384))
 for(const [ch,hz] of [[0,160],[1,1400]])assert.ok(Math.abs(20*Math.log10(amplitude(filtered[ch],hz)/amplitude(old[ch],hz))-eqResponse(bands,hz,rate))<.05)
 const peak=await measureMix([segment,segment],2,()=>{},0,bands)
 assert.ok(peak.peak>.38&&peak.peak<.42,peak.peak)
 assert.deepEqual(render(defaultEq,900),old)
})
test('master EQ is an optional strictly validated video project value only',()=>{
 const p=createProject();p.contentType='video';p.videoProject=true;p.masterEq=bands
 assert.deepEqual(importProject(JSON.stringify(p)).masterEq,bands)
 for(const bad of [null,[],[{hz:160,db:0,q:1}],bands.map(b=>({...b,db:99})),bands.map(b=>({...b,extra:true}))])assert.throws(()=>importProject(JSON.stringify({...p,masterEq:bad})))
 assert.throws(()=>importProject(JSON.stringify({...p,contentType:'poster',videoProject:false})))
})
test('master limiter clamps the equalized sum rather than applying EQ after limiting',()=>{
 const boosted=bands.map(b=>({...b,db:12}))
 let bare=0,limited=0
 const sources=Array.from({length:5},()=>segment)
 for(const {plane} of mixBlocks(sources,2,frames,900,1,false,0,false,boosted))for(const v of plane)bare=Math.max(bare,Math.abs(v))
 for(const {plane} of mixBlocks(sources,2,frames,900,1,true,0,true,boosted))for(const v of plane)limited=Math.max(limited,Math.abs(v))
 assert.ok(bare>1.5,bare)
 assert.ok(limited<=Math.pow(10,-1/20)+1e-5,limited)
})
