import {mixBlocks,mixRate,type Segment} from './audioMix.ts'

const ceiling=Math.pow(10,-1/20)
// One-time sample peak check (not a dynamic limiter, true-peak measurement,
// loudness normalization or guarantee about subsequent edits/codec overshoot).
// Read exactly the same resampled, trimmed, panned and faded mix as export,
// before its output clamp. No file writes or full-length memory allocation.
export async function measureMixPeak(segments:Segment[],seconds:number,guard:()=>void,musicDuckDb=0) {
  guard()
  if(!segments.length)return 0
  const channels=Math.max(...segments.map(s=>s.pan?2:s.buffer.numberOfChannels))
  let peak=0,blocks=0
  for(const {plane} of mixBlocks(segments,channels,Math.round(seconds*mixRate),mixRate/4,1,false,musicDuckDb)){
    guard()
    for(const sample of plane){
      if(!Number.isFinite(sample))throw Error('Invalid mix sample')
      peak=Math.max(peak,Math.abs(sample))
    }
    if(++blocks%2===0){await new Promise<void>(resolve=>setTimeout(resolve,0));guard()}
  }
  guard()
  return peak
}
export function headroomGain(peak:number,existing:number) {
  if(!Number.isFinite(peak)||peak<0||!Number.isFinite(existing)||existing<0||existing>1)throw Error('Invalid mix peak')
  if(peak*existing<=ceiling)return existing
  // The visible master fader is a percentage; round DOWN to ensure the
  // proposed persisted value never exceeds the measured sample ceiling.
  return Math.max(0,Math.floor(100*ceiling/peak)/100)
}
