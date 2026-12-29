import {bezierPoints} from './strokeBezier.ts'

// A contour starts with pen down. A separate contour implies pen up, including
// consecutive move commands inside a compound SVG path.
export type InkPoint={x:number; y:number}
export type InkContour={points:InkPoint[]; length:number}
export type InkBox={x:number; y:number; width:number; height:number}
export const distance=(a:InkPoint,b:InkPoint)=>Math.hypot(b.x-a.x,b.y-a.y)

function contour(points:InkPoint[]):InkContour {
  let length=0
  for(let i=1;i<points.length;i++)length+=distance(points[i-1],points[i])
  return {points,length}
}

const move=/^m\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*,?\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/

function absoluteMove(d:string,last:InkPoint) {
  const hit=move.exec(d)
  if(!hit)return d
  const rest=d.slice(hit[0].length).replace(/^\s*,?\s*/,'')
  const implicit=/^[+\-.\d]/.test(rest)?'l':''
  return 'M'+(last.x+Number(hit[1]))+' '+(last.y+Number(hit[2]))+implicit+rest
}

// SVG geometry is in the native viewBox. Accumulate distances after the
// transform so a stretched horizontal line takes proportionally longer.
export function measurePath(d:string,box:InkBox,w:number,h:number):InkContour[] {
  if(typeof document==='undefined'||!(box.width>0&&box.height>0&&w>0&&h>0))return []
  const sx=w/box.width,sy=h/box.height
  const place=(p:InkPoint)=>({x:(p.x-box.x)*sx,y:(p.y-box.y)*sy})
  const svg=document.createElementNS('http://www.w3.org/2000/svg','path')
  const result:InkContour[]=[]
  let last={x:0,y:0}
  for(const fragment of d.match(/[Mm][^Mm]*/g)??[]){
    // A relative move following Z uses the preceding subpath's start point.
    const command=absoluteMove(fragment,last)
    svg.setAttribute('d',command)
    const length=svg.getTotalLength()
    if(!Number.isFinite(length))continue
    const sample=(at:number)=>svg.getPointAtLength(at)
    const start=sample(0)
    last=sample(length)
    if(!length)continue
    const quick=bezierPoints(command,place,start,last)
    if(quick){
      result.push(contour(quick))
      continue
    }
    const points=[place(start)]
    // Bisect bends and corners, leaving straight segments at just two points.
    // A depth and point budget keep very detailed paths bounded.
    let budget=2048
    function bend(a:number,b:number,from:InkPoint,to:InkPoint,depth:number) {
      if(depth<16&&budget>0&&(b-a)*Math.max(sx,sy)>.15){
        const mid=(a+b)/2
        const p=sample(mid)
        const error=Math.hypot((p.x-(from.x+to.x)/2)*sx,(p.y-(from.y+to.y)/2)*sy)
        if(error>.12 || (b-a-distance(from,to))*Math.max(sx,sy)>.025){
          budget--
          bend(a,mid,from,p,depth+1)
          bend(mid,b,p,to,depth+1)
          return
        }
      }
      points.push(place(to))
    }
    bend(0,length,start,last,0)
    const path=contour(points)
    if(path.length>0&&Number.isFinite(path.length))result.push(path)
  }
  return result
}

// Reuse completed contours when the next stroke is travelling. Keeping weak
// keys ties their lifetime to the bounded measurement and glyph caches.
const strokes=new WeakMap<InkContour,Map<boolean,Path2D>>()
function completed(path:InkContour,reverse:boolean) {
  let variants=strokes.get(path)
  if(!variants)strokes.set(path,variants=new Map())
  let line=variants.get(reverse)
  if(!line){
    const points=path.points
    let i=reverse?points.length-1:0
    const step=reverse?-1:1
    line=new Path2D()
    line.moveTo(points[i].x,points[i].y)
    for(i+=step;i>=0&&i<points.length;i+=step)line.lineTo(points[i].x,points[i].y)
    variants.set(reverse,line)
  }
  return line
}

// Stateless replay keeps scrubbing independent from previously painted frames.
export function strokeTo(c:CanvasRenderingContext2D|undefined,path:InkContour,travel:number,reverse:boolean):InkPoint {
  const points=path.points
  let i=reverse?points.length-1:0
  const step=reverse?-1:1
  let tip=points[i]
  if(travel<=0)return tip
  if(c&&travel>=path.length&&points.length>8&&typeof Path2D==='function'){
    c.stroke(completed(path,reverse))
    return points[reverse?0:points.length-1]
  }
  c?.beginPath()
  c?.moveTo(tip.x,tip.y)
  for(i+=step;i>=0&&i<points.length;i+=step){
    const end=points[i],span=distance(tip,end)
    if(span>travel){
      const t=travel/span
      tip={x:tip.x+(end.x-tip.x)*t,y:tip.y+(end.y-tip.y)*t}
      c?.lineTo(tip.x,tip.y)
      break
    }
    c?.lineTo(end.x,end.y)
    travel-=span
    tip=end
  }
  c?.stroke()
  return tip
}
