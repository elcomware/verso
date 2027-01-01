import type {Scene} from '../rendering/scene.ts'
export type DiagramDirection='vertical'|'horizontal'
type Result={ok:true;positions:Map<string,{x:number;y:number}>}|{ok:false;reason:'protected'|'space'|'single'}

// One explicit operation on the selected connected component. Stable breadth
// first ranks support retry/cycle links without rewriting their endpoints.
// Nodes keep exact dimensions, styling and order; no unrelated layer moves.
export function layoutDiagram(scene:Scene,selected:string,direction:DiagramDirection,gap:number):Result{
  const nodes=scene.items.filter(it=>it.l.visual?.kind==='block')
  const byID=new Map(nodes.map(it=>[it.l.id,it]))
  if(!byID.has(selected))return {ok:false,reason:'single'}
  const edges=scene.items.filter(it=>it.l.visual?.kind==='connector')
  const pairs=edges.flatMap(it=>{
    const v=it.l.visual
    return v?.kind==='connector'&&byID.has(v.from)&&byID.has(v.to)?[{from:v.from,to:v.to,l:it.l}]:[]
  })
  const component=new Set([selected]),todo=[selected]
  for(let i=0;i<todo.length;i++)for(const e of pairs){
    const next=e.from===todo[i]?e.to:e.to===todo[i]?e.from:undefined
    if(next&&!component.has(next)){component.add(next);todo.push(next)}
  }
  const vertices=nodes.filter(it=>component.has(it.l.id))
  if(vertices.length<2)return {ok:false,reason:'single'}
  const links=pairs.filter(e=>component.has(e.from)&&component.has(e.to))
  // Do not override folder/auto-layout authority or alter locked/hidden
  // relationships indirectly by moving their endpoints.
  const protectedLayer=(l:typeof vertices[number]['l'])=>l.locked||l.hidden||l.folderId||l.angle||l.motion
  if(vertices.some(it=>protectedLayer(it.l))||links.some(e=>protectedLayer(e.l)))return {ok:false,reason:'protected'}
  if(!Number.isFinite(gap)||gap<0||!Number.isFinite(scene.w)||!Number.isFinite(scene.h)||scene.w<=0||scene.h<=0)
    return {ok:false,reason:'space'}
  const vertical=direction==='vertical'
  const primary=(it:typeof vertices[number])=>vertical?it.y:it.x
  const cross=(it:typeof vertices[number])=>vertical?it.x:it.y
  const primarySize=(it:typeof vertices[number])=>vertical?it.h:it.w
  const crossSize=(it:typeof vertices[number])=>vertical?it.w:it.h
  const sorted=[...vertices].sort((a,b)=>primary(a)-primary(b)||cross(a)-cross(b)||a.l.id.localeCompare(b.l.id))
  const rank=new Map<string,number>(),queue:string[]=[]
  function seed(key:string){rank.set(key,0);queue.push(key)}
  for(const it of sorted)if(!links.some(e=>e.to===it.l.id))seed(it.l.id)
  if(!queue.length)seed(sorted[0].l.id)
  let cursor=0
  while(rank.size<vertices.length||cursor<queue.length){
    while(cursor<queue.length){
      const key=queue[cursor++]
      for(const link of links)if(link.from===key&&!rank.has(link.to)){
        rank.set(link.to,rank.get(key)!+1);queue.push(link.to)
      }
    }
    const next=sorted.find(it=>!rank.has(it.l.id))
    if(next)seed(next.l.id)
  }
  const groups=Array.from({length:1+Math.max(...rank.values())},(_,n)=>vertices.filter(it=>rank.get(it.l.id)===n)
    .sort((a,b)=>cross(a)-cross(b)||a.l.id.localeCompare(b.l.id)))
  const heights=groups.map(row=>Math.max(...row.map(primarySize)))
  const widths=groups.map(row=>row.reduce((sum,it)=>sum+crossSize(it),0)+(row.length-1)*gap)
  const total=heights.reduce((a,b)=>a+b,0)+(groups.length-1)*gap
  // Layout is kept within its original component area (and the actual board),
  // not allowed to trample nearby titles, decorations or disconnected graphs.
  const p0=Math.max(0,Math.min(...vertices.map(primary))),p1=Math.min(vertical?scene.h:scene.w,Math.max(...vertices.map(it=>primary(it)+primarySize(it))))
  const c0=Math.max(0,Math.min(...vertices.map(cross))),c1=Math.min(vertical?scene.w:scene.h,Math.max(...vertices.map(it=>cross(it)+crossSize(it))))
  if(total>p1-p0+1e-6||Math.max(...widths)>c1-c0+1e-6)return {ok:false,reason:'space'}
  const positions=new Map<string,{x:number;y:number}>()
  let y=p0+(p1-p0-total)/2
  groups.forEach((row,i)=>{
    let x=c0+(c1-c0-widths[i])/2
    for(const it of row){
      const p=y+(heights[i]-primarySize(it))/2
      positions.set(it.l.id,{x:(vertical?x:p)/scene.w,y:(vertical?p:x)/scene.h})
      x+=crossSize(it)+gap
    }
    y+=heights[i]+gap
  })
  return {ok:true,positions}
}
