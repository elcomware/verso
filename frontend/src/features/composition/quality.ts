import type { Project } from '../projects/model'
import { compose, type Scene } from '../rendering/scene'
import { measureCopy } from '../rendering/artGuard'
import { paint } from '../rendering/render'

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

// Geometry ignores tint, gradients, photographs and overlays. Reuse one small
// background proof for both languages and discard it with the current batch.
export async function proofContrast(project:Project, surface:HTMLCanvasElement, cancelled:()=>boolean) {
  for(const page of project.pages){
    if(cancelled())return false
    const scene=compose(page,project.format,'en')
    await paint(surface,page,project.format,'en',.25,0,'',true,undefined,scene)
    if(cancelled())return false
    const samples=surface.getContext('2d')!.getImageData(0,0,surface.width,surface.height).data
    for(const layout of [scene,compose(page,project.format,'fr')]){
      const metrics=measureCopy(surface,layout,samples)
      if(!metrics.length||metrics.some(sample=>sample.ratio<sample.goal))return false
    }
  }
  return true
}

// Retain only the visual choices from the last batch. Project IDs, timestamps,
// copy and the image bytes themselves must never enter the comparison.
export function coverSignature(project:Project) {
  const page=project.pages[0]
  return JSON.stringify([page.fill,page.layers?.map(l=>[
    l.kind,l.elementId,l.face,l.ink,l.x,l.y,l.w,l.h,l.angle,l.opacity,l.photo?.length,
  ])])
}
