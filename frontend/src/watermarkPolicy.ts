import type { Plan } from './features/plans/plans.ts'

export type Mark = { name: string; logo: string; corner: 'tl' | 'tr' | 'bl' | 'br' }
export const emptyMark: Mark = { name: '', logo: '', corner: 'bl' }
export const hasMark = (m: Mark) => !!(m.name.trim() || m.logo)
export function parseMark(raw: unknown): Mark {
  if (!raw || typeof raw !== 'object') throw Error('Invalid watermark')
  const mark = raw as Mark
  if (typeof mark.name !== 'string' || mark.name.length > 48 || /[\p{Cc}]/u.test(mark.name)
    || typeof mark.logo !== 'string' || mark.logo.length > 240000
    || (mark.logo && !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(mark.logo))
    || !['tl', 'tr', 'bl', 'br'].includes(mark.corner)) throw Error('Invalid watermark')
  return { name: mark.name.trim(), logo: mark.logo, corner: mark.corner }
}

// Public build configuration, never an account grant. Unknown options fail closed.
export function markRules(plan: Plan, mode = 'paid', eligible = 'mini,max,ultimate') {
  const off = mode === 'off'
  const paid = plan === 'Mini' || plan === 'Max' || plan === 'Ultimate'
  const listed = eligible.toLowerCase().split(',').map(v => v.trim()).includes(plan.toLowerCase())
  const optional = mode === 'optional' || (mode === 'paid' && paid && listed)
  return { off, optional, visible: (hidden: boolean) => !off && !(hidden && optional) }
}

export function chooseMark(defaultMark: Mark, override?: Mark) {
  return override === undefined ? defaultMark : override
}
