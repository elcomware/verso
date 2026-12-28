export const plans = ['Free', 'Mini', 'Max', 'Ultimate'] as const
export type Plan = (typeof plans)[number]
export type Tier = Lowercase<Plan> | 'pro'
const names: Record<Tier, Plan> = {
  free: 'Free',
  mini: 'Mini',
  max: 'Max',
  ultimate: 'Ultimate',
  // Existing subscribers keep every benefit of the old paid tier.
  pro: 'Ultimate',
}
export const isTier = (v: unknown): v is Tier =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(names, v)
export function planName(tier: unknown): Plan {
  return isTier(tier) ? names[tier] : 'Free'
}
export const includesPlan = (current: Plan, minimum: Plan) =>
  plans.indexOf(current) >= plans.indexOf(minimum)
export type Matrix = Record<string, Record<string, number>>
export const pageLimit = (current: Plan, matrix?: Matrix) =>
  matrix?.[current.toLowerCase()]?.pages ?? (current === 'Free' ? 5 : 20)
