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
