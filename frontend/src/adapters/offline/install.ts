import { profileKeys } from '../profileKeys.ts'
import { browserDrafts, localNamespace, native, studioFetch } from '../platform'
import type { Project } from '../../features/projects/model'
import { browserDraftAllowed, saveBrowserDraft } from './storage'

export async function durableStorage() {
  try {
    return !!(await navigator.storage?.persisted?.())
  } catch {
    return false
  }
}

async function installShell() {
  if (!navigator.serviceWorker || !window.isSecureContext || !window.indexedDB)
    throw Error('Open the installed web version on localhost or HTTPS and enable site storage.')
  const registration = await navigator.serviceWorker.register('/offline/worker.js', {
    scope: '/offline/',
  })
  const worker = registration.active ?? registration.installing ?? registration.waiting
  if (!worker) throw Error('Offline files are unavailable. Reconnect and try again.')
  if (worker.state === 'activated') return
  await new Promise<void>((resolve, reject) => {
    const check = () => {
      if (worker.state === 'activated') resolve()
      if (worker.state === 'redundant')
        reject(Error('Offline files could not be saved. Check storage and reconnect.'))
    }
    worker.addEventListener('statechange', check)
    check()
  })
}

export async function prepareDraft(doc: Project,guard:()=>void=()=>{}) {
  guard()
  if (native || localNamespace() !== profileKeys.device || !browserDraftAllowed(doc))
    throw Error('Only guest designs can be copied to this browser.')
  const current = await studioFetch('/api/billing', { cache: 'no-store' })
  if (!current.ok) throw Error('Reconnect to check the guest workspace.')
  const info = await current.json()
  guard()
  if (
    info?.signedIn ||
    info?.accountId ||
    info?.accountEnabled ||
    info?.configured ||
    info?.matrix ||
    info?.tier !== 'free'
  )
    throw Error('Open an unconfigured guest workspace to use browser drafts.')
  const { makeBackup, openBackup } = await import('../../features/projects/portable')
  const backup = await openBackup(await makeBackup(doc))
  guard()
  // An installed draft can branch without reconnecting to register a worker.
  if (!browserDrafts) await installShell()
  // openBackup allocates a new identity and rolls back temporary originals
  // if the IndexedDB transaction fails or the storage limit is reached.
  const meta = await backup.restore(() => {guard();return saveBrowserDraft(backup.project)})
  return { ...backup.project, ...meta }
}
