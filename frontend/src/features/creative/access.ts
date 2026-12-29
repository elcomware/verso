import { getMotionAccess } from '../animation/motionAccess.ts'
import type { policy } from '../../app/Policy'
import type { Layer } from '../layers/layers.ts'
import { componentPacks, permitted, packNames, packMinimum } from '../plans/buildAccess.ts'
import { includesPlan, plans, type Plan } from '../plans/plans.ts'

export type Rights = ReturnType<typeof policy>
export type Pack = NonNullable<Layer['libraryPack']>
export type CollectionName = keyof typeof componentPacks
// These are standalone defaults only. The server can set each tier independently.
const industry=Object.fromEntries(packNames.map(name=>[name,packMinimum(name)])) as Record<typeof packNames[number], Plan>
export const defaultsByPack = { ...industry, ...componentPacks }
export function entitled(pack: Pack | undefined, rights: Rights) {
  if (!pack) return true
  if (!Object.hasOwn(defaultsByPack,pack) || !rights.enabled('packs')) return false
  const key = 'pack.'+pack
  if (!rights.enabled(key,defaultsByPack[pack])) return false
  if (!rights.base) return true
  // The effective matrix overlays separately purchased packs. Recheck expiry.
  return rights.base[rights.plan.toLowerCase()]?.[key]===1 ||
    (rights.signedIn && Date.parse(rights.licences[key] ?? '') > Date.now())
}
export function eligible(pack:Pack, rights:Rights) {
  return plans.filter(p => permitted(p,'packs',true,rights.base) &&
    permitted(p,'pack.'+pack,includesPlan(p,defaultsByPack[pack]),rights.base))
}
export function accessLabel(pack:Pack|undefined, rights:Rights) {
  if (!pack) return rights.fr ? 'Inclus' : 'Included'
  if (entitled(pack,rights)) return rights.fr ? 'Disponible' : 'Available'
  const tiers = eligible(pack,rights)
  return tiers.join(' · ') || (rights.fr ? 'Sur autorisation' : 'Restricted')
}
// Reuse the same provenance and motion rules for the detail panel even
// when the current account is entitled to everything in the template.
export function layerAccessKeys(layers:readonly Layer[]) {
  const keys=new Set<string>()
  for(const layer of layers) {
    if(layer.libraryPack)keys.add('pack.'+layer.libraryPack)
    if(layer.kind==='element')keys.add('object.'+layer.elementId)
    if(layer.libraryItem)keys.add(layer.libraryItem)
    for(const key of getMotionAccess(layer))keys.add(key)
  }
  return [...keys]
}

// Object IDs and provenance can only add restrictions. Never trust a
// supplied plan or a stored item label to grant access to a library object.
export function blockedLayerKey(layers:readonly Layer[],rights:Rights) {
  for(const layer of layers){
    if(layer.libraryPack&&!entitled(layer.libraryPack,rights))return 'pack.'+layer.libraryPack
    if(layer.kind==='element'&&!rights.enabled('object.'+layer.elementId))return 'object.'+layer.elementId
    if(layer.libraryItem&&!rights.enabled(layer.libraryItem))return layer.libraryItem
    const motion=getMotionAccess(layer).find(key=>!rights.enabled(key))
    if(motion)return motion
  }
}

export function canReuseLayers(layers:readonly Layer[], rights:Rights) {
  return rights.enabled('tool.graphics') && rights.can('projects.write') && !blockedLayerKey(layers,rights)
}

export function requireLayers(layers:readonly Layer[],rights:Rights) {
  const blocked=blockedLayerKey(layers,rights)
  if(!blocked)return true
  rights.requireAccess(blocked)
  return false
}
