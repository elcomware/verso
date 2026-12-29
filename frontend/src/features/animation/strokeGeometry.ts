import type { ElementPath } from '../layers/elements/elements.ts'
import type { Layer } from '../layers/layers.ts'
import { markerScale, radiusOf } from '../layers/shape.ts'
import { elements } from '../layers/elements/catalog.ts'
import { peoplePaths } from '../layers/elements/people.ts'
import type { ObjectMotion } from './objectMotion.ts'
import type { InkBox } from './strokeMeasure.ts'

export type SourcePath=Pick<ElementPath,'d'|'stroke'|'dash'|'linePaint'|'fillPaint'>
export type Source={paths:SourcePath[];box:InkBox}
export const manualBox:InkBox={x:0,y:0,width:1000,height:1000}
const assets=new Map([...elements,...peoplePaths].map(a=>[a.id,a]))
const manual=(l:Layer,s:ObjectMotion)=>(l.kind==='text'?s.glyphPaths:undefined)??s.paths??s.glyphPaths

export function countPaths(l:Layer):number {
  const custom=manual(l,l.motion??{})
  if(custom?.length)return custom.length
  if(l.kind==='element')return assets.get(l.elementId!)?.paths.length??0
  return ['line','box','ellipse'].includes(l.kind)?1:0
}

function circle(x:number,y:number,rx:number,ry=rx) {
  return 'M'+(x-rx)+' '+y+'a'+rx+' '+ry+' 0 1 0 '+(2*rx)+' 0a'+rx+' '+ry+' 0 1 0 '+(-2*rx)+' 0Z'
}

function line(l:Layer,w:number,h:number) {
  const stroke=h/markerScale(l)
  const reach=(v:Layer['lineStart'])=>stroke*(v==='arrow'?4:v==='dot'?1.25:v==='round'?.5:0)
  const a=reach(l.lineStart),b=reach(l.lineEnd)
  const scale=Math.min(1,w*.95/(a+b||w)),left=a*scale,right=w-b*scale,y=h/2
  const mark=(cap:Layer['lineStart'],x:number,end:number)=>cap==='arrow'
    ? 'M'+x+' '+(y-2*stroke)+'L'+end+' '+y+'L'+x+' '+(y+2*stroke)+'Z'
    :cap==='dot'?circle(x,y,Math.abs(end-x),reach(cap)):''
  return {d:mark(l.lineStart,left,0)+'M'+left+' '+y+'H'+right+mark(l.lineEnd,right,w),stroke}
}

function rectangle(l:Layer,w:number,h:number) {
  const small=Math.min(w,h)
  const stroke=small*(l.strokeWidth??0)/100
  const inset=stroke/2
  const x=w-inset,y=h-inset
  const radius=radiusOf(l)/100
  let rx=Math.max(0,radius*(l.kind==='ellipse'?w:small)-inset)
  let ry=Math.max(0,radius*(l.kind==='ellipse'?h:small)-inset)
  if(!rx||!ry)rx=ry=0
  const arc=(x:number,y:number)=>rx?'A'+rx+' '+ry+' 0 0 1 '+x+' '+y:''
  const sides=[
    ['M'+(inset+rx)+' '+inset,'H'+(x-rx)+arc(x,inset+ry)],
    ['M'+x+' '+(inset+ry),'V'+(y-ry)+arc(x-rx,y)],
    ['M'+(x-rx)+' '+y,'H'+(inset+rx)+arc(inset,y-ry)],
    ['M'+inset+' '+(y-ry),'V'+(inset+ry)+arc(inset+rx,inset)],
  ]
  const mask=l.strokeEdges??15
  let d=''
  for(let i=0;i<sides.length;i++)if(mask&(1<<i)){
    if(i===0||!(mask&(1<<(i-1))))d+=sides[i][0]
    d+=sides[i][1]
  }
  return {d:d+(mask===15?'Z':''),stroke:stroke||undefined}
}

export function geometry(l:Layer,s:ObjectMotion,w:number,h:number):Source|undefined {
  const custom=manual(l,s)
  if(custom?.length)return {paths:custom.map(d=>({d})),box:manualBox}
  if(l.kind==='element'){
    const asset=assets.get(l.elementId!)
    if(asset)return {paths:asset.paths,box:{x:0,y:0,width:asset.width,height:asset.height}}
  }
  const box={x:0,y:0,width:w,height:h}
  if(l.kind==='line')return {paths:[line(l,w,h)],box}
  if(l.kind==='box'||l.kind==='ellipse')return {paths:[rectangle(l,w,h)],box}
}
