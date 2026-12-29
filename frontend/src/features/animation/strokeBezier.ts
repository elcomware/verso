import type {InkPoint} from './strokeMeasure.ts'

const mid=(a:InkPoint,b:InkPoint)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
const reflect=(a:InkPoint,b:InkPoint)=>({x:2*a.x-b.x,y:2*a.y-b.y})

// Long compound curves are expensive to query repeatedly with getPointAtLength.
// Subdivide the Bézier control polygon once, in final canvas units. Arcs,
// malformed commands and numerically inconsistent endpoints use the browser.
export function bezierPoints(d:string,place:(p:InkPoint)=>InkPoint,first:InkPoint,last:InkPoint) {
  if(/[Aa]/.test(d))return
  const tokens=d.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[a-z]/gi)
  if(!tokens||tokens[0]!=='M'||tokens.length<4)return
  const out=[place(first)]
  function append(a:InkPoint,b:InkPoint,c:InkPoint,end:InkPoint,depth=0) {
    if(out.length>2048)return
    const flat=Math.max(
      Math.abs(3*b.x-2*a.x-end.x),Math.abs(3*b.y-2*a.y-end.y),
      Math.abs(3*c.x-2*end.x-a.x),Math.abs(3*c.y-2*end.y-a.y))
    if(depth>=12||flat<.35){
      out.push(end)
      return
    }
    const ab=mid(a,b),bc=mid(b,c),cd=mid(c,end)
    const left=mid(ab,bc),right=mid(bc,cd),centre=mid(left,right)
    append(a,ab,left,centre,depth+1)
    append(centre,right,cd,end,depth+1)
  }
  let i=3,pos=first,op='L',q:InkPoint|undefined,c:InkPoint|undefined
  while(i<tokens.length&&out.length<=2048){
    if(/^[a-z]$/i.test(tokens[i]))op=tokens[i++]
    const kind=op.toUpperCase()
    const x=kind===op?0:pos.x,y=kind===op?0:pos.y
    const point=()=>({x:x+Number(tokens[i++]),y:y+Number(tokens[i++])})
    if(kind==='C'||kind==='S'||kind==='Q'||kind==='T'){
      let b:InkPoint,control:InkPoint
      if(kind==='Q'||kind==='T'){
        q=kind==='Q'?point():reflect(pos,q??pos)
        c=undefined
        const v=q
        const end=point()
        b={x:(pos.x+2*v.x)/3,y:(pos.y+2*v.y)/3}
        control={x:(end.x+2*v.x)/3,y:(end.y+2*v.y)/3}
        append(place(pos),place(b),place(control),place(end))
        pos=end
      }else{
        b=kind==='C'?point():reflect(pos,c??pos)
        q=undefined
        c=point()
        const end=point()
        append(place(pos),place(b),place(c),place(end))
        pos=end
      }
    }else{
      q=c=undefined
      if(kind==='L')pos=point()
      else if(kind==='H')pos={x:x+Number(tokens[i++]),y:pos.y}
      else if(kind==='V')pos={x:pos.x,y:y+Number(tokens[i++])}
      else if(kind==='Z'&&i===tokens.length)pos=first
      else return
      out.push(place(pos))
    }
    if(!Number.isFinite(pos.x)||!Number.isFinite(pos.y))return
  }
  if(out.length>2048||Math.hypot(pos.x-last.x,pos.y-last.y)>.01)return
  return out
}
