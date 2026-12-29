import type { Cue } from '../animation/captions.ts'
import { maxAudioSeconds } from './audioMix.ts'

// Place one local take per cue without moving later takes or trimming speech.
export async function cueRecording(cues:readonly Cue[],seconds:number,load:(index:number)=>Promise<Blob>,signal?:AbortSignal){
  if(!Number.isFinite(seconds)||seconds<=0||seconds>maxAudioSeconds||!cues.length)throw Error('Invalid voice duration')
  const rate=24000
  const length = Math.round(rate*seconds),
    bytes = new ArrayBuffer(44 + length * 2),
    v = new DataView(bytes)
  const tag = (offset: number, name: string) => {
    for (let n = 0; n < name.length; n++) v.setUint8(offset + n, name.charCodeAt(n))
  }
  tag(0, 'RIFF')
  v.setUint32(4, bytes.byteLength - 8, true)
  tag(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  tag(36, 'data')
  v.setUint32(40, 2 * length, true)
  const audio=new OfflineAudioContext(1,1,rate)
  let last=0
  for(const [i,cue] of cues.entries()){
    signal?.throwIfAborted()
    if(!Number.isInteger(cue.start)||!Number.isInteger(cue.end)||cue.start<last||cue.end<=cue.start||
      cue.end>seconds*1000)throw Error('Invalid cue '+(i+1))
    const clip=await audio.decodeAudioData(await (await load(i)).arrayBuffer())
    const start=cue.start*rate/1000,end=cue.end*rate/1000
    if(clip.length>end-start+rate*.001)throw Error('Voice is longer than cue '+(i+1))
    const data=Array.from({length:clip.numberOfChannels},(_,n)=>clip.getChannelData(n))
    const size=Math.min(clip.length,end-start)
    for(let j=0;j<size;j++){
      let sample=0
      for(const channel of data)sample+=channel[j]/data.length
      const fade=Math.min(1,j/72,(size-1-j)/72)
      v.setInt16(44+2*(start+j),Math.round(31000*fade*Math.max(-1,Math.min(1,sample))),true)
    }
    last=cue.end
  }
  return new File([bytes],'Narration.wav',{type:'audio/wav'})
}
