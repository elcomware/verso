import assert from 'node:assert/strict'
import test from 'node:test'
import {mixRate,readMix,trackSegment,musicDuckEnvelope,duckGain,duckAutomation,mixBlocks,pcmBlocks} from '../../src/features/video/audioMix.ts'
const cut=(role,values,settings={})=>{
  const buffer={numberOfChannels:values.length,length:values[0].length,sampleRate:mixRate,duration:values[0].length/mixRate,getChannelData:i=>values[i]}
  return {...trackSegment({...readMix({gain:1,muted:false,approved:true,...settings},buffer.duration),buffer},4),role}
}
const signal=(seconds,fn)=>Float32Array.from({length:seconds*mixRate},(_,i)=>fn(i/mixRate,i))
const music=cut('soundtrack',[signal(4,()=>.2)])
const voice=cut('voice',[signal(2,t=>t>=1&&t<1.6?.2:0)],{start:.5,trimStart:.75,trimEnd:.1,fadeIn:.1,fadeOut:.1})
const effect=cut('effects',[signal(4,()=>.1)])
test('voice-driven ducking uses real offset/trim/gain/fades, not other sources or silent voice, and smooth bounded attenuation',()=>{
 const curve=musicDuckEnvelope([music,voice,effect],4,12)
 assert.ok(curve)
 assert.equal(duckGain(curve,.65),1)
 assert.ok(duckGain(curve,.8)<.9&&duckGain(curve,.8)>.25)
 assert.ok(Math.abs(duckGain(curve,1.2)-10**(-12/20))<.01)
 assert.ok(duckGain(curve,1.4)<.7,'Speech tails release gradually')
 assert.ok(duckGain(curve,3.5)>.999)
 assert.equal(musicDuckEnvelope([music,effect],4,12),undefined)
 assert.equal(musicDuckEnvelope([music,voice],4,0),undefined)
 assert.ok(musicDuckEnvelope([music,{...voice,pan:1}],4,12),'Mono panned fully right remains audible')
 assert.equal(musicDuckEnvelope([music,{...voice,gain:0}],4,12),undefined)
 const quiet=musicDuckEnvelope([music,cut('voice',[signal(2,()=>.001)])],4,12)
 assert.ok(!quiet||duckGain(quiet,1)===1)
 assert.throws(()=>musicDuckEnvelope([music,voice],4,25))
})
test('web automation linear points match the same PCM gain at arbitrary seek and frame offsets',async()=>{
 const curve=musicDuckEnvelope([music,voice,effect],4,12)
 const from=.7937,until=1.9183
 const points=[...duckAutomation(curve,from,until)]
 assert.equal(points[0].time,from);assert.equal(points.at(-1).time,until)
 for(const point of points)assert.ok(Math.abs(point.gain-duckGain(curve,point.time))<1e-7)
 const time=1.12,frame=Math.round(time*mixRate),segments=[music,voice,effect]
 const float=[...mixBlocks(segments,1,4*mixRate,mixRate,1,false,12)]
 const actual=float[Math.floor(frame/mixRate)].plane[frame%mixRate]
 assert.ok(Math.abs(actual-(.2*duckGain(curve,time)+.2+.1))<1e-6,'Only music attenuated')
 const native=[...pcmBlocks(segments,1,4,1,12)]
 const block=Math.floor(frame/(mixRate/2)),bytes=new DataView(await native[block].arrayBuffer())
 assert.ok(Math.abs(bytes.getInt16((frame-block*(mixRate/2))*2,true)/32767-actual)<1/32767)
 assert.ok(Math.abs([...mixBlocks(segments,1,4*mixRate,mixRate,1,false)][1].plane[frame%mixRate]-.5)<1e-6)
})
