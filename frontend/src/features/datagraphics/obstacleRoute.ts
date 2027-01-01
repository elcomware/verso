import type {Point} from './route.ts'
export type Obstacle={left:number;right:number;top:number;bottom:number}
const distance=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
const inside=(p:Point,r:Obstacle)=>p.x>r.left&&p.x<r.right&&p.y>r.top&&p.y<r.bottom
export function clearSegment(a:Point,b:Point,obstacles:Obstacle[]){
  return !obstacles.some(r=>a.y===b.y?a.y>r.top&&a.y<r.bottom&&Math.min(a.x,b.x)<r.right&&Math.max(a.x,b.x)>r.left:
    a.x===b.x?a.x>r.left&&a.x<r.right&&Math.min(a.y,b.y)<r.bottom&&Math.max(a.y,b.y)>r.top:true)
}
type Entry={id:number;cost:number;priority:number}
// Rectilinear visibility graph with an A* Manhattan heuristic. Coordinates are
// the actual block boundaries plus clearance. The heap avoids a quadratic
// scan of the frontier on diagrams with many blocks.
export function detour(start:Point,end:Point,obstacles:Obstacle[]):Point[]|undefined{
  if(obstacles.some(r=>inside(start,r)||inside(end,r)))return
  const xs=[...new Set([start.x,end.x,...obstacles.flatMap(r=>[r.left,r.right])])].sort((a,b)=>a-b)
  const ys=[...new Set([start.y,end.y,...obstacles.flatMap(r=>[r.top,r.bottom])])].sort((a,b)=>a-b)
  const width=xs.length,count=width*ys.length
  const id=(p:Point)=>ys.indexOf(p.y)*width+xs.indexOf(p.x),point=(n:number)=>({x:xs[n%width],y:ys[Math.floor(n/width)]})
  const first=id(start),last=id(end),best=new Float64Array(count).fill(Infinity),previous=new Int32Array(count).fill(-1)
  const heap:Entry[]=[]
  const push=(entry:Entry)=>{let i=heap.push(entry)-1;while(i>0){const parent=(i-1)>>1;if(heap[parent].priority<=entry.priority)break;heap[i]=heap[parent];i=parent}heap[i]=entry}
  const pop=()=>{const top=heap[0],tail=heap.pop()!;if(heap.length){let i=0;while(i*2+1<heap.length){let child=i*2+1;if(child+1<heap.length&&heap[child+1].priority<heap[child].priority)child++;if(heap[child].priority>=tail.priority)break;heap[i]=heap[child];i=child}heap[i]=tail}return top}
  best[first]=0;push({id:first,cost:0,priority:distance(start,end)})
  while(heap.length){
    const current=pop()
    if(current.cost!==best[current.id])continue
    if(current.id===last){
      const result:Point[]=[]
      for(let n=last;n!==-1;n=previous[n])result.push(point(n))
      return result.reverse()
    }
    const n=current.id,x=n%width,y=Math.floor(n/width),p=point(n)
    const neighbours=[...(x>0?[n-1]:[]),...(x<width-1?[n+1]:[]),...(y>0?[n-width]:[]),...(y<ys.length-1?[n+width]:[])]
    for(const next of neighbours){
      const q=point(next)
      if(obstacles.some(r=>inside(q,r))||!clearSegment(p,q,obstacles))continue
      const cost=current.cost+distance(p,q)
      if(cost>=best[next])continue
      best[next]=cost;previous[next]=n;push({id:next,cost,priority:cost+distance(q,end)})
    }
  }
}
