// Three bounded peaking (bell) filters at the same PCM clock as the renderer.
// Each channel has its own delay state, shared coefficients, no block reset.
export type EqBand = {hz:number;db:number;q:number}
export const defaultEq:readonly EqBand[] = [{hz:160,db:0,q:1},{hz:1400,db:0,q:1},{hz:6500,db:0,q:1}]
export function validEq(bands:unknown):bands is EqBand[]{
 return Array.isArray(bands)&&bands.length>=1&&bands.length<=3&&bands.every(b=>b&&typeof b==='object'&&
  Number.isFinite(b.hz)&&b.hz>=20&&b.hz<=20000&&Number.isFinite(b.db)&&Math.abs(b.db)<=12&&Number.isFinite(b.q)&&b.q>=.2&&b.q<=8)
}
export function bell(band:EqBand,rate:number){
 const w=2*Math.PI*band.hz/rate,a=10**(band.db/40),alpha=Math.sin(w)/(2*band.q)
 const a0=1+alpha/a,c=-2*Math.cos(w)/a0
 return [(1+alpha*a)/a0,c,(1-alpha*a)/a0,c,(1-alpha/a)/a0] as const
}
export function eqResponse(bands:readonly EqBand[],hz:number,rate:number){
 const w=2*Math.PI*hz/rate,c=Math.cos(w),s=Math.sin(w),c2=Math.cos(2*w),s2=Math.sin(2*w)
 return bands.reduce((total,b)=>{
  if(b.db===0)return total
  const [b0,b1,b2,a1,a2]=bell(b,rate)
  const numerator=Math.hypot(b0+b1*c+b2*c2,b1*s+b2*s2),denominator=Math.hypot(1+a1*c+a2*c2,a1*s+a2*s2)
  return total+20*Math.log10(numerator/denominator)
 },0)
}
export function makeEqualizer(bands:readonly EqBand[],data:readonly Float32Array[],rate:number){
 const filters=bands.filter(b=>b.db!==0).map(b=>{
  const [b0,b1,b2,a1,a2]=bell(b,rate)
  // A peaking EQ has unity DC response. Initial steady-state avoids an
  // artificial transient for a non-zero first source sample.
  const z1=data.map(d=>(1-b0)*d[0]),z2=data.map(d=>(b2-a2)*d[0])
  return (x:number,ch:number)=>{
   const y=b0*x+z1[ch]
   z1[ch]=b1*x-a1*y+z2[ch]
   z2[ch]=b2*x-a2*y
   return y
  }
 })
 return (input:number,ch:number)=>filters.reduce((value,f)=>f(value,ch),input)
}


// Track effects are a settings-only three-band cascade. Source treatments
// may use one to three bands, but the durable track contract has three.
export function validTrackEq(value:unknown):value is EqBand[]{
 return validEq(value)&&value.length===3&&value.every(b=>Object.keys(b).length===3&&Object.hasOwn(b,'hz')&&Object.hasOwn(b,'db')&&Object.hasOwn(b,'q'))
}
export function trackEqFilter(bands:readonly EqBand[]|undefined,channels:number,rate:number){
 return bands?.some(b=>b.db!==0)?makeEqualizer(bands,Array.from({length:channels},()=>new Float32Array(1)),rate):undefined
}

// Each instantiated chain belongs to one playback graph. Coefficients and
// clock match the deterministic PCM renderer; the caller owns disconnects.
export function createEqNodes(context:AudioContext,bands?:readonly EqBand[]){
 return (bands??[]).filter(b=>b.db!==0).map(b=>{
  const filter=context.createBiquadFilter()
  filter.type='peaking';filter.frequency.value=b.hz;filter.gain.value=b.db;filter.Q.value=b.q
  return filter
 })
}
