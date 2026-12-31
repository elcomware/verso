import type {Item} from '../rendering/scene.ts'
export type Point={x:number;y:number}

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
    const start=horizontal?{x:ax+Math.sign(dx)*a.w/2,y:ay}:{x:ax,y:ay+Math.sign(dy)*a.h/2}
    const end=horizontal?{x:bx-Math.sign(dx)*b.w/2,y:by}:{x:bx,y:by-Math.sign(dy)*b.h/2}
    const midX=(start.x+end.x)/2,midY=(start.y+end.y)/2
    const elbows=horizontal?[{x:midX,y:start.y},{x:midX,y:end.y}]:[{x:start.x,y:midY},{x:end.x,y:midY}]
    const points=g.path==='direct'?[start,end]:[start,...elbows,end]
    const padding=g.label?24:12
    item.x=Math.min(start.x,end.x)-(g.label?84:padding)
    item.y=Math.min(start.y,end.y)-padding
    item.w=Math.abs(end.x-start.x)+(g.label?168:padding*2)
    item.h=Math.abs(end.y-start.y)+padding*2
    item.route=points.map(({x,y})=>({x:x-item.x,y:y-item.y}))
  }
}
