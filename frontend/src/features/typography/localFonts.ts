import { recentFonts } from './recentFonts.ts'
import { builtInFace, fontNames, validFace, type Custom, type Face } from './faces.ts'

// Keep the file and its user-facing name in this local workspace. Documents
// store only an opaque ID so a second installation can reattach the same file.
type Entry = { id: Custom; name: string; bytes: ArrayBuffer }
type Loaded = { id: Custom; name: string; face: FontFace }
const limit = 4 * 1024 * 1024
let workspace = ''
let current: Loaded[] = []
const listeners = new Set<() => void>()
export const localFaces = () => current
export function observeFonts(update: () => void) {
  listeners.add(update)
  return () => { listeners.delete(update) }
}
function publish(list: Loaded[]) {
  current = list
  listeners.forEach(fn => fn())
}
export function fontLabel(face: Face, fr = false) {
  if (builtInFace(face)) return fontNames[face]
  return current.find(f => f.id === face)?.name ??
    (fr ? 'Police manquante' : 'Missing font') + ' · ' + face.slice(-6)
}
export function fontAvailable(face: Face) {
  return builtInFace(face) || current.some(f => f.id === face)
}
// Resolve only at paint time. Never replace the original reference in a draft.
export function renderFace(face: Face): Face {
  return fontAvailable(face) ? face : 'Inter'
}
export function fontData(bytes: ArrayBuffer) {
  if (bytes.byteLength < 12 || bytes.byteLength > limit) return false
  const data = new DataView(bytes)
  const magic = data.getUint32(0)
  if (magic === 0x00010000 || magic === 0x4f54544f) return true // TrueType, OpenType
  if (magic !== 0x774f4646 && magic !== 0x774f4632) return false // WOFF, WOFF2
  return bytes.byteLength >= 44 && data.getUint32(8) === bytes.byteLength &&
    data.getUint32(16) <= 16 * 1024 * 1024
}
async function identify(bytes: ArrayBuffer): Promise<Custom> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return ('StudioFont_' + Array.from(new Uint8Array(digest, 0, 16), n =>
    n.toString(16).padStart(2, '0')).join('')) as Custom
}
function storage<T>(scope: string, write: boolean, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const request = indexedDB.open(scope + '.local-fonts', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('fonts', { keyPath: 'id' })
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(Error('blocked'))
    request.onsuccess = () => {
      const db = request.result
      try {
        const tx = db.transaction('fonts', write ? 'readwrite' : 'readonly')
        const op = run(tx.objectStore('fonts'))
        tx.oncomplete = () => resolve(op.result)
        tx.onabort = () => reject(tx.error)
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}
function decodeFace(id: Custom, bytes: ArrayBuffer) {
  const font = new FontFace(id, bytes)
  // The default descriptor is "normal" even for a variable font. Let the
  // browser use the supported weight range without inventing extra weights.
  try { font.weight = 'auto' } catch { /* old WebViews retain normal weight */ }
  return font.load()
}
export async function openLocalFonts(scope: string) {
  workspace = scope
  recentFonts.open(scope)
  current.forEach(f => document.fonts.delete(f.face))
  publish([])
  if (typeof indexedDB === 'undefined' || typeof FontFace === 'undefined') return
  // Opening a project must remain possible if storage is disabled or a
  // font fails the browser's own decoder. The inspector flags missing IDs.
  const entries: Entry[] = await storage(scope, false, store => store.getAll()).catch(() => [])
  const loaded: Loaded[] = []
  for (const entry of entries) {
    try {
      const { id, name, bytes } = entry
      if (!validFace(id) || builtInFace(id) || typeof name !== 'string' || name.length > 64 ||
        !fontData(bytes) || await identify(bytes) !== id) continue
      const face = await decodeFace(id, bytes)
      loaded.push({ id, name, face })
    } catch { /* independent files can still be restored */ }
  }
  if (workspace !== scope) return
  loaded.forEach(f => document.fonts.add(f.face))
  publish(loaded)
}
export async function importFont(file: File, fr: boolean, expected?: Face): Promise<Custom> {
  const scope = workspace
  const invalid = () => Error(fr
    ? 'Choisissez une police TTF, OTF, WOFF ou WOFF2 valide de 4 Mio maximum.'
    : 'Choose a valid TTF, OTF, WOFF or WOFF2 font up to 4 MiB.')
  if (!file.size || file.size > limit) throw invalid()
  const bytes = await file.arrayBuffer()
  if (!fontData(bytes)) throw invalid()
  if (!scope || !crypto.subtle || typeof FontFace === 'undefined') throw Error(fr
    ? 'L’importation nécessite un espace local sécurisé.'
    : 'Font import requires a secure local workspace.')
  const id = await identify(bytes)
  if (expected && id !== expected) throw Error(fr
    ? 'Ce fichier ne correspond pas à la police d’origine. Essayez un autre fichier.'
    : 'This file does not match the original font. Try a different file.')
  if (workspace !== scope) throw Error(fr ? 'Changement d’espace.' : 'Workspace changed.')
  if (current.some(f => f.id === id)) return id
  const name = file.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}\p{M} +()-]+/gu,' ')
    .trim().slice(0, 64) || (fr ? 'Police' : 'Font') + ' ' + id.slice(-6)
  const face = await decodeFace(id, bytes).catch(() => { throw invalid() })
  await storage(scope, true, store => store.put({ id, name, bytes } satisfies Entry))
    .catch(() => { throw Error(fr ? 'Stockage local indisponible ou plein.' : 'Local storage is unavailable or full.') })
  if (workspace !== scope) throw Error(fr ? 'Changement d’espace.' : 'Workspace changed.')
  document.fonts.add(face)
  publish([...current, { id, name, face }])
  return id
}
