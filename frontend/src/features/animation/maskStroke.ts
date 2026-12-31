import { validMotionPath } from './motionPath.ts'
export type MaskPoint = {x:number;y:number}

// Preserve corners while reducing freehand samples to the motion path budget.
// An iterative stack avoids recursion on long or highly angular gestures.
export function simplify(points: MaskPoint[], tolerance: number) {
  const keep = new Set([0,points.length-1])
  const stack = [[0,points.length-1]]
  while (stack.length) {
    const [first,last] = stack.pop()!
    const a=points[first], b=points[last], dx=b.x-a.x, dy=b.y-a.y
    const size=dx*dx+dy*dy
    let max=tolerance*tolerance, index=-1
    for(let i=first+1;i<last;i++) {
      const p=points[i], x=p.x-a.x, y=p.y-a.y
      const t=size?Math.min(1,Math.max(0,(x*dx+y*dy)/size)):0
      const distance=(x-t*dx)**2+(y-t*dy)**2
      if(distance>max){ max=distance; index=i }
    }
    if(index>first) {
      keep.add(index)
      stack.push([first,index],[index,last])
    }
  }
  return points.filter((_,index)=>keep.has(index))
}

export function freehandPath(points:MaskPoint[]) {
  return points.map(({x,y},i)=>(i?'L':'M')+x+' '+y).join(' ')
}

export function appendMaskPath(current:string, points:MaskPoint[]) {
  if(points.length<2 || points.length>2048)return
  for (const tolerance of [2,4,8,16]) {
    const stroke = freehandPath(simplify(points,tolerance))
    const d = current ? current+' '+stroke : stroke
    if(validMotionPath(d))return d
  }
}
