import type { Item, Scene } from '../rendering/scene.ts'
import { layerBounds } from './layerGroupGeometry.ts'
import { limits, translate } from './layerFolders.ts'

export type Axis='x'|'y'
export type Edge=0|.5|1
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value))

// These helpers operate on the original scene. Each command submits one
// complete layer array, keeping IDs, stacking order and text anchors intact.
export function alignSelection(scene:Scene,items:Item[],page:boolean,axis:Axis,edge:Edge){
  const rect=page?{x:0,y:0,w:scene.w,h:scene.h}:layerBounds(items)
  const size=axis==='x'?'w':'h'
  const mark=rect[axis]+rect[size]*edge
  const ids=new Set(items.map(it=>it.l.id))
  return scene.items.map(it=>{
    if(!ids.has(it.l.id))return it.l
    const frame=layerBounds([it])
    const delta=(mark-frame[axis]-frame[size]*edge)/scene[size]
    const bounds=limits([it],scene)
    return axis==='x'?translate(it,scene,clamp(delta,bounds.minX,bounds.maxX),0):
      translate(it,scene,0,clamp(delta,bounds.minY,bounds.maxY))
  })
}

export function shiftSelection(scene:Scene,items:Item[],dx:number,dy:number){
  const ids=new Set(items.map(it=>it.l.id))
  const area=limits(items,scene)
  const x=clamp(dx/scene.w,area.minX,area.maxX)
  const y=clamp(dy/scene.h,area.minY,area.maxY)
  return scene.items.map(it=>ids.has(it.l.id)?translate(it,scene,x,y):it.l)
}

export function nextSelection(ids:string[],target:string,ordered:string[],range:boolean){
  if(!ids.length)return [target]
  if(range){
    const anchor=ordered.indexOf(ids[0]),end=ordered.indexOf(target)
    if(anchor<0||end<0)return ids
    return [...new Set([...ids,...ordered.slice(Math.min(anchor,end),Math.max(anchor,end)+1)])]
  }
  return ids.includes(target)?ids.filter(id=>id!==target):[...ids,target]
}
