import { editorMatrix, inBuild, packLicences, permitted } from '../features/plans/buildAccess.ts'
import { features } from './release.ts'
import { createContext, useContext } from 'react'
import { plans, type Plan, type Matrix, includesPlan, pageLimit } from '../features/plans/plans'

export function policy(
  plan: Plan,
  matrix?: Matrix,
  annual?: Record<string, import('../features/packs/PackOffers').Annual>,
  fr = false,
  purchases?: Record<string, string>,
  signedIn = false,
  issues?: Record<string, import('../features/packs/PackRecovery').Issue>,
  can: (action: import('../features/accounts/workspaceAccess').WorkspaceAction) => boolean = () => true,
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
  const enabled = (key: string, minimum: Plan = 'Free') =>
    (key === 'books' ? features.articles : key in features ? features[key as keyof typeof features] : true)
    && permitted(plan, key, includesPlan(plan, minimum), matrix)
  const pages = pageLimit(plan, matrix)
  const exportable = (kind: string, count: number) => {
    if (kind === 'json') return true
    if (kind === 'mp4' && !enabled('video')) return false
    if (!enabled('export.' + kind, kind === 'mp4' ? 'Max' : 'Free')) return false
    return !['mp4', 'zip', 'pdf'].includes(kind) || count <= (rules?.['export.pages'] ?? pages)
  }
  const unlock = (key: string) =>
    !features.plans ? (fr ? 'Indisponible' : 'Unavailable') :
    plans.filter((p) => permitted(p,key,false,base)).join(', ') || 'Unavailable'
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
    pages,
    exportable,
    unlock,
    exportPlans,
    rules,
  }
}
export const PolicyContext = createContext(policy('Free'))
export const usePolicy = () => useContext(PolicyContext)
