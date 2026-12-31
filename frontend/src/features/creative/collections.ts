import { id, importProject, createProject, type Page } from '../projects/model'
import { blockedLayerKey, entitled, type CollectionName, type Rights } from './access'
import { original, sample } from './photos'

type Options = {
  format?:'square'|'portrait'; pages?:number; pack?:CollectionName; photos?:string[]
  legacyIds?:boolean; preview?:boolean
}

// The plan prompt needs the complete list before it can load the editable recipe
// or any original photos. Tests compare each new entry with its actual layers.
function album(name:string,keywords:string,parts:string[],options:Options={}) {
  const {format='square',pages=5,pack,photos=[],legacyIds=false,preview=false}=options
  const assets=[...parts.map(k=>'component.'+k),...photos.map(k=>'photo.'+k)]
  return {name,keywords,format,pages,pack,assets,legacyIds,preview}
}
export const carousels = {
  violet:album('Violet Grid','',[],{pack:'Violet Grid',legacyIds:true}),
  coral:album('Coral Noir','',[],{pack:'Coral Noir',pages:4,legacyIds:true}),
  indigo:album('Indigo Wave','learn English language learning study education apprendre anglais langue cours',[],
    {pack:'Violet Grid',preview:true}),
  signal:album('Signal Stripe','presentation pitch focus présentation exposé rayures',['pinstripe','pennant']),
  lilac:album('Lilac Arc','reading books lecture livres',['arc','spark']),
  ledger:album('Garden Grid','ledger gardening plants jardinage potager',['ticket','rosette','rail'],{format:'portrait'}),
  citrus:album('Citrus Studio','English conversation speaking anglais oral',['port'],{
    pack:'Violet Grid',pages:3,photos:['english-listening','english-conversation','english-progress']}),
  current:album('Night Current','podcast audio waves ondes',['current','echo']),
  atlas:album('Fieldwork Atlas','city photography street ville photographie rue',['pennant','port','spark','rail'],{format:'portrait'}),
  dusk:album('Dusk Sessions','live music concert musique scène',['pinstripe','echo','spark','ticket']),
}
export type CarouselKey=keyof typeof carousels
export const carouselKeys=Object.keys(carousels) as CarouselKey[]
async function loadPages(key:CarouselKey,fr:boolean) {
  switch(key){
    case 'violet':return (await import('../../../../assets/builtin/templates/violet.json')).default
    case 'coral':return (await import('../../../../assets/builtin/templates/coral.json')).default
    case 'indigo':return (await import('../../../../assets/builtin/templates/indigo.json')).default
    default:{
      const {editionPages}=await import('./editions')
      if(typeof document!=='undefined'&&document.fonts)await (await import('../rendering/render')).fonts
      return editionPages(key,fr?'fr':'en')
    }
  }
}
export function isCarousel(key:unknown):key is CarouselKey {
  return typeof key==='string' && Object.hasOwn(carousels,key)
}

export function slideCover(key:CarouselKey,index:number) {
  if(isCarousel(key) && Number.isInteger(index) && index>=0 && index<carousels[key].pages)
    return sample(key+'-'+(index+1))
}

export function collectionAccess(key:CarouselKey) {
  const {pack,assets}=carousels[key]
  return ['template.'+key,'tool.templates','tool.graphics',...(pack?['pack.'+pack]:[]),...assets]
}

export function canOpenCollection(key:CarouselKey,rights:Rights) {
  return isCarousel(key) && collectionAccess(key).every(rule=>rights.enabled(rule)) && entitled(carousels[key].pack,rights) &&
    rights.can('projects.write') && rights.can('assets.read')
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
  const data=await loadPages(key,rights.fr)
  if(!permitted() || !Array.isArray(data) || data.length!==album.pages)return
  const pages=structuredClone(data) as Page[]
  const layers=pages.flatMap(p=>p.layers??[])
  if(blockedLayerKey(layers,current()))return
  const media=new Map<string,Promise<string>>()
  for(const p of pages) {
    p.id=id()
    // Older collections use exact, page-local layer IDs in their colour rules.
    if(!album.legacyIds)freshIds(p)
    for(const layer of p.layers??[]) {
      if(album.pack)layer.libraryPack??=album.pack
      if(layer.photo){
        const ref=layer.photo
        if(!media.has(ref))media.set(ref,original(ref))
        layer.photo=await media.get(ref)!
        if(!permitted())return
      }
    }
  }
  if(!permitted()||blockedLayerKey(layers,current()))return
  const project=importProject(JSON.stringify({...createProject(),name:album.name,format:album.format,
    contentType:'carousel',pages,locale:current().fr?'fr':'en'}))
  project.name=album.name
  return project
}
