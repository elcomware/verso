import {brandFieldFace} from '../brand/brand.ts'
import { content,stack } from '../layers/layers.ts'
import type { Project } from '../projects/model.ts'
import type { Face } from './faces.ts'
import { fontAvailable } from './localFonts.ts'

type Usage={page:number;name:string;example:string}
export function missingFaces(project:Project){
  const affected=new Map<Face,Usage[]>()
  function record(face?:Face,usage?:Usage){
    if(!face||fontAvailable(face))return
    if(!affected.has(face))affected.set(face,[])
    if(usage)affected.get(face)!.push(usage)
  }
  project.pages.forEach((page,i)=>{
    record(page.brand?.font)
    record(page.brand?.heading)
    record(page.brand?.labelStyle?.face)
    for(const layer of stack(page)){
      if(layer.kind!=='text')continue
      const base=layer.face??brandFieldFace(page.brand,layer.field)
      const faces=new Set<Face|undefined>([base])
      for(const runs of Object.values(layer.runs??{}))for(const span of runs??[])faces.add(span.typeface)
      const example=(content(page,layer,project.locale)||content(page,layer,project.locale==='fr'?'en':'fr')).trim().slice(0,80)
      const name=layer.name||example||layer.field||layer.id
      for(const face of faces)record(face,{page:i+1,name,example})
    }
  })
  return affected
}

// Only the isolated, newly keyed copy from prepareProject may be changed.
// A brand default and a styled span may independently reference the same face.
export function replaceInCopy(copy:Project,id:string,from:Face,to:Face){
  copy.id=id
  for(const note of copy.reviewComments??[])note.projectId=id
  for(const page of copy.pages){
    if(page.brand?.font===from)page.brand.font=to
    if(page.brand?.heading===from)page.brand.heading=to
    if(page.brand?.labelStyle?.face===from)page.brand.labelStyle.face=to
    for(const layer of page.layers??[]){
      if(layer.face===from)layer.face=to
      for(const runs of Object.values(layer.runs??{}))for(const span of runs??[]){
        if(span.typeface===from)span.typeface=to
      }
    }
  }
}
