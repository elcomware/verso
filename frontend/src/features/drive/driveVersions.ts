// Verso writes immutable project versions into its own Drive folder.
// The previous file digest records ancestry. Device clocks and local revision
// numbers are display metadata, never an instruction to replace a draft.
import type { Summary } from '../projects/model.ts'
import { projectLimit, projectMime, validEntry, type DriveEntry } from './driveDraft.ts'

export const syncFolder = 'Synced drafts'
export type Version = {
  id: string
  name: string
  parent: string
  file: DriveEntry
}
export type Checkpoint = { remote: string; local: string; auto?: boolean; changed?: boolean }
export type Comparison = 'send' | 'receive' | 'update' | 'same' | 'conflict' | 'missing'

export function versionName(project: Summary, digest: string, parent = '') {
  const label = Array.from(project.name.replace(/[\\/\p{Cc}\p{Cf}]/gu, ' ').trim()).slice(0, 44).join('') || 'Verso'
  return label + ' · ss1.' + project.id + '.' + (parent || 'new') + '.' + digest.slice(0, 16) + '.json'
}

export function parseVersion(file: DriveEntry): Version | undefined {
  if (!validEntry(file) || file.folder || !projectMime(file.mime) || file.size > projectLimit(file.mime)) return
  const parts = /^(.+) · ss1\.([\w-]{1,64})\.(new|[a-f0-9]{64})\.([a-f0-9]{16})\.json$/.exec(file.name)
  if (!parts || !file.digest.startsWith(parts[4])) return
  return { id: parts[2], name: parts[1], parent: parts[3] === 'new' ? '' : parts[3], file }
}

// Missing parents, forks, cycles and duplicate metadata must not select a
// winner. Recovery remains possible through Restore in Drive files.
export function history(versions: Version[]) {
  const byDigest = new Map(versions.map((v) => [v.file.digest, v]))
  const parents = new Set(versions.map((v) => v.parent))
  const heads = versions.filter((v) => !parents.has(v.file.digest))
  const seen = new Set<string>()
  let current: Version | undefined = heads.length === 1 ? heads[0] : undefined
  while (current && !seen.has(current.file.digest)) {
    seen.add(current.file.digest)
    if (!current.parent) break
    current = byDigest.get(current.parent)
  }
  const intact = !versions.length || (!!current && !current.parent && seen.size === versions.length)
  return { heads, intact }
}

export function compareVersions(versions: Version[], local: string, base?: Checkpoint): Comparison {
  const { heads, intact } = history(versions)
  if (!intact) return 'conflict'
  if (!heads.length) return base ? 'missing' : 'send'
  const remote = heads[0].file.digest
  if (!local) return 'receive'
  if (local === remote) return 'same'
  if (!base || !versions.some((v) => v.file.digest === base.remote)) return 'conflict'
  if (base.remote === remote) return base.local === local ? 'same' : 'send'
  return base.local === local ? 'update' : 'conflict'
}
