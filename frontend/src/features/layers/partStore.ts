import { localNamespace } from '../../adapters/platform.ts'
import { id } from '../projects/model.ts'
import { validPart, type PersonalPart } from './personalParts.ts'

// Browsing and searching read only these keys. Photo data is fetched on demand
// for the visible grid, never for the entire workspace.
export type PartKey = [created: number, id: string, name: string]
const keyOK = (k: IDBValidKey): k is PartKey => Array.isArray(k) && k.length === 3 &&
  Number.isSafeInteger(k[0]) && typeof k[1] === 'string' && /^[a-f0-9]{32}$/.test(k[1]) &&
  typeof k[2] === 'string' && !!k[2].trim() && k[2].length <= 60

function request<T>(scope: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const active = () => !!scope && !scope.includes('.pending.') && scope === localNamespace()
  return new Promise<T>((resolve, reject) => {
    if (!active()) return reject(Error('Workspace unavailable'))
    const open = indexedDB.open(scope + '.personal-parts', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('parts')
    open.onerror = open.onblocked = () => reject(Error('Storage unavailable'))
    open.onsuccess = () => {
      const db = open.result
      try {
        if (!active()) throw Error('Workspace changed')
        const tx = db.transaction('parts', mode)
        const op = run(tx.objectStore('parts'))
        tx.oncomplete = () => active() ? resolve(op.result) : reject(Error('Workspace changed'))
        tx.onabort = () => reject(tx.error)
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}

export async function listParts(scope: string) {
  const keys = await request(scope, 'readonly', store => store.getAllKeys())
  return keys.filter(keyOK).reverse()
}

export function loadPart(scope: string, key: PartKey) {
  return request<PersonalPart>(scope, 'readonly', store => store.get(key))
}

export async function savePart(scope: string, name: string, part: PersonalPart) {
  const key: PartKey = [Date.now(), id(), name.trim()]
  if (!keyOK(key) || !validPart(part)) throw Error('Invalid element')
  await request(scope, 'readwrite', store => store.add(part, key))
}

export function deletePart(scope: string, key: PartKey) {
  return request(scope, 'readwrite', store => store.delete(key))
}
