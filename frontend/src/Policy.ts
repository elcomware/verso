import { createContext, useContext } from 'react'
import { plans, type Plan, type Matrix, includesPlan, pageLimit } from './plans'

export function policy(plan: Plan, matrix?: Matrix) {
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
    plans.filter((p) => matrix?.[p.toLowerCase()]?.[key] === 1).join(', ') || 'Unavailable'
  const exportPlans = (kind: string, count: number) =>
    plans.filter((p) => policy(p, matrix).exportable(kind, count)).join(', ') || 'Unavailable'
  return { matrix, enabled, pages, exportable, unlock, exportPlans, rules }
}
export const PolicyContext = createContext(policy('Free'))
export const usePolicy = () => useContext(PolicyContext)
