import { localNamespace } from '../../adapters/platform'
import { id } from '../projects/model'
import type { Kit } from './kitProfile'

export type KitEntry = { id: string; revision: number; kit: Kit }
// Extended profiles live on this device. The default kit remains in the
// established shared library and is never replaced by selection or creation.
export function kitShelf(
  scope: string,
  valid: (kit: Kit) => boolean,
  change?: { kit: Kit; previous?: KitEntry; guard: () => void },
) {
  const active = () => !!scope && !scope.includes('.pending.') && scope === localNamespace()
  return new Promise<KitEntry[]>((resolve, reject) => {
    if (!active()) return reject(Error('Workspace unavailable'))
    const open = indexedDB.open(scope + '.brand-kits', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('profiles', { keyPath: 'id' })
    open.onerror = open.onblocked = () => reject(Error('Storage unavailable'))
    open.onsuccess = () => {
      const db = open.result
      try {
        if (!active()) throw Error()
        const tx = db.transaction('profiles', change ? 'readwrite' : 'readonly')
        const store = tx.objectStore('profiles')
        const read = store.getAll()
        let rows: KitEntry[] = []
        let error: unknown
        tx.oncomplete = () => (active() ? resolve(rows) : reject(Error('Workspace changed')))
        tx.onabort = () => reject(error ?? tx.error ?? Error('Storage unavailable'))
        read.onsuccess = () => {
          try {
            rows = read.result
            if (
              !rows.every(
                (row) =>
                  typeof row.id === 'string' &&
                  Number.isSafeInteger(row.revision) &&
                  row.revision > 0 &&
                  valid(row.kit),
              )
            )
              throw Error('Invalid profile')
            if (!change) return
            change.guard()
            const { kit, previous } = change
            if (!active() || !valid(kit)) throw Error('Invalid kit')
            if (previous && rows.find((row) => row.id === previous.id)?.revision !== previous.revision)
              throw Error('Changed')
            const key = (name: string) => name.trim().normalize('NFKC').toLowerCase()
            if (
              rows.some(
                (row) => row.id !== previous?.id && key(row.kit.brand.name) === key(kit.brand.name),
              )
            )
              throw Error('Duplicate')
            const next = { id: previous?.id ?? id(), revision: (previous?.revision ?? 0) + 1, kit }
            if (previous) store.put(next)
            else store.add(next)
            rows = [next, ...rows.filter((row) => row.id !== next.id)]
          } catch (e) {
            error = e
            tx.abort()
          }
        }
      } catch (e) {
        reject(e)
      } finally {
        db.close()
      }
    }
  })
}
