import { projectCategory } from '../../features/projects/category.ts'
import { profileKeys } from '../profileKeys.ts'
import { importProject, type Project, type Summary } from '../../features/projects/model.ts'

const database = profileKeys.guestDrafts
const drafts = 'drafts'
const metadata = 'metadata'
const versions = 'versions'
export const conflict = 'This copy changed in another tab. Keep both drafts or download a backup.'
const full = 'Browser storage is full. Free space and retry, or download a backup.'

export function browserDraftAllowed(doc: Project) {
  return !doc.ownerRestricted && doc.pages.every((page) => page.edition !== 'account-brand')
}

function validate(doc: Project) {
  if (
    !/^[a-zA-Z0-9_-]{1,64}$/.test(doc.id) ||
    !Number.isSafeInteger(doc.revision) ||
    doc.revision < 0 ||
    !browserDraftAllowed(doc)
  )
    throw Error('This design cannot be saved in browser drafts.')
  const text = JSON.stringify(doc)
  if (new Blob([text]).size > (16 << 20)) throw Error('The editable design exceeds 16 MiB.')
  importProject(text)
}

async function access<T>(
  write: boolean,
  action: (tx: IDBTransaction, result: (value: T) => void, fail: (error: unknown) => void) => void,
) {
  const connection = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 2)
    request.onupgradeneeded = () => {
      const db = request.result
      for (const name of [drafts, metadata])
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
      const records = db.createObjectStore(versions, { keyPath: ['id', 'revision'] })
      // Read only keys for listing and pruning. A document can be 16 MiB.
      records.createIndex('summary', ['id', 'revision', 'updated', 'bytes'])
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = connection.transaction([drafts, metadata, versions], write ? 'readwrite' : 'readonly')
      let result: T
      let error: unknown
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(error ?? tx.error ?? Error('Could not save this browser draft.'))
      const fail = (e: unknown) => {
        error = e
        tx.abort()
      }
      try {
        action(
          tx,
          (v) => {
            result = v
          },
          fail,
        )
      } catch (e) {
        fail(e)
      }
    })
  } finally {
    connection.close()
  }
}

export async function readBrowserDraft(id: string): Promise<Project> {
  const doc = await access<Project>(false, (tx, done) => {
    const row = tx.objectStore(drafts).get(id)
    row.onsuccess = () => done(row.result)
  })
  if (doc?.id !== id) throw Error('This browser draft is unavailable.')
  validate(doc)
  return doc
}

const versionRange = (id: string) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])

// Match the device store's per-project limit. All previous versions, the head
// and its summary participate in the same transaction, including on quota errors.
function remember(records: IDBObjectStore, previous: Project) {
  const {id, revision, updated} = previous
  const text = JSON.stringify(previous)
  records.add({ id, revision, updated, bytes: new Blob([text]).size, text })
  const scan = records.index('summary').openKeyCursor(versionRange(id), 'prev')
  let total = 0, count = 0
  scan.onsuccess = () => {
    const cursor = scan.result
    if (!cursor) return
    total += (cursor.key as [string, number, string, number])[3]
    if (++count > 20 || (count > 1 && total > (32 << 20))) records.delete(cursor.primaryKey)
    cursor.continue()
  }
}

function browserVersions(id: string) {
  return access<Pick<Summary,'revision'|'updated'>[]>(false, (tx, done) => {
    const records = tx.objectStore(versions)
    const scan = records.index('summary').openKeyCursor(versionRange(id), 'prev')
    const rows: Pick<Summary,'revision'|'updated'>[] = []
    scan.onsuccess = () => {
      const cursor = scan.result
      if (!cursor) return done(rows)
      const [,revision,updated] = cursor.key as [string, number, string, number]
      rows.push({revision,updated})
      cursor.continue()
    }
  })
}

async function browserVersion(id: string, revision: number) {
  const text = await access<string>(false, (tx, done) => {
    const row = tx.objectStore(versions).get([id, revision])
    row.onsuccess = () => done(row.result?.text)
  })
  const doc: Project = text && JSON.parse(text)
  if (doc?.id !== id || doc.revision !== revision) throw Error('This version is unavailable.')
  validate(doc)
  return doc
}

export async function saveBrowserDraft(doc: Project) {
  validate(doc)
  return access<Summary>(true, (tx, done, fail) => {
    const index = tx.objectStore(metadata)
    const current = index.get(doc.id)
    current.onsuccess = () => {
      try {
        if ((current.result?.revision ?? 0) !== doc.revision) throw Error(conflict)
        const next = {
          id: doc.id,
          name: doc.name,
          revision: doc.revision + 1,
          updated: new Date().toISOString(),
        }
        const store = tx.objectStore(drafts)
        if (current.result) {
          const previous = store.get(doc.id)
          previous.onsuccess = () => {
            try {
              const old = previous.result
              if (old?.id !== doc.id || old.revision !== doc.revision) throw Error(conflict)
              remember(tx.objectStore(versions), old)
              store.put({ ...doc, ...next })
            } catch (e) { fail(e) }
          }
        } else {
          // Never inherit historical saves when an identifier is reused.
          tx.objectStore(versions).delete(versionRange(doc.id))
          store.add({ ...doc, ...next })
        }
        const summary = { ...next, format: doc.format, contentType: projectCategory(doc) }
        index.put(summary)
        done(summary)
      } catch (e) {
        fail(e)
      }
    }
  })
}
export function storageMessage(error: unknown) {
  if (error instanceof DOMException)
    return error.name === 'QuotaExceededError'
      ? full
      : 'Browser storage is unavailable. Download a backup.'
  return error instanceof Error ? error.message : 'Unable to open browser storage.'
}

// Enrich only pre-category metadata, a single draft at a time. Old versions
// can still open the database and new versions never rewrite the user's draft.
function browserSummaries(cache = true): Promise<Summary[]> {
  return access<Summary[]>(cache, (tx, done, fail) => {
    const index = tx.objectStore(metadata)
    const rows = index.getAll()
    rows.onsuccess = () => {
      const all: Summary[] = rows.result
      const pending = all.filter(item => !item.contentType || !item.format)
      function next() {
        const item = pending.pop()
        if (!item) return done(all)
        const row = tx.objectStore(drafts).get(item.id)
        row.onsuccess = () => {
          const doc: Project | undefined = row.result
          if (doc?.revision === item.revision && doc.pages?.length) {
            item.contentType = projectCategory(doc)
            item.format = doc.format
            if (cache) {
              try {
                index.put(item)
              } catch (error) {
                return fail(error)
              }
            }
          }
          next()
        }
      }
      next()
    }
  }).catch((error) => {
    // Even at the storage quota, a user must be able to find and export
    // existing drafts. Retry read-only if the metadata update was rejected.
    if (cache && error instanceof DOMException && error.name === 'QuotaExceededError')
      return browserSummaries(false)
    throw error
  })
}

// Keep the recovery tab local after reconnection too. It cannot send a local
// revision to the host or confer a cached account, licence or publishing grant.
export async function browserRequest(path: string, init: RequestInit = {}) {
  const method = init.method ?? 'GET'
  if (method === 'GET' && path === '/api/billing')
    return Response.json({ tier: 'free', configured: false })
  const id = path.match(/^\/api\/projects\/([\w-]{1,64})$/)?.[1]
  try {
    if (method === 'GET' && path === '/api/projects') {
      const list = await browserSummaries()
      return Response.json(list.sort((a, b) => b.updated.localeCompare(a.updated)))
    }
    if (id && method === 'GET') return Response.json(await readBrowserDraft(id))
    const history = path.match(/^\/api\/projects\/([\w-]{1,64})\/history(?:\/([1-9]\d{0,15}))?$/)
    if (history && method === 'GET') {
      const [, project, revision] = history
      return Response.json(revision ? await browserVersion(project, Number(revision)) : await browserVersions(project))
    }
    if (id && method === 'PUT' && typeof init.body === 'string') {
      const doc = JSON.parse(init.body)
      if (doc.id !== id) throw Error('Wrong draft identifier.')
      return Response.json(await saveBrowserDraft(doc))
    }
  } catch (error) {
    return Response.json({ error: storageMessage(error) }, { status: 409 })
  }
  return Response.json(
    { error: 'Return to the connected workspace to use this feature.' },
    { status: 503 },
  )
}
