import type { Project, Summary } from '../projects/model'
import { localNamespace, studioFetch } from '../../adapters/platform'
import { request } from '../projects/project'
import {
  draftMime, driveDigest, driveDraftCopy, driveProjectBlob, validEntry, type DriveEntry, type Listing,
} from './driveDraft'
import {
  compareVersions, history, parseVersion, syncFolder, versionName, type Checkpoint, type Version,
} from './driveVersions'

export const syncChange = 'studio:drive-sync-change'
const key = () => localNamespace() + '.drive-sync.v1'
const idPattern = /^[\w-]{1,64}$/
const hashPattern = /^[a-f0-9]{64}$/
type Link = Checkpoint & { id: string }
type Index = { folder?: DriveEntry; versions: Version[] }
type Local = { project: Project; digest: string; blob: Blob }

export function links(): Link[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key()) || '[]')
    if (Array.isArray(rows)) return rows.filter((r) => r && idPattern.test(r.id) &&
      hashPattern.test(r.remote) && hashPattern.test(r.local))
  } catch { /* Missing local history can never authorise a replacement. */ }
  return []
}
function store(rows: Link[]) {
  localStorage.setItem(key(), JSON.stringify(rows))
  window.dispatchEvent(new Event(syncChange))
}
export function watch(id: string, enabled: boolean) {
  store(links().map((v) => v.id === id ? { ...v, auto: enabled, changed: false } : v))
}
function remember(id: string, remote: string, local: string) {
  const previous = links()
  store([...previous.filter((item) => item.id !== id), {
    id, remote, local, auto: previous.some((item) => item.id === id && item.auto),
  }])
}
export function available(id: string) {
  try {
    const removed = JSON.parse(localStorage.getItem(localNamespace() + '.trash') || '[]')
    return idPattern.test(id) && Array.isArray(removed) && !removed.includes(id)
  } catch {
    return false
  }
}

function check(scope: string, id?: string) {
  if (scope !== localNamespace() || !navigator.onLine || (id && !available(id))) throw Error()
}
async function api(scope: string, url: string, options?: RequestInit) {
  check(scope)
  const response = await studioFetch(url, { cache: 'no-store', ...options })
  check(scope)
  if (!response.ok) throw Error()
  return response
}
async function index(scope: string, create = false): Promise<Index> {
  const status = await (await api(scope, '/api/account/google/status')).json()
  if (!status.enabled || !status.linked || !status.drive) throw Error()
  const list = async (parent?: DriveEntry) => {
    const path = '/api/drive' + (parent ? '?parent=' + parent.id : '')
    const { folder, entries }: Listing = await (await api(scope, path)).json()
    if (!validEntry(folder) || !folder.folder ||
      (parent && (folder.id !== parent.id || folder.name !== syncFolder || folder.parentId !== parent.parentId)) ||
      !Array.isArray(entries) || entries.some((e) => !validEntry(e) || e.parentId !== folder.id) ||
      new Set(entries.map((e) => e.id)).size !== entries.length) throw Error()
    return { folder, entries }
  }
  const root = await list()
  const matches = root.entries.filter((e) => e.name === syncFolder)
  if (matches.length > 1) throw Error()
  let folder = matches[0]
  if (!folder && create) {
    folder = await (await api(scope, '/api/drive/folder', {
      method: 'POST', headers: { 'Content-Type': draftMime },
      body: JSON.stringify({ parent: root.folder.id, name: syncFolder }),
    })).json()
  }
  if (!folder) return { versions: [] }
  if (!validEntry(folder) || !folder.folder || folder.parentId !== root.folder.id || folder.name !== syncFolder)
    throw Error()
  const files = await list(folder)
  const versions = files.entries.map(parseVersion).filter((v): v is Version => !!v)
  return { folder, versions }
}

// This check is opt-in and reads folder metadata only. Do not wake Drive
// for empty selections, guests, disconnected accounts or trashed drafts.
let checking = false
export async function checkDriveChanges() {
  const scope = localNamespace()
  const watched = links().filter((v) => v.auto && available(v.id))
  if (checking || document.hidden || !navigator.onLine || !watched.length) return
  checking = true
  try {
    const { versions } = await index(scope)
    check(scope)
    const rows = links()
    let update = false
    for (const row of rows) {
      if (!row.auto || !watched.some((v) => v.id === row.id && v.remote === row.remote)) continue
      const { heads, intact } = history(versions.filter((v) => v.id === row.id))
      const changed = !intact || heads[0]?.file.digest !== row.remote
      if (changed !== !!row.changed) {
        row.changed = changed
        update = true
      }
    }
    if (update) store(rows)
  } finally { checking = false }
}

export type Choice = { id: string; name: string; local?: Summary; remote: boolean }
export async function choices(scope: string) {
  const { versions } = await index(scope)
  check(scope)
  const rows = (await request<Summary[]>('')) || []
  const items = new Map<string, Choice>()
  for (const local of rows)
    if (available(local.id)) items.set(local.id, { id: local.id, name: local.name, local, remote: false })
  for (const version of versions) {
    if (!available(version.id)) continue
    const item = items.get(version.id)
    if (item) item.remote = true
    else items.set(version.id, { id: version.id, name: version.name, remote: true })
  }
  check(scope)
  return [...items.values()]
}
async function localDraft(scope: string, id: string): Promise<Local> {
  check(scope, id)
  const project = await request<Project>('/' + id + '?purpose=drive-copy')
  if (project.id !== id) throw Error()
  const blob = driveProjectBlob(project)
  return { project, blob, digest: await driveDigest(blob) }
}
function versionSet(rows: Version[]) {
  return rows.map((v) => v.file.id + ':' + v.file.digest + ':' + v.parent).sort().join(',')
}
export async function compare(scope: string, choice: Choice, selected?: string) {
  const { versions } = await index(scope)
  const matches = versions.filter((v) => v.id === choice.id)
  const { heads, intact } = history(matches)
  const local = choice.local ? await localDraft(scope, choice.id) : undefined
  check(scope, choice.id)
  const base = links().find((v) => v.id === choice.id)
  const state = compareVersions(matches, local?.digest || '', base)
  const head = heads.find((v) => v.file.id === selected) ?? heads[0]
  let remote: Project | undefined
  let copy: Project | undefined
  if (head && state !== 'send' && state !== 'same') {
    const file = head.file
    const blob = await (await api(scope, '/api/drive/download?id=' + file.id)).blob()
    if (blob.size !== file.size || await driveDigest(blob) !== file.digest) throw Error()
    copy = await driveDraftCopy(blob)
    const raw: Project = JSON.parse(await blob.text())
    if (raw.id !== choice.id || !Number.isSafeInteger(raw.revision) || raw.revision < 1 ||
      !Number.isFinite(Date.parse(raw.updated)) || !raw.name.trim() ||
      versionName(raw, file.digest, head.parent) !== file.name) throw Error()
    remote = raw
  }
  check(scope, choice.id)
  if (state === 'same' && local && head) remember(choice.id, head.file.digest, local.digest)
  return { choice, state, local, heads, head, intact, copy, remote, versions: versionSet(matches) }
}

export type Review = Awaited<ReturnType<typeof compare>>
export type Operation = 'send' | 'receive' | 'both'
export async function applyVersion(scope: string, review: Review, operation: Operation) {
  const { local, remote, head, state, choice, copy } = review
  const { id } = choice
  check(scope, id)
  const { folder, versions } = await index(scope, operation === 'send')
  const matches = versions.filter((v) => v.id === id)
  if (!folder || versionSet(matches) !== review.versions) throw Error()
  if (local && (await localDraft(scope, id)).digest !== local.digest) throw Error()
  check(scope, id)
  const base = links().find((v) => v.id === id)
  if (state !== compareVersions(matches, local?.digest || '', base)) throw Error()
  if (operation === 'send') {
    if (!local || state !== 'send') throw Error()
    const name = versionName(local.project, local.digest, head?.file.digest)
    const entry: DriveEntry = await (await api(scope, '/api/drive/upload?' + new URLSearchParams({ parent: folder.id, name }), {
      method: 'POST', headers: { 'Content-Type': draftMime }, body: local.blob,
    })).json()
    if (!parseVersion(entry) || entry.digest !== local.digest || entry.parentId !== folder.id ||
      entry.size !== local.blob.size || entry.name !== name) throw Error()
    check(scope, id)
    remember(id, local.digest, local.digest)
    return
  }
  if (!head || !remote || !copy || (operation !== 'both' && state !== 'update' && state !== 'receive')) throw Error()
  // Preserve the recipient's local optimistic concurrency token. Revision
  // zero is insert-only and cannot replace another window's newly saved work.
  const next = operation === 'both' ? copy : { ...remote, revision: local?.project.revision ?? 0 }
  const saved = await request<Summary>('/' + next.id, {
    method: 'PUT', headers: { 'Content-Type': draftMime }, body: JSON.stringify(next),
  })
  if (saved.id !== next.id || saved.revision !== next.revision + 1) throw Error()
  const verified = await localDraft(scope, next.id)
  check(scope, next.id)
  if (verified.project.revision !== saved.revision) throw Error()
  window.dispatchEvent(new Event('studio:projectschange'))
  if (operation !== 'both') {
    window.dispatchEvent(new CustomEvent('studio:drive-replaced', { detail: verified.project }))
    remember(id, head.file.digest, verified.digest)
  }
}
