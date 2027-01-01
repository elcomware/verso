// Editor rulers measure the authored coordinate space, never device pixels.
// Physical units use a declared conversion resolution, not monitor DPI.
export const rulerUnits = ['px','percent','mm','cm','in'] as const
export type RulerUnit = typeof rulerUnits[number]
export const rulerIntervals:Record<RulerUnit,readonly number[]> = {
  px:[1,2,5,10,20,25,50,100,200,250,500,1000,2000,4000],
  percent:[.5,1,2,5,10,20,25,50,100],
  mm:[.5,1,2,5,10,20,25,50,100,200,500,1000],
  cm:[.05,.1,.2,.5,1,2,2.5,5,10,20,50,100],
  in:[.0625,.125,.25,.5,1,2,2.5,5,10,20,50],
}
export const validRulerUnit=(value:unknown):value is RulerUnit=>rulerUnits.includes(value as RulerUnit)
export const validRulerPpi=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=24&&value<=1200
export function rulerPixelsPerUnit(unit:RulerUnit,total:number,ppi:number){
  return unit==='percent'?total/100:unit==='mm'?ppi/25.4:unit==='cm'?ppi/2.54:unit==='in'?ppi:1
}
export function rulerScale(total:number,screen:number,unit:RulerUnit,requested:number,ppi:number){
  const perUnit=rulerPixelsPerUnit(unit,total,ppi)
  const units=total/perUnit
  const intervals=rulerIntervals[unit]
  const pxPerUnit=screen/units
  const major=intervals.includes(requested)?requested:intervals.find(n=>n*pxPerUnit>=46)??intervals.at(-1)!
  const majorPixels=major*pxPerUnit
  // Skip labels, not measurements, if zoom or a deliberately fine interval
  // would overlap text. Five equal minor divisions remain exact when visible.
  const every=Math.max(1,Math.ceil(46/Math.max(majorPixels,.0001)))
  const labelSpacing=every*major
  const count=Math.min(1000,Math.ceil(units/labelSpacing))
  return {major,majorPixels,minorPixels:majorPixels/5,
    labels:Array.from({length:count},(_,i)=>({value:i*labelSpacing,offset:i*labelSpacing*pxPerUnit}))}
}
