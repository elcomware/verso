import { openLocalFonts } from './fonts/localFonts.ts'
import type { Organisation } from './workspaceAccess'
import { browserRequest } from './offline/storage.ts'

// Browser builds use the same endpoints as native installations. Wails on
// Android serves assets with a GET-only loader, so send mutations over IPC.
export const native =
  typeof location !== 'undefined' &&
  (location.protocol === 'wails:' || location.hostname === 'wails.localhost')

// Only the installed, separately scoped web shell uses local browser storage.
// A connection failure on an account page must never silently open guest data.
export const browserDrafts =
  !native && typeof document !== 'undefined' &&
  document.documentElement.dataset.drafts === 'guest' && location.pathname === '/offline/studio.html'

const runtime = native ? import('@wailsio/runtime') : null

async function invoke<T>(method: string, ...args: unknown[]): Promise<T> {
  if (!runtime) throw new Error('The native application is unavailable.')
  const { Call } = await runtime
  return Call.ByName('main.Bridge.' + method, ...args) as Promise<T>
}

async function rawStudioFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (browserDrafts) return browserRequest(path, init)
  if (!native) return fetch(path, init)
  if (init.signal?.aborted) throw init.signal.reason
  if (path.startsWith('/api/drive/upload?') || path.startsWith('/api/drive/download?'))
    return nativeDrive(path, init)
  if (init.body != null && typeof init.body !== 'string') throw new Error('Expected a JSON request.')
  const { status, headers, body } = await invoke<{
    status: number
    headers: Record<string, string>
    body: string
  }>(
    'Request',
    init.method ?? 'GET',
    path,
    init.body ?? '',
    Object.fromEntries(new Headers(init.headers).entries()),
  )
  return new Response([204, 205, 304].includes(status) ? null : body, { status, headers })
}

// Every view starts with the same workspace, even when projects, kits and
// plan information load in parallel. Only a new document may adopt a new ID.
const workspaceHeader = 'X-Studio-Workspace'
// If opening the workspace fails we must not expose the device guest's data.
let scope = 'pending.' + crypto.getRandomValues(new Uint32Array(4)).join('-')
export function localNamespace() {
  return 'social-studio.' + scope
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
export function projectSaveMessage(id = lastProject) {
  if (browserDrafts) return 'Saved in this browser'
  switch (perProject.get(id)) {
    case 'synced':
      return 'Saved and synced'
    case 'conflict':
      return 'Saved locally · Open Sync project to compare versions'
    case 'pending':
      return 'Saved locally · Sync pending'
    default:
      return 'Saved locally'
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
    typeof org.name !== 'string' || !org.name.trim() || typeof org.zone !== 'string' || !org.zone)
    throw Error('Could not identify the local organisation. Reopen Studio.')
  return { localWorkspaces: true, localOrganisation: org }
}

async function openWorkspace() {
  const first = await rawStudioFetch('/api/billing', { cache: 'no-store' })
  if (!first.ok) throw Error('Could not open the workspace. Reload to try again.')
  const plan = await first.clone().json()
  const local = localSpaceState(first)
  if (local.localWorkspaces && (plan?.signedIn || plan?.accountId || plan?.workspace || plan?.organisationId))
    throw Error('Could not identify the selected workspace. Reopen Studio.')
  // The bridge rotates the request generation on sign-in, logout and restart.
  // Use the stable profile ID for local data and the original device namespace
  // for guests, including people who used Studio before accounts were enabled.
  if (plan?.localGoogle === true || plan?.localProfile !== undefined) {
    // A verified device profile has no shared workspace, team permissions or
    // subscription. Never fall back to a guest namespace on malformed data.
    const profile = plan.localProfile
    if (plan.localGoogle !== true || !first.headers.get(workspaceHeader) ||
        plan.accountEnabled !== false || plan.signedIn !== false || plan.accountId !== undefined ||
        plan.workspace !== undefined || plan.organisationId !== undefined ||
        (profile !== undefined && (!profile || typeof profile.id !== 'string' ||
          !/^[a-f0-9]{32}$/.test(profile.id) || typeof profile.email !== 'string' ||
          !profile.email.trim()))) throw Error('Could not identify the local profile. Reopen Studio.')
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
      stale = true
      location.reload()
    }
  }
  return result
}

type Handoff = 'saved' | 'shared' | 'cancelled'
// Base64 plus the JSON envelope stays below the Wails 512 KiB chunk threshold.
const chunkSize = 360 * 1024

function base64(slice: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const data = String(reader.result)
      resolve(data.slice(data.indexOf(',') + 1))
    }
    reader.readAsDataURL(slice)
  })
}

export async function saveBlob(blob: Blob, filename: string): Promise<Handoff> {
  if (!native) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return 'saved'
  }
  if (!(await invoke<boolean>('Begin', filename, blob.size))) return 'cancelled'
  try {
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const data = await base64(blob.slice(offset, offset + chunkSize))
      await invoke<void>('Append', offset, data)
    }
    return await invoke<Handoff>('Finish')
  } catch (error) {
    await invoke<void>('Abort').catch(() => undefined)
    throw error
  }
}

export const desktop = native && new URLSearchParams(location.search).get('host') === 'desktop'

export interface WindowPort {
  minimise(): Promise<void>
  toggle(): Promise<void>
  maximised(): Promise<boolean>
  listen(close: () => void): Promise<() => void>
  close(): Promise<void>
}

async function currentWindow() {
  if (!runtime || !desktop) throw Error('The desktop window is unavailable.')
  return (await runtime).Window
}

export const desktopWindow: WindowPort = {
  minimise: async () => (await currentWindow()).Minimise(),
  toggle: async () => (await currentWindow()).ToggleMaximise(),
  maximised: async () => (await currentWindow()).IsMaximised(),
  async listen(close) {
    if (!runtime || !desktop) return () => {}
    const off = (await runtime).Events.On('studio:request-close', close)
    try {
      await invoke('SetCloseGuard', true)
    } catch (error) {
      off()
      throw error
    }
    return off
  },
  async close() {
    const win = await currentWindow()
    await invoke('SetCloseGuard', false)
    try {
      await win.Close()
    } catch (error) {
      await invoke('SetCloseGuard', true)
      throw error
    }
  },
}

export function validCheckout(url: string) {
  return /^https:\/\/checkout\.freemius\.com\/product\/\d+\/plan\/\d+\/$/.test(url)
}
export function validSandboxCheckout(url: string) {
  return /^https:\/\/checkout\.freemius\.com\/product\/[1-9]\d*\/plan\/[1-9]\d*\/(?:licenses\/(?:[1-9]\d{0,2}|1000)\/)?currency\/(usd|eur|gbp)\/\?billing_cycle=12&sandbox=[a-f0-9]{32}&s_ctx_ts=[1-9]\d{0,18}$/.test(url)
}
export async function openCheckout(url: string) {
  if (!validCheckout(url) && !validSandboxCheckout(url)) throw Error('Invalid checkout address.')
  if (!native) window.open(url, '_blank', 'noopener,noreferrer')
  else if (desktop) await (await import('@wailsio/runtime')).Browser.OpenURL(url)
}

export async function desktopVideoAvailable() {
  return desktop && await invoke<boolean>('DesktopVideoAvailable').catch(() => false)
}

// Desktop-only fallback. The Go bridge owns the save picker and destination.
// Await every chunk and frame to bound memory and keep cancellation ordered.
export async function encodeDesktopVideo(
  name: string, width: number, height: number, frames: number, fps: number,
  render: (send: (index: number, png: Blob) => Promise<void>) => Promise<void>,
  signal?: AbortSignal,
  audio?: { channels: number; blocks: Iterable<Blob> },
): Promise<Handoff> {
  if (!desktop) throw Error('The desktop encoder is unavailable.')
  if (signal?.aborted) return 'cancelled'
  const started = audio
    ? await invoke<boolean>('BeginVideoWithAudio', name, width, height, frames, fps, audio.channels)
    : await invoke<boolean>('BeginVideo', name, width, height, frames, fps)
  if (!started) return 'cancelled'
  let finished = false
  try {
    if (audio) {
      let offset = 0
      for (const block of audio.blocks) {
        signal?.throwIfAborted()
        await invoke<void>('AppendVideoAudio', offset, await base64(block))
        offset += block.size
      }
    }
    await render(async (index, png) => {
      for (let start = 0; start < png.size; start += chunkSize) {
        signal?.throwIfAborted()
        const data = await base64(png.slice(start, start + chunkSize))
        await invoke<void>('AppendVideo', index, start, data)
      }
      signal?.throwIfAborted()
      await invoke<void>('CommitFrame', index)
    })
    signal?.throwIfAborted()
    await invoke<void>('FinishVideo')
    finished = true
    return 'saved'
  } catch (error) {
    if (signal?.aborted) return 'cancelled'
    throw error
  } finally {
    if (!finished) await invoke<void>('AbortVideo').catch(() => undefined)
  }
}

// Only native webviews need the bounded binary-to-JSON transport. Every part
// carries the workspace generation established at bootstrap.
async function nativeDrive(path:string, init: RequestInit):Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Content-Type','application/json')
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join('')
  const q = new URLSearchParams(path.split('?')[1])
  const part = (op:string,fields:object={}) => rawStudioFetch('/api/drive/part',{
    method:'POST', headers, body: JSON.stringify({op,key,...fields}),
    signal:op==='cancel'?undefined:init.signal
  })
  const step=320*1024
  let done=false
  try {
    if (path.startsWith('/api/drive/upload?')) {
      const data=init.body
      if (!(data instanceof Blob) || !data.size || data.size>48*1024*1024) throw Error('Invalid Drive upload.')
      for(let offset=0;offset<data.size;offset+=step) {
        const response=await part('upload',{offset,total:data.size,media:data.type,
          parent:q.get('parent')??'',name:q.get('name'),data:await base64(data.slice(offset,offset+step))})
        if(!response.ok)return response
        if(offset+step>=data.size){done=true;return response}
        if((await response.json()).offset!==offset+step)throw Error('Drive upload interrupted.')
      }
    }else{
      const parts:BlobPart[]=[]
      let offset=0,total=0,media=''
      do{
        const r=await part(offset?'read':'download',{offset,id:q.get('id')})
        if(!r.ok)return r
        const item=await r.json()
        if(!offset){total=item.total;media=item.media}
        if(!Number.isSafeInteger(total)||total<=0||total>48*1024*1024||item.total!==total||item.media!==media||!media)throw Error('Invalid transfer.')
        const bytes=Uint8Array.from(atob(item.data),s=>s.charCodeAt(0))
        if(bytes.length!==Math.min(step,total-offset))throw Error('Invalid Drive part.')
        parts.push(bytes)
        offset+=bytes.length
      }while(offset<total)
      done=true
      return new Response(new Blob(parts,{type:media}),{headers:{'Content-Type':media}})
    }
    throw Error('Empty Drive file.')
  }finally{
    if(!done)await part('cancel').catch(()=>{})
  }
}

export function googleAuthAddress(address: string) {
  const u = new URL(address)
  if (u.origin!=='https://accounts.google.com' || u.pathname!=='/o/oauth2/v2/auth' || u.username || u.password || !u.searchParams.get('state') || u.hash)
    throw Error('Invalid Google sign-in address.')
  return u.href
}
export async function openGoogle(address:string) {
  const url=googleAuthAddress(address)
  if (desktop) await (await import('@wailsio/runtime')).Browser.OpenURL(url)
  else if(native) await invoke('OpenGoogle',url)
  else window.open(url,'_blank','noopener,noreferrer')
}
