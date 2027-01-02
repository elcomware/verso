// ITU-R BS.1770 Annex 2 4-phase interpolation example at 48 → 192 kHz.
// The coefficients are represented as exact integer multiples of 1/8192.
// Example table: Recommendation BS.1770-3, Annex 2, p.18.
// https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1770-3-201208-S%21%21PDF-E.pdf#page=20
// Float processing does not need the standard's integer headroom shift.
// Estimate inter-sample peak; this is not a conformance certificate or a
// post-encode guarantee. Only 12 samples of history per channel.
export const peakPhase0=[14,90,-161,272,-487,1125,7964,-838,390,-218,122,-68]
, peakPhase1=[-239,240,-424,730,-1364,3810,6388,-1641,832,-477,271,-155]
const p0=peakPhase0,p1=peakPhase1
export const peakPhaseScale=8192
const scale=peakPhaseScale,bound=Math.max(p0.reduce((a,b)=>a+Math.abs(b),0),p1.reduce((a,b)=>a+Math.abs(b),0))/scale
export function truePeakMeter(){
 const window=new Float64Array(24)
 let head=0,peak=0
 function push(sample:number){
  if(!Number.isFinite(sample))throw Error('Invalid peak sample')
  head=(head+11)%12;window[head]=window[head+12]=sample
  peak=Math.max(peak,Math.abs(sample))
  let local=0
  for(let i=0;i<12;i++)local=Math.max(local,Math.abs(window[head+i]))
  if(local*bound<=peak)return
  let a=0,b=0,c=0,d=0
  for(let i=0;i<12;i++){
   const v=window[head+i]
   a+=v*p0[i];b+=v*p1[i];c+=v*p1[11-i];d+=v*p0[11-i]
  }
  peak=Math.max(peak,Math.abs(a)/scale,Math.abs(b)/scale,Math.abs(c)/scale,Math.abs(d)/scale)
 }
 return {push,finish:()=>{for(let i=0;i<11;i++)push(0);return peak}}
}
