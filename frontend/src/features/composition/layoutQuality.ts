import type { Scene } from '../rendering/scene'

// Normalised to the 1080px design surface. Check the occupied lines rather
// than the surrounding text boxes, which may intentionally share a row.
export function readableLayout(scene: Scene) {
  if (scene.overflow) return false
  const lines: {left:number;right:number;top:number;bottom:number;id:string}[]=[]
  for(const {l,x,y,w,align,raw,rows,size} of scene.items) {
    if(l.kind!=='text'||l.hidden||!raw.trim())continue
    if(size<(l.field==='title'?48:l.field==='body'?32:23))return false
    for(const row of rows){
      if(!row.width)continue
      const left=x+(w-row.width)*(align==='left'?0:align==='center'?.5:1)
      const right=left+row.width,top=y+row.top,bottom=top+row.size
      if(left<-.5 || right>scene.w+.5 || top<-.5 || bottom>scene.h+.5)return false
      if(lines.some(o=>o.id!==l.id && left<o.right && right>o.left && top<o.bottom && bottom>o.top))return false
      lines.push({left,right,top,bottom,id:l.id})
    }
  }
  return lines.length>0
}
