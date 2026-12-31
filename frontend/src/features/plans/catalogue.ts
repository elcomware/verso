import entries from '../../../../internal/domain/plans/catalogue.json' with {type:'json'}
import { inBuild, permitted, type BuildAccess } from './buildAccess.ts'
import { includesPlan, type Matrix, type Plan } from './plans.ts'

export type AccessItem={key:string; en:string; fr:string; minimum:Plan; parent?:string}
export const catalogue=new Map<string,AccessItem>((entries as AccessItem[]).map(row=>[row.key,row]))
export function pathTo(key:string) {
  const path:string[]=[]
  for(let k:string|undefined=key;k;k=catalogue.get(k)?.parent){
    if(path.includes(k))throw Error('Loop in plan catalogue at '+k)
    path.push(k)
  }
  return path
}

// Old hosts may lack a recently introduced permission. Never fill in a missing
// plan, overwrite a published zero or turn a missing purchase into an entitlement.
export function allows(plan:Plan,key:string,base?:Matrix,licences?:Record<string,string>,
  fallback:Plan='Free',available:(id:string)=>boolean=()=>true,build?:BuildAccess) {
  // The plain solid canvas is always available, including in older projects.
  if(key==='background.12')return true
  if(!catalogue.has(key))return false
  const row=base?.[plan.toLowerCase()]
  if(base&&!row)return false
  for(const k of pathTo(key)){
    if(!available(k)||!inBuild(plan,k,build))return false
    if(k.startsWith('pack.')&&licences&&Date.parse(licences[k])>Date.now())continue
    const rule=catalogue.get(k)
    const initial=includesPlan(plan,rule?.minimum??fallback)
    if(base && row?.[k]===undefined) {
      if(!rule||!initial||k.startsWith('pack.'))return false
    } else if(!permitted(plan,k,initial,base,build))return false
  }
  return true
}

const routes:Record<string,string>={
  // Pack browsing is public within the workspace. Only using a pack requires access.
  articles:'articles',books:'books',videos:'video',motion:'video',
  mockup:'create.mockup',posters:'create.poster',quick:'create.carousel',diagrams:'create.diagram',info:'create.infographic',
  write:'stage.write',publish:'stage.publish',brand:'menu.brand',media:'menu.media',planner:'menu.planner',
}
export const routeKey=(target:string)=>routes[target]
