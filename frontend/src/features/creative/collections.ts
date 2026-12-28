import { id, importProject, createProject, type Page } from '../projects/model'
import { entitled, type Rights } from './access'
import { original, sample } from './photos'

export const carouselNames={violet:'Violet Grid', coral:'Coral Noir'} as const
type Key=keyof typeof carouselNames
export const slideCover=(key:Key,index:number)=>sample(key+'-'+(index+1))

export async function openCollection(key:Key, rights:Rights) {
  const pack=carouselNames[key]
  const permitted=()=>pack && entitled(pack,rights) && rights.can('projects.write') &&
    rights.can('assets.read') && rights.enabled('tool.templates') && rights.enabled('tool.graphics')
  if(!permitted())return
  const data=key==='violet'?await import('./assets/violet.json'):await import('./assets/coral.json')
  const pages=structuredClone(data.default) as Page[]
  const media=new Map<string,Promise<string>>()
  for(const p of pages) {
    p.id=id()
    for(const layer of p.layers??[]) {
      layer.libraryPack=pack
      if(layer.photo){
        const ref=layer.photo
        if(!media.has(ref))media.set(ref,original(ref))
        layer.photo=await media.get(ref)!
      }
    }
  }
  if(!permitted())return
  const project=importProject(JSON.stringify({...createProject(),name:pack,format:'square',
    contentType:'carousel',pages,locale:rights.fr?'fr':'en'}))
  project.name=pack
  return project
}
