import type { Project, Summary } from '../projects/model'
import { localNamespace, studioFetch } from '../../adapters/platform'
import { request } from '../projects/project'
import { accountMixState } from '../video/motionAudio'
import { clipKey, saveClip } from '../video/motion'
import {
  draftMime, driveDigest, packageMime, validEntry, type DriveEntry, type Listing,
} from './driveDraft'
import {
  compareVersions, history, parseVersion, syncFolder, versionName, type Checkpoint, type Version,
} from './driveVersions'

import { openSnapshot, snapshot, successor, type Incoming, type Snapshot } from './drivePackage'
import { collectParts, publishParts, type Progress } from './driveParts'
import { hasMedia, restoreMedia } from './driveMedia'

import { currentParent, sameFolder, syncScope } from './syncLocation'
import {automaticComparisonAllowed} from './driveComparisonPolicy'

export const syncChange = 'studio:drive-sync-change'
const key = () => {
  const location=syncScope()
  if(!location)throw Error()
  return location+'.drive-sync.v1'
}
const idPattern = /^[\w-]{1,64}$/
const hashPattern = /^[a-f0-9]{64}$/
type Link = Checkpoint & { id: string; syncedAt?:number; direction?:'sent'|'received' }
type Index = { folder?: DriveEntry; versions: Version[] }
type Local = Snapshot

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
function remember(id: string, remote: string, local: string, direction?:Link['direction']) {
  const previous = links()
  const prior = previous.find(item=>item.id===id)
  store([...previous.filter((item) => item.id !== id), {
    id, remote, local, auto: !!prior?.auto,
    syncedAt:direction?Date.now():prior?.syncedAt, direction:direction??prior?.direction,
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
  if (!scope || scope !== syncScope() || !navigator.onLine || (id && !available(id))) throw Error()
}
async function api(scope: string, url: string, options?: RequestInit) {
  check(scope)
  const response = await studioFetch(url, { cache: 'no-store', ...options })
  check(scope)
  if (!response.ok) throw Error()
  return response
}
async function index(scope: string, create = false, guard:()=>void=()=>{}): Promise<Index> {
  const read=async(url:string)=>{guard();const result=await api(scope,url);guard();return result}
  const status = await (await read('/api/account/google/status')).json()
  if (!status.enabled || !status.linked || !status.drive) throw Error()
  const list = async (parent?: DriveEntry) => {
    const path = '/api/drive' + (parent ? '?parent=' + parent.id : '')
    const { folder, entries }: Listing = await (await read(path)).json()
    if (!validEntry(folder) || !folder.folder ||
      (parent && !sameFolder(folder,parent)) ||
      !Array.isArray(entries) || entries.some((e) => !validEntry(e) || e.parentId !== folder.id) ||
      new Set(entries.map((e) => e.id)).size !== entries.length) throw Error()
    return { folder, entries }
  }
  const top = await list()
  check(scope)
  const chosen = currentParent()
  if (chosen && !top.entries.some(row=>sameFolder(row,chosen))) throw Error()
  const root = chosen ? await list(chosen) : top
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
  const scope = syncScope()
  const watched = links().filter((v) => v.auto && available(v.id))
  if (checking || !automaticComparisonAllowed() || !watched.length) return
  checking = true
  try {
    const guard=()=>{check(scope);if(!automaticComparisonAllowed()||
      !links().some(row=>row.auto&&available(row.id)&&watched.some(v=>v.id===row.id&&v.remote===row.remote)))throw Error('Comparison paused')}
    const { versions } = await index(scope,false,guard)
    guard()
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
async function savedProject(scope: string, id: string) {
  check(scope, id)
  const project = await request<Project>('/' + id + '?purpose=drive-copy')
  if (project.id !== id) throw Error()
  check(scope, id)
  return project
}
async function localDraft(scope: string, id: string): Promise<Local> {
  return snapshot(await savedProject(scope, id))
}

// Two browsers may see the same server document while recordings and video
// are private to each browser. Only offer to fill a pristine media store.
// A previously edited or deliberately cleared mix must never count as empty.
async function emptyDevice(scope: string, id: string) {
  const project = await savedProject(scope, id)
  const mix = await accountMixState(id)
  if (mix.generation || mix.dirty || mix.version) return
  const assets = new Set(project.pages.flatMap(p => p.timing?.source ? [p.timing.source.asset] : []))
  for(const p of project.pages)if(p.timing?.model)assets.add(p.timing.model.asset)
  for (const asset of assets) {
    check(scope, id)
    if (await saveClip(clipKey(id, asset))) return
  }
  check(scope, id)
  return project
}
function versionSet(rows: Version[]) {
  return rows.map((v) => v.file.id + ':' + v.file.digest + ':' + v.parent).sort().join(',')
}
export async function compare(scope: string, choice: Choice, selected?: string) {
  const { versions } = await index(scope)
  const matches = versions.filter((v) => v.id === choice.id)
  const { heads, intact } = history(matches)
  const base = links().find((v) => v.id === choice.id)
  const head = heads.find((v) => v.file.id === selected) ?? heads[0]
  const empty = choice.local && !base && head?.file.mime === packageMime
    ? await emptyDevice(scope, choice.id) : undefined
  const local = choice.local && !empty ? await localDraft(scope, choice.id) : undefined
  check(scope, choice.id)
  const state = compareVersions(matches, empty ? 'unlinked' : local?.digest || '', base)
  let incoming: Incoming | undefined
  let remote: Project | undefined
  let copy: Project | undefined
  if (head && state !== 'send' && state !== 'same') {
    const file = head.file
    const blob = await (await api(scope, '/api/drive/download?id=' + file.id)).blob()
    if (blob.size !== file.size || await driveDigest(blob) !== file.digest) throw Error()
    incoming = await openSnapshot(blob.slice(0, blob.size, file.mime))
    if (incoming.packed && (incoming.previous ?? '') !== head.parent) throw Error()
    copy = incoming.copy
    const raw = incoming.project
    if (raw.id !== choice.id || !Number.isSafeInteger(raw.revision) || raw.revision < 1 ||
      !Number.isFinite(Date.parse(raw.updated)) || !raw.name.trim() ||
      versionName(raw, file.digest, head.parent) !== file.name) throw Error()
    remote = raw
  }
  check(scope, choice.id)
  if (state === 'same' && local && head) remember(choice.id, head.file.digest, local.digest)
  const fill = !!(empty && remote && intact && JSON.stringify(empty) === JSON.stringify(remote))
  return { choice, state, local, heads, head, intact, copy, remote, incoming, empty, fill, versions: versionSet(matches) }
}

export type Review = Awaited<ReturnType<typeof compare>>
export type Operation = 'send' | 'receive' | 'both'
export async function applyVersion(scope: string, review: Review, operation: Operation, progress?: Progress) {
  const { local, remote, head, state, choice, copy, incoming, empty, fill } = review
  const { id } = choice
  check(scope, id)
  const { folder, versions } = await index(scope, operation === 'send')
  const matches = versions.filter((v) => v.id === id)
  if (!folder || versionSet(matches) !== review.versions) throw Error()
  if (local && (await localDraft(scope, id)).digest !== local.digest) throw Error()
  check(scope, id)
  const base = links().find((v) => v.id === id)
  if (state !== compareVersions(matches, empty ? 'unlinked' : local?.digest || '', base) ||
    (empty && (base || JSON.stringify(await emptyDevice(scope, id)) !== JSON.stringify(empty)))) throw Error()
  const transfer = async (path: string, init?: RequestInit) => {
    check(scope, id)
    return api(scope, path, init)
  }
  // Originals can take minutes. Re-check both devices before publishing a
  // version or modifying any existing local media.
  async function recheck() {
    const fresh = await index(scope)
    if (fresh.folder?.id !== folder?.id ||
      versionSet(fresh.versions.filter(v => v.id === id)) !== review.versions ||
      (empty && JSON.stringify(await emptyDevice(scope, id)) !== JSON.stringify(empty)) ||
      (local && (await localDraft(scope, id)).digest !== local.digest)) throw Error()
    check(scope, id)
  }
  if (operation === 'send') {
    if (!local || state !== 'send') throw Error()
    const { blob, digest } = await successor(local, head?.file.digest, head?.file.mime === packageMime)
    const name = versionName(local.project, digest, head?.file.digest)
    await publishParts(transfer, local.frames, progress)
    if (local.frames.size) await recheck()
    const entry: DriveEntry = await (await transfer('/api/drive/upload?' + new URLSearchParams({ parent: folder.id, name }), {
      method: 'POST', headers: { 'Content-Type': blob.type }, body: blob,
    })).json()
    if (!parseVersion(entry) || entry.mime !== blob.type || entry.digest !== digest || entry.parentId !== folder.id ||
      entry.size !== blob.size || entry.name !== name) throw Error()
    check(scope, id)
    remember(id, digest, local.digest,'sent')
    return
  }
  if (!head || !remote || !copy || !incoming ||
    (operation !== 'both' && !fill && state !== 'update' && state !== 'receive')) throw Error()
  const fillOnly = fill && operation === 'receive'
  const next = operation === 'both' ? copy : fillOnly ? remote : { ...remote, revision: local?.project.revision ?? 0 }
  const files = await collectParts(transfer, incoming.parts, incoming.inventory, progress)
  if (files.size) await recheck()
  // A legacy draft has no audio inventory. It cannot authorise removing
  // existing tracks. A complete empty inventory means deliberate removal.
  const save = async () => {
    check(scope, next.id)
    if (fillOnly) {
      const current = await savedProject(scope, id)
      if (JSON.stringify(current) !== JSON.stringify(empty)) throw Error()
      return current
    }
    const result = await request<Summary>('/' + next.id, {
      method: 'PUT', headers: { 'Content-Type': draftMime }, body: JSON.stringify(next),
    })
    if (result.id !== next.id || result.revision !== next.revision + 1) throw Error()
    return result
  }
  const saved = incoming.packed && (hasMedia(incoming.media) || (local && hasMedia(local.media)))
    ? await restoreMedia(next, incoming.media, files, save)
    : await save()
  const verified = await localDraft(scope, next.id)
  check(scope, next.id)
  if (verified.project.revision !== saved.revision) throw Error()
  window.dispatchEvent(new Event('studio:projectschange'))
  if (operation !== 'both') {
    window.dispatchEvent(new CustomEvent('studio:drive-replaced', { detail: verified.project }))
    remember(id, head.file.digest, verified.digest,'received')
  }
}
