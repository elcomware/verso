import { families } from '../projects/model.ts'

// Shared with the existing full pattern editor. Saved style IDs remain stable.
export const patternGroups = [
  {name:'Soft',fr:'Doux',choices:[13,14,15,16,17,18]},
  {name:'Detailed',fr:'Détaillé',choices:[6,7,8,9,10,11]},
  {name:'Studio',fr:'Studio',choices:[19,20,21,22,23,24]},
  {name:'Classic',fr:'Classique',choices:[12,0,1,2,3,4,5]},
] as const

const plain=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
function matches(text:string,query:string) {
  const terms=plain(text)
  return plain(query).split(/\s+/).every(word=>terms.includes(word))
}
export function overviewPatterns(query:string):number[] {
  // Four genuinely available, different authored pattern families. All
  // other families remain searchable and can be browsed in the full tool.
  if(!query.trim())return [13,16,10,19]
  return patternGroups.flatMap(group=>group.choices.filter(style=>style!==12&&
    matches([families[style],group.name,group.fr,'texture textures pattern patterns motif motifs'].join(' '),query)))
}

const frenchNames:Record<string,string>={
  Ceramics:'Céramiques',Courtyard:'Cour',Dining:'Salle à manger',Skincare:'Soins de la peau',
  Portrait:'Portrait',Furniture:'Mobilier',Mountains:'Montagnes',Architecture:'Architecture',
}
export const photoLabel=(name:string,fr:boolean)=>fr?frenchNames[name]??name:name
type Photo=readonly [string,string]
export function matchingPhotos(photos:readonly Photo[],query:string):Photo[] {
  if(query.trim())return photos.filter(([name])=>matches([name,photoLabel(name,true),'photo photos photograph photographs photographie photographies'].join(' '),query))
  const preferred=photos.filter(([name])=>name==='Courtyard'||name==='Furniture')
  return (preferred.length?preferred:photos).slice(0,2)
}
export function colourSearch(query:string) {
  if(!query.trim()||/^#[0-9a-f]{0,6}$/i.test(query.trim())||/^[0-9a-f]{6}$/i.test(query.trim()))return true
  return matches('colour color couleur colours colors couleurs palette hex white black red blue green yellow blanc noir rouge bleu vert jaune',query)
}
