// Linked sample-peak safety limiter. Instant attack, 80 ms exponential release.
// No lookahead, oversampling or true-peak/codec guarantee. Reset state on an
// explicit seek/new playback; continuous streams retain state across blocks.
export const sampleCeiling=10**(-1/20)
export function createSampleLimiter(rate:number){
  if(!Number.isFinite(rate)||rate<=0)throw Error('Invalid limiter sample rate')
  let gain=1
  const release=Math.exp(-1/(rate*.08))
  return (peak:number)=>{
    const target=peak>sampleCeiling?sampleCeiling/peak:1
    gain=target<gain?target:target+(gain-target)*release
    return gain
  }
}

// Conservative four-phase peak guard. Apply the smallest gain allowed by every
// interpolation window containing a sample BEFORE emitting that sample. The
// absolute-weight bound remains valid even when gain changes across the taps;
// estimating input peaks then independently changing samples would not.
import {peakPhase0,peakPhase1,peakPhaseScale} from './truePeak.ts'
export const truePeakDelay=11
const tapCount=truePeakDelay+1
const absolutePhases=[peakPhase0,peakPhase1,[...peakPhase1].reverse(),[...peakPhase0].reverse()].map(row=>row.map(v=>Math.abs(v)/peakPhaseScale))
// Extra 0.0001 amplitude headroom covers 16-bit quantization/float rounding.
export const truePeakCeiling=sampleCeiling-.0001
export function createTruePeakGuard(rate:number,channels:number){
  if(!Number.isFinite(rate)||rate<=0||!Number.isInteger(channels)||channels<1||channels>2)throw Error('Invalid true peak guard format')
  const history=Array.from({length:channels},()=>new Float64Array(tapCount*2))
  const allowed=new Float64Array(tapCount).fill(1)
  let head=0,gain=1
  const release=Math.exp(-1/(rate*.08))
  return (input:Float64Array,output:Float64Array)=>{
    // At head we replace the oldest (already emitted) sample. The following
    // sample is the next output, after 11 frames of lookahead.
    for(let ch=0;ch<channels;ch++){
      const v=Number.isFinite(input[ch])?input[ch]:0
      history[ch][head]=history[ch][head+tapCount]=v
    }
    allowed[head]=1
    const oldest=(head+1)%tapCount
    let bound=0
    for(const samples of history){
      let a=0,b=0,c=0,d=0
      for(let i=0;i<tapCount;i++){
        const v=Math.abs(samples[oldest+i])
        bound=Math.max(bound,v)
        a+=v*absolutePhases[0][i];b+=v*absolutePhases[1][i]
        c+=v*absolutePhases[2][i];d+=v*absolutePhases[3][i]
      }
      bound=Math.max(bound,a,b,c,d)
    }
    const cap=bound>truePeakCeiling?truePeakCeiling/bound:1
    if(cap<1)for(let i=0;i<tapCount;i++)allowed[i]=Math.min(allowed[i],cap)
    const target=allowed[oldest]
    gain=target<gain?target:Math.min(target,target+(gain-target)*release)
    for(let ch=0;ch<channels;ch++)output[ch]=history[ch][oldest]*gain
    head=oldest
  }
}
