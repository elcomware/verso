import entries from '../../../../internal/domain/plans/catalogue.json' with {type:'json'}
import type { Matrix, Plan } from './plans.ts'

export const scoped = ['agent','video','articles','books','ai','packs'] as const
export function packMinimum(name:string):Plan {
  const row=entries.find(item=>item.key==='pack.'+name)
  if(!row)throw Error('Unregistered pack: '+name)
  return row.minimum as Plan
}
// Component packs use the same policy and annual licences as industry packs.
// They supply reusable parts, so they do not require industry campaigns.
export const componentPacks = {
  'Violet Grid': packMinimum('Violet Grid'),
  'Coral Noir': packMinimum('Coral Noir'),
  'Process Studio': packMinimum('Process Studio'),
} as const satisfies Record<string, Plan>

export const packNames = [
  'Hotel essentials','Studio collection','Campus life','Field to table','The ritual',
  'Inside the studio','Field report','Learning together','Open house','Summit series',
  'Trail journal','Design practice','Product pulse','Sunday fellowship','Business briefing',
] as const
const keys = [
  ...scoped, 'tool.graphics','tool.templates','assets.online','collection.editorial',
  'control.background','control.size','video.captions','video.audio',
  'export.jpg','export.webp','export.zip','export.pdf','export.mp4',
  ...[...packNames,...Object.keys(componentPacks)].map(name=>'pack.'+name),
]
const tiers = ['free','mini','max','ultimate']
export type BuildAccess = Readonly<Record<string, readonly string[]>>

// Compile to canonical allow lists. A missing entry in the compiled version
// delegates to the active owner policy or the default standalone rules.
export function compileAccess(value: unknown): BuildAccess {
  if (!value || typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length)
    throw Error('features.json planAccess must list every supported feature, tool and pack once')
  const rules:Record<string, string[]>={}
  for (const key of keys) {
    const names=(value as Record<string,unknown>)[key]
    if (names==='policy') continue
    if (!Array.isArray(names)||new Set(names).size!==names.length||names.some(t=>!tiers.includes(t)))
      throw Error('Invalid or missing planAccess entry for '+key)
    if(key==='pack.Studio collection'&&!names.includes('free'))
      throw Error('Keep the Free Studio collection sample')
    rules[key]=tiers.filter(t=>names.includes(t))
  }
  return rules
}
declare const __VERSO_PLAN_ACCESS__: BuildAccess
export const buildAccess:BuildAccess=typeof __VERSO_PLAN_ACCESS__==='undefined'?{}:__VERSO_PLAN_ACCESS__

export function inBuild(plan:Plan,key:string,access=buildAccess) {
  return !Object.hasOwn(access,key)||access[key].includes(plan.toLowerCase())
}

const parents:Record<string,string>={
  'pack.Sunday fellowship':'pack.Summit series',
  'pack.Business briefing':'pack.Product pulse',
}

// Older accounts sold two editions together. Preserve that display and
// access only while the host still returns the original, unsplit matrix.
export function packLicences(plan: Plan, matrix: Matrix | undefined, grants: Record<string,string>, access=buildAccess) {
  const licences = { ...grants }
  if (matrix?.free) {
    for (const [key,parent] of Object.entries(parents)) {
      if (matrix.free[key] === undefined && grants[parent] && inBuild(plan,key,access))
        licences[key] = grants[parent]
    }
  }
  return licences
}

// Account status replaces its matrix on refresh. Avoid copying four policy
// rows on every keystroke. Time-sensitive purchases are overlaid separately.
const cached = new WeakMap<Matrix,Matrix>()

// Never mutate the matrix shared by accounts and the editor's preview. Apply
// remote restrictions first, then build restrictions and device capabilities.
export function editorMatrix(matrix:Matrix|undefined,access=buildAccess) {
  if(!matrix)return undefined
  const previous = access === buildAccess && cached.get(matrix)
  if (previous) return previous
  const result:Matrix={}
  for(const [tier,row] of Object.entries(matrix)){
    const effective={...row}
    for(const [key,parent] of Object.entries(parents))effective[key]??=row[parent]??0
    for(const key of scoped)if(key!=='articles')effective[key]??=1
    for(const [key,allowed] of Object.entries(access))if(!allowed.includes(tier))effective[key]=0
    result[tier]=effective
  }
  if (access === buildAccess) cached.set(matrix,result)
  return result
}

export function permitted(plan:Plan,key:string,defaultAllowed:boolean,matrix?:Matrix,access=buildAccess) {
  if(!inBuild(plan,key,access))return false
  if(matrix)return matrix[plan.toLowerCase()]?.[key]===1
  return Object.hasOwn(access,key)||defaultAllowed
}
