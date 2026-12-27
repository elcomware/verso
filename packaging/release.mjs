import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { modules, release } from '../frontend/src/features/release.ts'

const tracked = new URL('../features.json', import.meta.url)
const embedded = new URL('../frontend/dist/features.json', import.meta.url)

// All decisions are explicit. Local trials may remove more modules but
// cannot bring back a module that was excluded from the checked-in release.
export function selection(config, trial = '') {
  if (!config || typeof config !== 'object' || Array.isArray(config) ||
      Object.keys(config).length !== modules.length || !modules.every(k => typeof config[k] === 'boolean'))
    throw Error('features.json must provide exactly one boolean for every Studio module')
  const off = new Set(release(trial).disabled)
  return release(modules.filter(k => !config[k] || off.has(k)).join(','))
}
export function planned(trial = '') {
  return selection(JSON.parse(readFileSync(tracked, 'utf8')), trial)
}
export function goTags() {
  const required = planned().disabled
  if (!existsSync(embedded)) return required.map(key => 'studio_no_' + key)
  const stored = JSON.parse(readFileSync(embedded, 'utf8'))
  if (!Array.isArray(stored?.disabled) || !stored.disabled.every(k=>modules.includes(k)) ||
      JSON.stringify(release(stored.disabled.join(',')).disabled) !== JSON.stringify(stored.disabled) ||
      required.some(k=>!stored.disabled.includes(k)))
    throw Error('The Studio build selection is stale or invalid. Rebuild the frontend first.')
  return stored.disabled.map(key => 'studio_no_' + key)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(goTags().join(','))
