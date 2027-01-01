import { brandLocked } from './brand.ts'
import type { Page, Project } from '../projects/model.ts'
import type { Layer } from '../layers/layers.ts'

export type PhotoScope={all:boolean;preserve:boolean;index:number}
export type BundledPhotoProof={photo:string;working:string}
export type PhotoTarget={pageId:string;layerId:string;source:string;name:string;index:number}
export type BrandPhotoPlan={source:string;targets:PhotoTarget[]}
export const photoTargetKey=(target:Pick<PhotoTarget,'pageId'|'layerId'>)=>JSON.stringify([target.pageId,target.layerId])

function candidates(doc:Project,scope:PhotoScope) {
  if(doc.videoProject||doc.contentType==='video'||doc.contentType==='mockup'||doc.mockup)return []
  return doc.pages.flatMap((page,index)=>{
    if((!scope.all&&scope.index!==index)||brandLocked(page)||(scope.preserve&&page.ownTheme))return []
    return (page.layers??[]).flatMap(layer=>{
      // Do not infer semantics for legacy backgrounds, grouped/hidden/locked
      // content, pack-derived media, or a photo without a known bundled key.
      if(layer.kind!=='image'||!layer.photo||layer.locked||layer.hidden||layer.hiddenBy||
        layer.folderId||layer.folderName||layer.ancestors?.length||layer.libraryPack||
        !layer.libraryItem?.startsWith('photo.studio-'))return []
      return [{pageId:page.id,layerId:layer.id,source:layer.libraryItem,name:layer.name??layer.id,index,layer}]
    })
  })
}
export function candidateKeys(doc:Project,scope:PhotoScope) {
  return [...new Set(candidates(doc,scope).map(t=>t.source))]
}
export function photoTargets(doc:Project,scope:PhotoScope,proof:ReadonlyMap<string,BundledPhotoProof>):PhotoTarget[] {
  const claimed=new Set(doc.imageSources?.map(s=>s.working)??[])
  return candidates(doc,scope).flatMap(({layer,...target})=>{
    const canonical=proof.get(target.source)
    return canonical&&canonical.photo===layer.photo&&!claimed.has(canonical.working)?[target]:[]
  })
}
// Apply ONLY explicit exact target identities. Keep geometry, masks, effects,
// text and other layers. Reset source-specific crop/trim; never relabel a
// previous asset as the new one or attach fabricated original provenance.
export function replaceBrandPhotos(doc:Project,pages:Page[],scope:PhotoScope,
  proof:ReadonlyMap<string,BundledPhotoProof>,plan:BrandPhotoPlan):Page[] {
  const source=proof.get(plan.source)
  const claimed=new Set(doc.imageSources?.map(s=>s.working)??[])
  if(!source||claimed.has(source.working)||!plan.targets.length)throw Error('Unverified brand photo')
  const permitted=new Map(photoTargets(doc,scope,proof).map(t=>[photoTargetKey(t),t]))
  const selected=new Set<string>()
  for(const target of plan.targets){
    const key=photoTargetKey(target), item=permitted.get(key)
    if(!item||selected.has(key)||item.source!==target.source||item.source===plan.source||
      item.index!==target.index)throw Error('Photo replacement scope changed')
    selected.add(key)
  }
  let changed=0
  const next=pages.map((page,index)=>{
    if(page.id!==doc.pages[index]?.id)throw Error('Photo page changed')
    if(!page.layers)return page
    const layers=page.layers.map(layer=>{
      const key=photoTargetKey({pageId:page.id,layerId:layer.id})
      if(!selected.has(key))return layer
      const target=permitted.get(key)!
      if(layer.kind!=='image'||layer.photo!==proof.get(target.source)?.photo||
        layer.libraryItem!==target.source||layer.locked||layer.hidden||layer.libraryPack||
        layer.folderId||layer.ancestors?.length)throw Error('Photo layer changed')
      const {cropX,cropY,zoom,trim,libraryPack,...frame}=layer
      changed++
      return {...frame,photo:source.photo,libraryItem:plan.source} satisfies Layer
    })
    return layers.some((l,i)=>l!==page.layers![i])?{...page,layers}:page
  })
  if(changed!==selected.size)throw Error('Photo layer missing')
  return next
}
