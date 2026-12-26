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
export const benefits: Record<Plan, { purpose: string; features: string[] }> = {
  Free: {
    purpose: 'Create everyday posts',
    features: ['Free templates and image search', 'Up to 5 pages per design', 'Image exports and manual sharing'],
  },
  Mini: {
    purpose: 'Build longer carousels',
    features: ['Everything in Free', 'Mini industry packs', 'Up to 20 pages with PDF and ZIP export'],
  },
  Max: {
    purpose: 'Design with motion',
    features: ['Everything in Mini', 'Max template collections', 'MP4 export on supported devices'],
  },
  Ultimate: {
    purpose: 'Run scheduled campaigns',
    features: ['Everything in Max', 'All built-in industry packs', 'Automatic posting to connected accounts'],
  },
}
