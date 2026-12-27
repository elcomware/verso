import { features } from './features/release.ts'
import { createContext, useContext } from 'react'
import { plans, type Plan, type Matrix, includesPlan, pageLimit } from './features/plans/plans'

export function policy(
  plan: Plan,
  matrix?: Matrix,
  annual?: Record<string, import('./features/packs/PackOffers').Annual>,
  fr = false,
  purchases?: Record<string, string>,
  signedIn = false,
  issues?: Record<string, import('./features/packs/PackRecovery').Issue>,
  can: (action: import('./workspaceAccess').WorkspaceAction) => boolean = () => true,
) {
  const base = matrix
  const owned = Object.entries(purchases ?? {}).filter(
    ([k, v]) => k.startsWith('pack.') && Date.parse(v) > Date.now() && matrix?.free?.[k] !== undefined,
  )
  if (matrix && owned.length) {
    const tier = plan.toLowerCase()
    matrix = {
      ...matrix,
      [tier]: { ...matrix[tier], ...Object.fromEntries(owned.map(([k]) => [k, 1])) },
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
    matrix ? rules?.[key] === 1 : includesPlan(plan, minimum)
  const pages = pageLimit(plan, matrix)
  const exportable = (kind: string, count: number) => {
    if (kind === 'json') return true
    if (!enabled('export.' + kind, kind === 'mp4' ? 'Max' : 'Free')) return false
    return !['mp4', 'zip', 'pdf'].includes(kind) || count <= (rules?.['export.pages'] ?? pages)
  }
  const unlock = (key: string) =>
    !features.plans ? (fr ? 'Indisponible' : 'Unavailable') :
    plans.filter((p) => base?.[p.toLowerCase()]?.[key] === 1).join(', ') || 'Unavailable'
  const exportPlans = (kind: string, count: number) =>
    plans.filter((p) => policy(p, matrix).exportable(kind, count)).join(', ') || 'Unavailable'
  return {
    plan,
    base,
    owned: Object.fromEntries(owned),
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
