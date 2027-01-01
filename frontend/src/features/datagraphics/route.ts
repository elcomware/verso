import type {Item} from '../rendering/scene.ts'
import type {Connector,Port} from './model.ts'
import {clearSegment,detour} from './obstacleRoute.ts'
export type Point={x:number;y:number}
const distanceAlong=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
const vectors:Record<Port,Point>={top:{x:0,y:-1},right:{x:1,y:0},bottom:{x:0,y:1},left:{x:-1,y:0}}
function face(node:Item,port:Port):Point{
  const v=vectors[port]
  return {x:node.x+node.w*(1+v.x)/2,y:node.y+node.h*(1+v.y)/2}
}
function stub(p:Point,port:Port):Point{const v=vectors[port];return {x:p.x+v.x*24,y:p.y+v.y*24}}
function manualElbow(start:Point,end:Point,from:Port,to:Port):Point[]{
  const a=stub(start,from),b=stub(end,to),horizontal=!!vectors[from].x
  const otherHorizontal=!!vectors[to].x
  let bends:Point[]
  if(horizontal!==otherHorizontal)bends=[horizontal?{x:b.x,y:a.y}:{x:a.x,y:b.y}]
  else if(horizontal){const x=(a.x+b.x)/2;bends=[{x,y:a.y},{x,y:b.y}]}
  else{const y=(a.y+b.y)/2;bends=[{x:a.x,y},{x:b.x,y}]}
  return [start,a,...bends,b,end].filter((p,i,ps)=>!i||p.x!==ps[i-1].x||p.y!==ps[i-1].y)
}

// Shared label position/maximum box: retain exact legacy label placement
// while deriving the selected bounds from the actual route and its label,
// rather than padding BOTH route endpoints by the entire label half-width.
export const connectorLabelMaxWidth=160
export const connectorLabelFont=(g:Connector)=>'600 '+(g.labelSize??22)+'px Inter,sans-serif'
export function connectorLabelWidth(c:CanvasRenderingContext2D,g:Connector){
  return Math.min(connectorLabelMaxWidth,c.measureText(g.label).width+16)
}
export function connectorLabelHeight(g:Connector){return g.labelSize===undefined?30:g.labelSize+8}
export function connectorLabelPoint(g:Connector,points:Point[]):Point{
  let x=(points[0].x+points.at(-1)!.x)/2,y=(points[0].y+points.at(-1)!.y)/2
  if(g.fromPort||g.toPort||g.avoidShapes){
    const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y))
    let distance=lengths.reduce((sum,v)=>sum+v,0)/2
    for(let i=0;i<lengths.length;i++){
      if(distance<=lengths[i]&&lengths[i]>0){const q=points[i],r=points[i+1],f=distance/lengths[i];x=q.x+(r.x-q.x)*f;y=q.y+(r.y-q.y)*f;break}
      distance-=lengths[i]
    }
  }
  return {x,y}
}

// Determine ports from the resolved scene so that alignment, translations
// and container reflow use the same endpoints in the editor and output.
export function routeConnectors(items:Item[],measureLabel?:(g:Connector)=>number){
  if(!items.some(it=>it.l.visual?.kind==='connector'))return
  const nodes=new Map(items.filter(it=>it.l.visual?.kind==='block').map(it=>[it.l.id,it]))
  for(const item of items){
    const g=item.l.visual
    if(g?.kind!=='connector')continue
    const a=nodes.get(g.from),b=nodes.get(g.to)
    if(!a||!b||a.l.hidden||b.l.hidden){
      item.l={...item.l,hidden:true}
      continue
    }
    const ax=a.x+a.w/2,ay=a.y+a.h/2,bx=b.x+b.w/2,by=b.y+b.h/2
    const dx=bx-ax,dy=by-ay
    const horizontal=Math.abs(dx)/(a.w+b.w)>Math.abs(dy)/(a.h+b.h)
    const autoFrom:Port=horizontal?(dx>=0?'right':'left'):(dy>=0?'bottom':'top')
    const autoTo:Port=horizontal?(dx>=0?'left':'right'):(dy>=0?'top':'bottom')
    const legacyStart=horizontal?{x:ax+Math.sign(dx)*a.w/2,y:ay}:{x:ax,y:ay+Math.sign(dy)*a.h/2}
    const legacyEnd=horizontal?{x:bx-Math.sign(dx)*b.w/2,y:by}:{x:bx,y:by-Math.sign(dy)*b.h/2}
    const manual=!!(g.fromPort||g.toPort||g.avoidShapes),from=g.fromPort??autoFrom,to=g.toPort??autoTo
    const start=manual?face(a,from):legacyStart,end=manual?face(b,to):legacyEnd
    const midX=(start.x+end.x)/2,midY=(start.y+end.y)/2
    const elbows=horizontal?[{x:midX,y:start.y},{x:midX,y:end.y}]:[{x:start.x,y:midY},{x:end.x,y:midY}]
    let points=g.path==='direct'?[start,end]:manual?manualElbow(start,end,from,to):[start,...elbows,end]
    if(g.path==='elbow'&&g.avoidShapes){
      const obstacles=[...nodes.values()].filter(n=>!n.l.hidden).map(n=>({left:n.x-12,right:n.x+n.w+12,top:n.y-12,bottom:n.y+n.h+12}))
      const aStub=stub(start,from),bStub=stub(end,to)
      const inner=points.slice(1,-1)
      if(inner.some((p,i)=>i>0&&!clearSegment(inner[i-1],p,obstacles))){
        const route=detour(aStub,bStub,obstacles)
        if(route)points=[start,...route,end]
      }
      // Remove redundant collinear intermediate vertices without changing the
      // route. Retain a reversal if a chosen side needs a tight turnaround.
      points=points.filter((p,i,ps)=>!i||i===ps.length-1||
        distanceAlong(ps[i-1],p)+distanceAlong(p,ps[i+1])!==distanceAlong(ps[i-1],ps[i+1])||
        !(ps[i-1].x===p.x&&p.x===ps[i+1].x||ps[i-1].y===p.y&&p.y===ps[i+1].y))
    }
    const padding=Math.max(12,(g.lineWidth??4)*2.4+2)
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
    let left=Math.min(...xs)-padding,top=Math.min(...ys)-padding
    let right=Math.max(...xs)+padding,bottom=Math.max(...ys)+padding
    if(g.label){
      const pos=connectorLabelPoint(g,points),halfWidth=(measureLabel?.(g)??connectorLabelMaxWidth)/2+4
      const halfHeight=connectorLabelHeight(g)/2+4
      left=Math.min(left,pos.x-halfWidth);right=Math.max(right,pos.x+halfWidth)
      top=Math.min(top,pos.y-halfHeight);bottom=Math.max(bottom,pos.y+halfHeight)
    }
    item.x=left;item.y=top;item.w=right-left;item.h=bottom-top
    item.route=points.map(({x,y})=>({x:x-item.x,y:y-item.y}))
  }
}
