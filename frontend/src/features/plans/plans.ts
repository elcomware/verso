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

export const frenchBenefits: typeof benefits = {
  Free: {
    purpose: 'Créer vos publications du quotidien',
    features: ['Modèles gratuits et recherche d’images', 'Jusqu’à 5 pages par création', 'Export d’images et partage manuel'],
  },
  Mini: {
    purpose: 'Composer des carrousels plus longs',
    features: ['Tout ce qui est inclus dans Free', 'Packs sectoriels Mini', 'Jusqu’à 20 pages avec export PDF et ZIP'],
  },
  Max: {
    purpose: 'Animer vos créations',
    features: ['Tout ce qui est inclus dans Mini', 'Collections de modèles Max', 'Export MP4 sur les appareils compatibles'],
  },
  Ultimate: {
    purpose: 'Programmer vos campagnes',
    features: ['Tout ce qui est inclus dans Max', 'Tous les packs sectoriels intégrés', 'Publication automatique sur les comptes connectés'],
  },
}
