import { plans, type Plan } from './plans.ts'

// Administrators may turn individual plans on and off. A "From" label is
// accurate only if every plan above the first eligible one is also eligible.
export function availabilityLabel(eligible: readonly Plan[],fr:boolean) {
  const tiers=plans.filter(plan=>eligible.includes(plan))
  if(!tiers.length)return fr?'Indisponible':'Unavailable'
  const name=(plan:Plan)=>fr&&plan==='Free'?'Gratuit':plan
  if(tiers.length===plans.length||tiers.length===1)return name(tiers[0])
  if(tiers.length+plans.indexOf(tiers[0])===plans.length)return (fr?'Dès ':'From ')+name(tiers[0])
  return tiers.map(name).join(', ')
}
