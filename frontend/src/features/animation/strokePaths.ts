import { compiledPath, pigment } from '../layers/elements/elementPalette.ts'
import type { Item } from '../rendering/scene.ts'
import type { ObjectMotion } from './objectMotion.ts'
import { geometry, manualBox, type SourcePath } from './strokeGeometry.ts'
import { distance, measurePath, strokeTo, type InkBox, type InkContour, type InkPoint } from './strokeMeasure.ts'

export { countPaths } from './strokeGeometry.ts'
export type InkTip=InkPoint & {lift?:number}

// Keep sampled contours, never SVG nodes or canvases. Keying by geometry
// permits edits to ink, timing, order and direction without remeasuring.
const cache=new Map<string,{contours:InkContour[];cost:number}>()
let used=0
function measure(d:string,box:InkBox,w:number,h:number) {
  const key=[w,h,box.x,box.y,box.width,box.height,d].join(':')
  let entry=cache.get(key)
  if(entry)cache.delete(key)
  else {
    const contours=measurePath(d,box,w,h)
    const cost=contours.reduce((n,c)=>n+c.points.length,Math.ceil(key.length/16))
    entry={contours,cost}
    used+=cost
  }
  cache.set(key,entry)
  while(cache.size>1024||used>120000){
    const first=cache.keys().next().value!
    used-=cache.get(first)!.cost
    cache.delete(first)
  }
  return entry.contours
}

export function orderedIndices(count:number,order:number[]=[]){
  const indices=new Set(order.filter(i=>Number.isInteger(i)&&i>=0&&i<count))
  for(let i=0;i<count;i++)indices.add(i)
  return Array.from(indices)
}

const unit=(n:number)=>Math.min(1,Math.max(0,n))
export function pathTip(d:string,w:number,h:number,t:number):InkPoint {
  const parts=measure(d,manualBox,w,h)
  let position=parts.reduce((total,c)=>total+c.length,0)*unit(t)
  for(const part of parts){
    if(position<=part.length)return strokeTo(undefined,part,position,false)
    position-=part.length
  }
  return parts.at(-1)?.points.at(-1)??{x:0,y:0}
}

type Step={path:InkContour;source:SourcePath;reverse:boolean;start:InkPoint;end:InkPoint;gap:number}
export function traceInk(c:CanvasRenderingContext2D,item:Item,s:ObjectMotion,p:number):InkTip|undefined {
  const {l,w,h}=item
  const source=geometry(l,s,w,h)
  if(!source)return
  const {paths,box}=source
  const backwards=new Set(s.reversePaths)
  const steps:Step[]=[]
  let length=0,gaps=0
  for(const index of orderedIndices(paths.length,s.strokeOrder)){
    const part=paths[index]
    const contours=measure(part.d,box,w,h)
    const reverse=backwards.has(index)
    for(const path of reverse?[...contours].reverse():contours){
      const start=path.points[reverse?path.points.length-1:0]
      const end=path.points[reverse?0:path.points.length-1]
      const previous=steps.at(-1)
      const jump=previous?distance(previous.end,start):0
      const gap=jump>(s.penLiftThreshold??4)?jump:0
      length+=path.length
      gaps+=gap
      steps.push({path,source:part,reverse,start,end,gap})
    }
  }
  if(!steps.length)return
  if(p<=0)return steps[0].start
  if(p>=1&&c.globalAlpha===0)return steps[steps.length-1].end
  // Travel in the air is quicker than drawing. A cap keeps many disconnected
  // dots from spending most of the shot with the pen off the paper.
  const liftRate=gaps?Math.min(.28,length*.25/gaps):0
  let travel=unit(p)*(length+gaps*liftRate)
  const ratio=Math.min(w/box.width,h/box.height)
  const defaultWidth=Math.max(1.5,Math.min(5,Math.min(w,h)*.016))
  c.save()
  try {
    if(l.kind==='element'&&!s.paths?.length){
      c.beginPath()
      c.rect(0,0,w,h)
      c.clip()
    }
    c.strokeStyle=s.strokeColor??item.ink
    const flat=l.kind==='line'&&l.strokeStyle!=='dotted'&&!s.paths?.length&&
      l.lineStart!=='round'&&l.lineEnd!=='round'
    c.lineCap=s.lineCap??(flat?'butt':'round')
    c.lineJoin=s.lineJoin??'round'
    c.lineDashOffset=0
    let last:InkPoint|undefined
    // Restore each completed shape in paint order. Separate fill effects
    // deliberately retain the full outline until the chosen fill cue.
    const progressive=(s.fillMode??'instant_pop')==='instant_pop'&&!s.fillDelay
    for(const [i,step] of steps.entries()){
      const flight=step.gap*liftRate
      if(last&&flight>0&&travel<flight){
        const t=travel/flight
        return {x:last.x+(step.start.x-last.x)*t,y:last.y+(step.start.y-last.y)*t,lift:Math.sin(Math.PI*t)}
      }
      travel-=flight
      const stroke=s.strokeWidth??(step.source.stroke?step.source.stroke*ratio:defaultWidth)
      c.lineWidth=stroke
      const dash=l.strokeStyle==='dashed'?[3*stroke,2*stroke]:l.strokeStyle==='dotted'?[.001,2.4*stroke]:[]
      c.setLineDash(s.dashArray??step.source.dash?.map(n=>n*ratio)??dash)
      const finished=travel+1e-7>=step.path.length
      const {linePaint,fillPaint}=step.source
      const colour=linePaint??fillPaint
      if(progressive&&colour)c.strokeStyle=s.strokeColor??pigment(colour,item.ink,l.elementPalette)
      const painted=progressive&&finished&&!!fillPaint
      if(painted&&steps[i+1]?.source!==step.source) {
        c.save()
        c.scale(w/box.width,h/box.height)
        c.fillStyle=pigment(fillPaint,item.ink,l.elementPalette)
        const shape=compiledPath(step.source)
        c.fill(shape)
        if(linePaint) {
          c.lineWidth=stroke/ratio
          c.setLineDash(c.getLineDash().map(n=>n/ratio))
          c.stroke(shape)
        }
        c.restore()
      }
      const tip=strokeTo(painted?undefined:c,step.path,finished?Infinity:travel,step.reverse)
      if(!finished)return tip
      travel=Math.max(0,travel-step.path.length)
      if(travel===0&&p<1)return step.end
      last=step.end
    }
    return last
  } finally {
    c.restore()
  }
}
