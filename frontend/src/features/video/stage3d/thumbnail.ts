import {renderer} from '../motion'
import type { Page, Project } from '../../projects/model'

// Both lists share a low-resolution frame. Schedule the small CPU renders
// serially and only when an on-screen scene needs them.
const cache=new WeakMap<Page,{key:string,fonts:unknown,frame:Promise<HTMLCanvasElement>}>()
let work:Promise<void>=Promise.resolve()
export function stageThumbnail(dst:HTMLCanvasElement,project:Project,page:Page,factor:number,fonts:unknown){
  const key=JSON.stringify([project.format,project.locale,factor])
  let hit=cache.get(page)
  if(!hit||hit.key!==key||hit.fonts!==fonts){
    const frame=work.then(async()=>{
      await new Promise<void>(ready=>requestAnimationFrame(()=>ready()))
      const canvas=document.createElement('canvas')
      const engine=renderer()
      try{
        // This is a still of this cut, independent of neighbouring clips.
        const one={...project,pages:[page],captions:undefined,captionsFr:undefined}
        await engine.draw(canvas,one,page,Math.min(2,page.duration/2),{...page.timing!,dissolve:undefined},factor)
        return canvas
      }finally{engine.dispose()}
    })
    hit={key,frame,fonts}
    cache.set(page,hit)
    work=frame.then(()=>{},()=>{if(cache.get(page)===hit)cache.delete(page)})
  }
  return hit.frame.then(frame=>{
    dst.width=frame.width
    dst.height=frame.height
    dst.getContext('2d')!.drawImage(frame,0,0)
  })
}
