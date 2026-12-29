/** Build input only. Entitlements and account permissions remain independent. */
export const modules = ['video','articles','ai','packs','plans','google','drive','planner','teams','agent'] as const
type Module = typeof modules[number]
export function release(csv = '') {
  const disabled: Module[] = []
  for (const value of csv.trim() ? csv.split(',') : []) {
    const key = value.trim() as Module
    if (!modules.includes(key) || disabled.includes(key)) throw Error('Invalid or repeated Verso feature "' + key + '"')
    disabled.push(key)
  }
  if (disabled.includes('google') && !disabled.includes('drive')) disabled.push('drive')
  const flags = Object.fromEntries(modules.map(key => [key, !disabled.includes(key)])) as Record<Module, boolean>
  return { disabled: disabled.sort(), features: Object.freeze(flags) }
}
declare const __STUDIO_RELEASE__: string
export const { features } = release(typeof __STUDIO_RELEASE__ === 'undefined' ? '' : __STUDIO_RELEASE__)
