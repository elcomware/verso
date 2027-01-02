import {mixBlocks,mixRate,type Segment} from './audioMix.ts'
import type {EqBand} from './parametricEq.ts'
import {truePeakMeter} from './truePeak.ts'

const ceiling=Math.pow(10,-1/20)
// BS.1770 K-weighting at the canonical 48 kHz mix clock: shelf then
// high-pass, with state retained across every encoder block. Stereo channels
// are weighted equally; only mono/stereo are admitted by the audio contract.
function biquad(b0:number,b1:number,b2:number,a1:number,a2:number) {
  let x1=0,x2=0,y1=0,y2=0
  return (x:number)=>{
    const y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2
    x2=x1;x1=x;y2=y1;y1=y
    return y
  }
}
function kWeight() {
  const shelf=biquad(1.53512485958697,-2.69169618940638,1.19839281085285,-1.69065929318241,.73248077421585)
  const highpass=biquad(1,-2,1,-1.99004745483398,.99007225036621)
  return (x:number)=>highpass(shelf(x))
}
const lufs=(energy:number)=>-.691+10*Math.log10(energy)
const absoluteGate=10**((-70+.691)/10)
function integratedLoudness(energies:readonly number[],gain:number) {
  if(!Number.isFinite(gain)||gain<0||gain>1)throw Error('Invalid master gain')
  const scale=gain*gain
  let sum=0,count=0
  for(const raw of energies){
    const energy=raw*scale
    if(energy>=absoluteGate){sum+=energy;count++}
  }
  if(!count)return undefined
  // Absolute gating precedes the relative -10 LU gate. Re-evaluate after
  // master attenuation, since a quieter gain can change absolute eligibility.
  const gate=Math.max(absoluteGate,sum/count/10)
  sum=0;count=0
  for(const raw of energies){
    const energy=raw*scale
    if(energy>=gate){sum+=energy;count++}
  }
  return count?lufs(sum/count):undefined
}

// Analyze the same actual resampled, trimmed, panned, faded and ducked mix
// used by export. Samples are unclamped here; the fitted master preserves
// sample and interpolated peak headroom. This measures integrated loudness and estimated 4x true peak, not LU range,
// a true-peak limiter, or a guarantee about subsequent edits/codec overshoot.
// BS.1770 400 ms windows, 75% overlap. At most one 250 ms PCM block and
// approximately 12,000 window energies for the maximum 20-minute film.
export async function measureMix(segments:Segment[],seconds:number,guard:()=>void,musicDuckDb=0,masterEq?:readonly EqBand[]) {
  guard()
  const energies:number[]=[]
  if(!segments.length)return {peak:0,truePeak:0,loudnessAtGain:(gain:number)=>integratedLoudness(energies,gain)}
  const channels=Math.max(...segments.map(s=>(s.pan||s.panCurve)?2:s.buffer.numberOfChannels))
  if(channels<1||channels>2)throw Error('Unsupported audio channel count')
  const filters=Array.from({length:channels},kWeight)
  const truePeak=Array.from({length:channels},truePeakMeter)
  const hop=mixRate/10,history=new Float64Array(4)
  let peak=0,blocks=0,energy=0,frames=0,hops=0
  for(const {plane,n} of mixBlocks(segments,channels,Math.round(seconds*mixRate),mixRate/4,1,false,musicDuckDb,false,masterEq)){
    guard()
    for(let i=0;i<n;i++){
      for(let ch=0;ch<channels;ch++){
        const sample=plane[ch*n+i]
        if(!Number.isFinite(sample))throw Error('Invalid mix sample')
        peak=Math.max(peak,Math.abs(sample))
        truePeak[ch].push(sample)
        const weighted=filters[ch](sample)
        energy+=weighted*weighted
      }
      if(++frames===hop){
        history[hops%4]=energy/hop
        energy=0;frames=0
        if(++hops>=4)energies.push((history[0]+history[1]+history[2]+history[3])/4)
      }
    }
    if(++blocks%2===0){await new Promise<void>(resolve=>setTimeout(resolve,0));guard()}
  }
  guard()
  return {peak,truePeak:Math.max(...truePeak.map(m=>m.finish())),loudnessAtGain:(gain:number)=>integratedLoudness(energies,gain)}
}
export async function measureMixPeak(segments:Segment[],seconds:number,guard:()=>void,musicDuckDb=0,masterEq?:readonly EqBand[]) {
  return (await measureMix(segments,seconds,guard,musicDuckDb,masterEq)).peak
}
export function headroomGain(peak:number,existing:number) {
  if(!Number.isFinite(peak)||peak<0||!Number.isFinite(existing)||existing<0||existing>1)throw Error('Invalid mix peak')
  if(peak*existing<=ceiling)return existing
  // The visible master fader is a percentage; round DOWN to ensure the
  // proposed persisted value never exceeds the measured ceiling.
  return Math.max(0,Math.floor(100*ceiling/peak)/100)
}
