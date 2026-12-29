import type {Material,Mesh,V,Frame,World} from '../stage3d/geometry.ts'
import {surface} from './pattern.ts'

// Measurements use millimetres from the cranium centre. Convert to metres
// once as the shared surface builder fills its indexed mesh.
export function sheet(nx:number,ny:number,position:(u:number,v:number)=>V,closed=false):Mesh {
  return surface(nx,ny,closed,(u,v)=>{
    const p=position(u,v/ny)
    return [p[0]*.001,p[1]*.001,p[2]*.001]
  })
}
export const tone=(c:number,r:number,g=r,b=r)=>
  Math.min(255,(c>>16)*r)<<16 | Math.min(255,(c>>8&255)*g)<<8 | Math.min(255,(c&255)*b)
export function art(w:World,f:Frame){
  function patch(c:number,x:number,y:number,pos:(u:number,v:number)=>V,material:Material='plain'){
    w.skin(sheet(x,y,pos),f,c,material)
  }
  function bead(c:number,x:number,y:number,z:number,rx:number,ry:number,rz:number,highlight=0){
    w.ball(f,[x*.001,y*.001,z*.001],[rx*.002,ry*.002,rz*.002],c,highlight)
  }
  return {patch,bead}
}

export type Performance={
  jaw:number;round:number;blink:number;gazeX:number;gazeY:number;brow:number
  seal?:number;wide?:number;teeth?:number;smile?:number;asymmetry?:number
}
