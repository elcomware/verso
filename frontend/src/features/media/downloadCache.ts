import { profileKeys } from '../../adapters/profileKeys.ts'
import { localNamespace } from '../../adapters/platform'

// One partial original per signed-in workspace. This store is only a cache.
// A concurrent restore may evict it but can never substitute another file.
export async function downloadCache(key: string) {
  const scope = localNamespace()
  if (!scope.startsWith(profileKeys.accountPrefix)) return
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(scope + ':partial-source', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('parts')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => resolve(open.result)
  }).catch(() => undefined)
  if (!db) return
  db.onversionchange = () => db.close()
  function access(index: number, data?: Blob, clear = false) {
    return new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db!.transaction('parts', data || clear ? 'readwrite' : 'readonly')
      const store = tx.objectStore('parts')
      let part: Blob | undefined
      const current = store.get('source')
      current.onsuccess = () => {
        if (clear) {
          if (current.result === key) store.clear()
        } else if (data) {
          if (current.result !== key) {
            store.clear()
            store.put(key, 'source')
          }
          store.put(data, index)
        } else if (current.result === key) {
          const get = store.get(index)
          get.onsuccess = () => {
            if (get.result instanceof Blob) part = get.result
          }
        }
      }
      tx.oncomplete = () => resolve(part)
      tx.onabort = () => reject(tx.error)
    }).catch(() => undefined)
  }
  return {
    read: (index: number) => access(index),
    write: (index: number, part: Blob) => access(index, part),
    clear: () => access(-1, undefined, true),
    close: () => db.close(),
  }
}
