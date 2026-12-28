import type { policy } from '../../app/Policy'
import type { Layer } from '../layers/layers.ts'
import { componentPacks, permitted, packNames } from '../plans/buildAccess.ts'
import { includesPlan, plans, type Plan } from '../plans/plans.ts'

export type Rights = ReturnType<typeof policy>
export type Pack = NonNullable<Layer['libraryPack']>
export type CollectionName = keyof typeof componentPacks
// These are standalone defaults only. The server can set each tier independently.
const industry: Record<typeof packNames[number], Plan> = {
  'Hotel essentials':'Mini', 'Studio collection':'Free', 'Campus life':'Max',
  'Field to table':'Free','The ritual':'Max','Inside the studio':'Mini',
  'Field report':'Free','Learning together':'Mini','Open house':'Ultimate',
  'Summit series':'Free','Trail journal':'Mini','Design practice':'Max',
  'Product pulse':'Mini','Sunday fellowship':'Free','Business briefing':'Mini',
}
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
export function canReuseLayers(layers:readonly Layer[], rights:Rights) {
  return rights.enabled('tool.graphics') && rights.can('projects.write') &&
    layers.every(l=>entitled(l.libraryPack, rights))
}
