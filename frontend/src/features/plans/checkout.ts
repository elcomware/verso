import { isTier, planName, plans, type Plan, type Tier } from './plans.ts'
export type Checkouts=Partial<Record<'mini'|'max'|'ultimate',string>>
type PaymentStatus={
  checkouts?:Checkouts; checkout?:string; checkoutTier?:Tier; configured:boolean
  sandbox?:boolean; preview?:boolean; device?:string; activated?:boolean
  accountEnabled?:boolean; signedIn?:boolean; googleOnly?:boolean
}

// Checkout is never an entitlement. Only the operator's exact tier may be
// offered, and only on a direct sales channel with a verified configuration.
export function priceLink(s:PaymentStatus,current:Plan,target:Plan,direct:boolean,legacy=false){
  if(!direct||s.preview||s.googleOnly||!s.configured||s.sandbox||s.activated||
    s.accountEnabled&&!s.signedIn||/^(android|ios)$/i.test(s.device??'')||
    plans.indexOf(target)<=plans.indexOf(current)||target==='Free')return
  const tier=target.toLowerCase() as keyof Checkouts
  const url=s.checkouts?.[tier]??(legacy&&isTier(s.checkoutTier)&&planName(s.checkoutTier)===target?s.checkout:undefined)
  if(typeof url!=='string'||!/^https:\/\/checkout\.freemius\.com\/product\/[1-9]\d*\/plan\/[1-9]\d*\/$/.test(url))return
  if(Object.entries(s.checkouts??{}).some(([k,v])=>v===url&&k!==tier))return
  return url
}
