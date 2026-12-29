import type { Brand } from '../brand/brand.ts'
import { contour, pigments } from '../layers/elements/elementPalette.ts'
import { elements } from '../layers/elements/catalog.ts'
import { peoplePaths } from '../layers/elements/people.ts'
import { categories, elementFrame, elementColors } from '../layers/elements/elements.ts'
import { motifs } from '../packs/motifs/library.ts'
import { shapesFor } from '../backgrounds/motifLayers.ts'
import { builtInFaces, fontNames } from '../typography/faces.ts'
import { id, type Format, type Page } from '../projects/model.ts'
import { type Layer, libraryPacks } from '../layers/layers.ts'
import { parts, buildPart, type Part } from './parts.ts'
import { entitled, type Pack, type Rights } from './access.ts'
type Slot = { name:readonly [string,string]; key:string; category:readonly [string,string]; pack?:Pack }
export type Entry = Slot & ({kind:'component';part:Part} |
  {kind:'vector';asset:typeof elements[number]} | {kind:'pattern';motif:typeof motifs[number]})
const registered = new Set<string>(libraryPacks)
function requirePack(name:string): Pack {
  if (!registered.has(name)) throw Error('Unknown library collection '+name)
  return name as Pack
}
export const fonts = builtInFaces.map(id=>({id,name:fontNames[id]}))
export const catalogue:Entry[] = [
  ...parts.map((part):Entry=>({key:'part/'+part.key,name:part.title,pack:part.pack,category:['Components','Composants'],kind:'component',part})),
  ...[...elements,...peoplePaths].map((asset):Entry=>({key:'vector/'+asset.id,name:[asset.en,asset.fr],kind:'vector',asset,
    category:asset.person || asset.id>=151 && asset.id<=190?['People','Personnages']: [categories[asset.category][0],categories[asset.category][1]]})),
  ...motifs.map((motif):Entry=>({key:'pattern/'+motif.name,name:motif.labels,category:['Patterns','Motifs'],pack:requirePack(motif.name),kind:'pattern',motif})),
]
export function entryRule(e:Entry) {
  if(e.kind==='vector')return 'object.'+e.asset.id
  return e.kind==='component'?'component.'+e.part.key:'pattern.'+e.motif.name
}
const index=new Map(catalogue.map(a=>[a.key,a]))
export function materialise(entry:Entry,format:Format,page:Page,fr:boolean,value?:number,color?:string,preview=false,b?:Brand|null): Layer[] {
  if(entry.kind==='component') return buildPart(entry.part,format,fr,value,color,preview,b)
  if(entry.kind==='pattern') {
    const {shapes}=shapesFor(b?{...entry.motif,deep:b.ink,paper:b.paper,accent:b.accent,gold:b.accent}:entry.motif,page.light,format)
    return shapes.map((shape,i)=>({...shape,id:id(),name:entry.name[Number(fr)]+' '+(i+1),libraryPack:entry.pack}))
  }
  const {asset}=entry
  const frame=elementFrame(asset,format)
  return [{kind:'element',id:id(),name:entry.name[Number(fr)],elementId:asset.id,
    ink:color??(pigments[asset.id] ? b?.ink??contour : b?(page.light?b.ink:b.paper):preview?'#241c44':elementColors(page).ink),...frame}]
}
// Resolve the stored rule by key rather than trusting caller-supplied metadata.
export function instantiate(key:string,format:Format,page:Page,rights:Rights,value?:number,color?:string,b?:Brand|null) {
  const e=index.get(key)
  if (!e || !rights.can('projects.write') || !rights.can('assets.read') ||
      !rights.enabled('tool.graphics') || !rights.enabled(entryRule(e)) || !entitled(e.pack,rights)) return
  const layers=materialise(e,format,page,rights.fr,value,color,false,b)
  return e.kind==='vector'?layers:layers.map(l=>({...l,libraryItem:entryRule(e)}))
}
