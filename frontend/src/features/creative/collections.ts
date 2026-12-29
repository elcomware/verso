import { id, importProject, createProject, type Page } from '../projects/model'
import { entitled, type CollectionName, type Rights } from './access'
import { original, sample } from './photos'

type Album = { name:string; pack:CollectionName; pages:number; legacyIds:boolean; preview:boolean }
// Display names and entitlement keys are independent. The private Indigo
// preview reuses Violet Grid access without adding a product or a paid tier.
export const carousels = {
  violet:{name:'Violet Grid',pack:'Violet Grid',pages:5,legacyIds:true,preview:false},
  coral:{name:'Coral Noir',pack:'Coral Noir',pages:4,legacyIds:true,preview:false},
  indigo:{name:'Indigo Wave',pack:'Violet Grid',pages:5,legacyIds:false,preview:true},
} as const satisfies Record<string,Album>
export type CarouselKey=keyof typeof carousels
export const carouselKeys=Object.keys(carousels) as CarouselKey[]
const loaders:Record<CarouselKey,()=>Promise<{default:unknown}>>={
  violet:()=>import('./assets/violet.json'),
  coral:()=>import('./assets/coral.json'),
  indigo:()=>import('./assets/indigo.json'),
}
export function isCarousel(key:unknown):key is CarouselKey {
  return typeof key==='string' && Object.hasOwn(carousels,key)
}

export function slideCover(key:CarouselKey,index:number) {
  if(isCarousel(key) && Number.isInteger(index) && index>=0 && index<carousels[key].pages)
    return sample(key+'-'+(index+1))
}

export function canOpenCollection(key:CarouselKey,rights:Rights) {
  return isCarousel(key) && rights.enabled('template.'+key) && entitled(carousels[key].pack,rights) && rights.can('projects.write') &&
    rights.can('assets.read') && rights.enabled('tool.templates') && rights.enabled('tool.graphics')
}

// Keep the authored role prefix for palette edits. Every insertion gets its
// own layer and group identities, including nested and empty containers.
function freshIds(p:Page) {
  const suffix='__'+p.id.slice(0,16)
  const fresh=(key:string)=>key+suffix
  for(const c of p.containers??[]){
    c.id=fresh(c.id)
    if(c.parent)c.parent=fresh(c.parent)
  }
  for(const l of p.layers??[]){
    l.id=fresh(l.id)
    if(l.folderId)l.folderId=fresh(l.folderId)
    if(l.hiddenBy)l.hiddenBy=fresh(l.hiddenBy)
    for(const f of l.ancestors??[])f.id=fresh(f.id)
  }
}

export async function openCollection(key:CarouselKey,rights:Rights,current=()=>rights) {
  const permitted=()=>canOpenCollection(key,current())
  if(!permitted())return
  const album=carousels[key]
  const data=await loaders[key]()
  if(!permitted() || !Array.isArray(data.default) || data.default.length!==album.pages)return
  const pages=structuredClone(data.default) as Page[]
  const media=new Map<string,Promise<string>>()
  for(const p of pages) {
    p.id=id()
    // Older collections use exact, page-local layer IDs in their colour rules.
    if(!album.legacyIds)freshIds(p)
    for(const layer of p.layers??[]) {
      layer.libraryPack=album.pack
      if(layer.photo){
        const ref=layer.photo
        if(!media.has(ref))media.set(ref,original(ref))
        layer.photo=await media.get(ref)!
        if(!permitted())return
      }
    }
  }
  if(!permitted())return
  const project=importProject(JSON.stringify({...createProject(),name:album.name,format:'square',
    contentType:'carousel',pages,locale:current().fr?'fr':'en'}))
  project.name=album.name
  return project
}
