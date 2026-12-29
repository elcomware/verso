import { editorMatrix, inBuild, packLicences } from '../features/plans/buildAccess.ts'
import { allows, catalogue } from '../features/plans/catalogue.ts'
import { features } from './release.ts'
import { createContext, useContext } from 'react'
import { plans, type Plan, type Matrix, pageLimit, videoSceneLimit, isVideoProject } from '../features/plans/plans'

export function policy(
  plan: Plan,
  matrix?: Matrix,
  annual?: Record<string, import('../features/packs/PackOffers').Annual>,
  fr = false,
  purchases?: Record<string, string>,
  signedIn = false,
  issues?: Record<string, import('../features/packs/PackRecovery').Issue>,
  can: (action: import('../features/accounts/workspaceAccess').WorkspaceAction) => boolean = () => true,
  explain?: (key:string)=>void,
) {
  const base = editorMatrix(matrix)
  const owned = Object.entries(signedIn ? purchases ?? {} : {}).filter(
    ([k, v]) => k.startsWith('pack.') && inBuild(plan, k) && inBuild(plan,'packs') && Date.parse(v) > Date.now() && matrix?.free?.[k] !== undefined,
  )
  const licences = packLicences(plan,matrix,Object.fromEntries(owned))
  matrix = base
  if (matrix && owned.length) {
    const tier = plan.toLowerCase()
    matrix = {
      ...matrix,
      [tier]: { ...matrix[tier], ...Object.fromEntries(Object.keys(licences).map((k) => [k, 1])) },
    }
  }
  const packIssues = Object.fromEntries(
    Object.entries(signedIn ? (issues ?? {}) : {}).filter(
      ([key]) =>
        key.startsWith('pack.') && matrix?.free?.[key] !== undefined && !owned.some(([k]) => k === key),
    ),
  )
  const rules = matrix?.[plan.toLowerCase()]
  const available = (id:string) => id==='books' ? features.articles :
    id==='sync.google' ? features.drive :
    Object.hasOwn(features,id) ? features[id as keyof typeof features] : true
  const enabled=(key:string, minimum:Plan='Free')=>allows(plan,key,base,licences,minimum,available)
  const eligible=(key:string)=>plans.filter(t=>allows(t,key,base,licences,'Free',available))
  const requireAccess=(key:string)=>{
    if(enabled(key))return true
    explain?.(key)
    return false
  }
  const label=(key:string)=>catalogue.get(key)?.[fr?'fr':'en']??key
  const pages = pageLimit(plan, matrix)
  const videoScenes = enabled('video') ? videoSceneLimit(plan,matrix) : 0
  const projectLimit = (doc: Parameters<typeof isVideoProject>[0]) => isVideoProject(doc) ? videoScenes : pages
  const exportable = (kind: string, count: number) => {
    if (kind === 'json') return true
    if (kind === 'mp4' && !enabled('video')) return false
    if (!enabled('export.' + kind, kind === 'mp4' ? 'Max' : 'Free')) return false
    if(kind==='mp4')return count<=videoScenes
    return !['zip', 'pdf'].includes(kind) || count <= (rules?.['export.pages'] ?? pages)
  }
  const unlock = (key: string) =>
    !features.plans ? (fr ? 'Indisponible' : 'Unavailable') :
    eligible(key).join(', ') || (fr?'Indisponible':'Unavailable')
  const exportPlans = (kind: string, count: number) =>
    plans.filter((p) => policy(p, matrix).exportable(kind, count)).join(', ') || 'Unavailable'
  return {
    plan,
    base,
    owned: Object.fromEntries(owned),
    licences,
    annual,
    packIssues,
    can,
    signedIn,
    fr,
    matrix,
    enabled,
    requireAccess,
    eligible,
    label,
    pages,
    videoScenes,
    projectLimit,
    exportable,
    unlock,
    exportPlans,
    rules,
  }
}
export const PolicyContext = createContext(policy('Free'))
export const usePolicy = () => useContext(PolicyContext)
