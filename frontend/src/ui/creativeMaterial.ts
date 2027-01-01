import type { Category } from './CategoryIcon'
// Group by actual creative content, not by source, plan, licence or purchase state.
// Reuse the existing semantic category hues; no independent palette.
export type CreativeMaterial = 'photo' | 'background' | 'pattern' | 'components' | 'collection'
export function imageMaterial(kind:'Photo'|'Background'):CreativeMaterial {
  return kind==='Background'?'background':'photo'
}
export function packMaterial(photos:number,parts:readonly string[]):CreativeMaterial {
  if(photos>0)return parts.length?'collection':'photo'
  if(parts.length)return parts.every(kind=>kind==='pattern')?'pattern':'components'
  return 'collection'
}
const materialCategories:Record<CreativeMaterial,Category>={
  photo:'media',background:'infographic',pattern:'infographic',components:'templates',collection:'packs'
}
export function materialCategory(material:CreativeMaterial):Category {
  return materialCategories[material]
}
