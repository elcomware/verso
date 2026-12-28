import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { modules, release } from '../../frontend/src/app/release.ts'

import { compileAccess } from '../../frontend/src/features/plans/buildAccess.ts'

const tracked = new URL('../../features.json', import.meta.url)
const embedded = new URL('../../frontend/dist/features.json', import.meta.url)

// All decisions are explicit. Local trials may remove more modules but
// cannot bring back a module that was excluded from the checked-in release.
export function selection(config, trial = '') {
  if (!config || typeof config !== 'object' || Array.isArray(config) ||
      Object.keys(config).length !== modules.length || !modules.every(k => typeof config[k] === 'boolean'))
    throw Error('features.json must provide exactly one boolean for every Verso module')
  const off = new Set(release(trial).disabled)
  return release(modules.filter(k => !config[k] || off.has(k)).join(','))
}
export function planned(trial = '') {
  const raw=readFileSync(tracked,'utf8')
  const {planAccess,...config}=JSON.parse(raw)
  // JSON.parse alone accepts duplicate keys and silently takes the last value.
  // No free-form values are permitted here. Count each JSON member once.
  const names=Array.from(raw.matchAll(/("(?:[^"\\]|\\.)*")\s*:/g), match=>JSON.parse(match[1]))
  if(names.length!==modules.length+1+Object.keys(planAccess??{}).length)
    throw Error('Duplicate or missing feature switches')
  return {...selection(config, trial),planAccess:compileAccess(planAccess)}
}
export function tagsForBuild(required, stored) {
  if (!Array.isArray(stored?.disabled) || stored.disabled.length !== required.length ||
      required.some((key, i) => key !== stored.disabled[i]))
    throw Error('The Verso build selection is stale or invalid. Rebuild the frontend first.')
  return required.map(key => 'studio_no_' + key)
}
export function goTags() {
  const {disabled:required,planAccess} = planned()
  if (!existsSync(embedded)) return required.map(key => 'studio_no_' + key)
  const access = new URL('plan-access.json',embedded)
  if(!existsSync(access)||readFileSync(access,'utf8')!==JSON.stringify(planAccess))
    throw Error('The build plan access rules are stale. Rebuild the frontend first.')
  const stored = JSON.parse(readFileSync(embedded, 'utf8'))
  return tagsForBuild(required, stored)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(goTags().join(','))
