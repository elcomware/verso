import { smooth } from './engine.ts'
import type { MotionDirection, ObjectMotion } from './objectMotion.ts'

export const handTransitMs = 180

type Side = ObjectMotion['handSide']
type Point = { x:number; y:number }

// Work in screen space. A camera pan changes the wrist angle, never the
// distance between the tip and the cuff. Mirroring happens about the tip.
export function armAngle(y:number,height:number) {
  return (15+48*smooth(y/height))*Math.PI/180
}

export function travel(direction:MotionDirection) {
  const x=direction==='bottom'||direction==='top'?0:direction.includes('left')?-1:1
  const y=direction==='top'?-1:direction.includes('bottom')?1:0
  return {x,y}
}

// Prefer the nearest side high on the board. A centred stroke uses the
// drawing hand's side. Lower down, withdraw diagonally through the bottom.
function autoEdge(point:Point,w:number,h:number,side:Side) {
  if(point.y>=h*.55)return 'bottom'
  if(Math.abs(point.x/w-.5)<1e-6)return side??'right'
  return point.x<w/2?'left':'right'
}

// Optional half extents let the hand also carry a complete layer offscreen.
export function handOffset(tip:Point,w:number,h:number,side:Side,manual?:MotionDirection,half={x:0,y:0}) {
  const edge=manual??autoEdge(tip,w,h,side)
  const dir=travel(edge)
  const dx=dir.x<0?Math.min(0,-tip.x-half.x):dir.x>0?Math.max(0,w-tip.x+half.x):0
  const dy=dir.y<0?Math.min(0,-tip.y-half.y):dir.y>0?Math.max(0,h-tip.y+half.y):0
  if(manual)return {x:dx,y:dy}
  if(edge==='bottom')return {x:(side==='left'?-1:1)*Math.min(w*.22,dy*.52),y:dy}
  return {x:dx,y:Math.min(h*.16,Math.abs(dx)*.33)*smooth(tip.y/h*2)}
}
