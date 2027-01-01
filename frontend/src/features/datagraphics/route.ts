import type {Item} from '../rendering/scene.ts'
import type {Port} from './model.ts'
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

// Determine ports from the resolved scene so that alignment, translations
// and container reflow use the same endpoints in the editor and output.
export function routeConnectors(items:Item[]){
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
    const padding=Math.max(g.label?24:12,g.lineWidth===undefined?0:g.lineWidth*2.4+2,g.label&&g.labelSize!==undefined?(g.labelSize+8)/2+2:0)
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
    item.x=Math.min(...xs)-(g.label?Math.max(84,padding):padding)
    item.y=Math.min(...ys)-padding
    item.w=Math.max(...xs)-Math.min(...xs)+(g.label?Math.max(168,padding*2):padding*2)
    item.h=Math.max(...ys)-Math.min(...ys)+padding*2
    item.route=points.map(({x,y})=>({x:x-item.x,y:y-item.y}))
  }
}
