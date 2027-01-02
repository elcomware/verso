import { bindOwnerScope, revokeOwnerScope } from './ownerScope.ts'
import { profileKeys } from './profileKeys.ts'
import { openLocalFonts } from '../features/typography/localFonts.ts'
import type { Organisation } from '../features/accounts/workspaceAccess'
import { browserRequest } from './offline/storage.ts'
import type { RequestPort } from '../ports/host.ts'
import { nativeRequest } from './nativeRequest.ts'
import { invoke, native } from './wails.ts'

export { native }
export { desktop, desktopWindow, openDesktopURL } from './wails.ts'
export { takeVideoReceipt, openSavedVideo, type VideoReceipt, saveBlob, desktopVideoAvailable, encodeDesktopVideo } from './files.ts'
export { validCheckout, validSandboxCheckout, openCheckout, googleAuthAddress, openGoogle } from './links.ts'

// Only the installed, separately scoped web shell uses local browser storage.
// A connection failure on an account page must never silently open guest data.
export const browserDrafts =
  !native && typeof document !== 'undefined' &&
  document.documentElement.dataset.drafts === 'guest' && location.pathname === '/offline/studio.html'

// Choose the transport once. A failed online request never falls back to a
// different device profile or a browser draft.
const rawStudioFetch: RequestPort = browserDrafts
  ? browserRequest
  : native
    ? nativeRequest(invoke)
    : (path, init) => fetch(path, init)

// Every view starts with the same workspace, even when projects, kits and
// plan information load in parallel. Only a new document may adopt a new ID.
const workspaceHeader = 'X-Studio-Workspace'
// If opening the workspace fails we must not expose the device guest's data.
let scope = 'pending.' + crypto.getRandomValues(new Uint32Array(4)).join('-')
export function localNamespace() {
  return profileKeys.namespace + scope
}
let bootstrap: Promise<Response> | undefined
let initialPlan = true
let stale = false
let lastSync = 'local'
const perProject = new Map<string, string>()
let lastProject = ''
const syncListeners = new Set<() => void>()
export function subscribeToSync(listener: () => void) {
  syncListeners.add(listener)
  return () => { syncListeners.delete(listener) }
}
export function syncForProject(id: string) {
  return perProject.get(id) ?? 'local'
}
export function projectSaveMessage(id = lastProject, fr = false) {
  if (browserDrafts) return fr ? 'Enregistré dans ce navigateur' : 'Saved in this browser'
  switch (perProject.get(id)) {
    case 'synced':
      return fr ? 'Enregistré et synchronisé' : 'Saved and synced'
    case 'conflict':
      return fr ? 'Enregistré sur cet appareil · Ouvrez la synchronisation du projet pour comparer les versions' : 'Saved locally · Open Sync project to compare versions'
    case 'pending':
      return fr ? 'Enregistré sur cet appareil · Synchronisation en attente' : 'Saved locally · Sync pending'
    default:
      return fr ? 'Enregistré sur cet appareil' : 'Saved locally'
  }
}
export function projectSyncState() {
  return lastSync
}

// Bound by the original sign-in result and the generation header. Never
// derive a workspace ID from an imported project or its editable name.
let selectedWorkspace = ''
let activeZone: string | undefined
export const organisationZone = () => activeZone
export function workspaceProject(id: string) {
  if (!selectedWorkspace) throw Error('Reopen your signed-in workspace.')
  return '/api/v1/workspaces/' + selectedWorkspace + '/projects/' + encodeURIComponent(id)
}

// This is display and storage metadata only. Local clients have no remote
// membership, permissions, subscription or project-sync authority of their own.
export function localSpaceState(response: Response): {localWorkspaces?: boolean; localOrganisation?: Organisation} {
  const value = response.headers.get('X-Studio-Local')
  if (value === null) return {}
  if (!response.headers.get(workspaceHeader)) throw Error('Could not identify the local workspace.')
  if (value === 'personal') return { localWorkspaces: true }
  const org = JSON.parse(decodeURIComponent(value))
  if (!org || typeof org.id !== 'string' || !/^[a-f0-9]{32}$/.test(org.id) ||
    !['en', 'fr'].includes(org.locale) || org.role !== 'owner' || org.pending ||
    (org.guest!==undefined&&typeof org.guest!=='boolean') ||
    typeof org.name !== 'string' || !org.name.trim() || typeof org.zone !== 'string' || !org.zone)
    throw Error('Could not identify the local organisation. Reopen Verso.')
  return { localWorkspaces: true, localOrganisation: org }
}

async function openWorkspace() {
  const first = await rawStudioFetch('/api/billing', { cache: 'no-store' })
  if (!first.ok) throw Error('Could not open the workspace. Reload to try again.')
  const plan = await first.clone().json()
  const local = localSpaceState(first)
  if (local.localWorkspaces && (plan?.signedIn || plan?.accountId || plan?.workspace || plan?.organisationId))
    throw Error('Could not identify the selected workspace. Reopen Verso.')
  // The bridge rotates the request generation on sign-in, logout and restart.
  // Use the stable profile ID for local data and the original device namespace
  // for guests, including people who used Verso before accounts were enabled.
  if (plan?.localGoogle === true || plan?.localProfile !== undefined) {
    // A verified device profile has no shared workspace, team permissions or
    // subscription. Never fall back to a guest namespace on malformed data.
    const profile = plan.localProfile
    if (plan.localGoogle !== true || !first.headers.get(workspaceHeader) ||
        plan.accountEnabled !== false || plan.signedIn !== false || plan.accountId !== undefined ||
        plan.workspace !== undefined || plan.organisationId !== undefined ||
        (profile !== undefined && (!profile || typeof profile.id !== 'string' ||
          !/^[a-f0-9]{32}$/.test(profile.id) || typeof profile.email !== 'string' ||
          !profile.email.trim()))) throw Error('Could not identify the local profile. Reopen Verso.')
    scope = profile ? 'device.google.' + profile.id : 'device'
  } else if (plan?.accountEnabled === true && first.headers.has(workspaceHeader)) {
    if (
      plan.signedIn === true &&
      typeof plan.accountId === 'string' &&
      /^[a-f0-9]{32}$/.test(plan.accountId)
    ) {
      if (plan.organisationId !== undefined &&
          (typeof plan.organisationId !== 'string' || !/^[a-f0-9]{32}$/.test(plan.organisationId) ||
            plan.workspace?.id !== plan.organisationId || plan.accountId === plan.organisationId))
        throw Error('Could not identify the organisation. Sign in again.')
      selectedWorkspace = plan.organisationId ?? plan.accountId
      activeZone = plan.workspace?.organisation?.zone
      scope =
        'account.' +
        plan.accountId +
        (plan.organisationId ? ".organisation." + selectedWorkspace : "") +
        (first.headers.get('X-Studio-Server')
          ? '@' + encodeURIComponent(first.headers.get('X-Studio-Server')!)
          : '')
    } else if (plan.signedIn === false && !plan.accountId) scope = 'device'
    else throw Error('Could not identify the workspace. Reload to try again.')
  } else if (
    (!first.headers.has(workspaceHeader) || local.localWorkspaces) &&
    !plan?.accountEnabled &&
    !plan?.signedIn &&
    !plan?.accountId
  )
    scope = 'device'
  else throw Error('Could not identify the workspace. Reload to try again.')
  if (local.localOrganisation) {
    scope += '.organisation.' + local.localOrganisation.id
    activeZone = local.localOrganisation.zone
  }
  await bindOwnerScope(localNamespace())
  await openLocalFonts(localNamespace())
  return first
}

export async function studioFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (stale) throw Error('Workspace changed. Reload to continue.')
  bootstrap ??= openWorkspace()
  const first = await bootstrap
  if (initialPlan && path === '/api/billing' && (!init.method || init.method === 'GET')) {
    initialPlan = false
    return first
  }
  const workspace = first.headers.get(workspaceHeader)
  if (!workspace) return rawStudioFetch(path, init)
  const headers = new Headers(init.headers)
  headers.set(workspaceHeader, workspace)
  const result = await rawStudioFetch(path, { ...init, headers })
  if (path === '/api/billing' && result.ok && result.headers.has('X-Studio-Local'))
    activeZone = localSpaceState(result).localOrganisation?.zone
  if (path === '/api/billing' && result.ok && selectedWorkspace) {
    const state = await result.clone().json()
    if (state.workspace?.id === selectedWorkspace) activeZone = state.workspace.organisation?.zone
  }
  if ((result.status === 403 || (init.method === 'PUT' && result.headers.has('X-Studio-Offline'))) &&
      !path.startsWith('/api/billing') && typeof window !== 'undefined')
    window.dispatchEvent(new Event('studio:accesschange'))
  if (result.status === 403 && path.startsWith('/api/drive'))
    window.dispatchEvent(new Event('studio:driveexpired'))
  if (init.method === 'PUT' && result.ok && /^\/api\/projects\/[\w-]+$/.test(path))
    window.dispatchEvent(new CustomEvent('studio:saved',{detail:path.split('/').at(-1)}))
  const sync = result.headers.get('X-Studio-Sync')
  if (sync && result.ok) {
    const id = path.match(/^\/api\/(?:projects|project-sync)\/([\w-]+)$/)?.[1]
    if (id) {
      lastProject = id
      if (perProject.get(id) !== sync) {
        perProject.set(id, sync)
        for (const listener of syncListeners) listener()
      }
    }
    if (sync !== 'local' && (!id || init.method === 'PUT' || init.method === 'POST')) lastSync = sync
  }
  if (result.status === 409 && !stale) {
    const conflict = await result
      .clone()
      .json()
      .catch(() => null)
    if (conflict?.workspaceChanged && !stale) {
      // Never replay a mutation into another profile. The editor's
      // beforeunload guard protects unsaved edits if a reload is cancelled.
      revokeOwnerScope()
      stale = true
      location.reload()
    }
  }
  return result
}
