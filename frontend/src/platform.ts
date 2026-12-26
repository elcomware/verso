// Browser builds use the same endpoints as native installations. Wails on
// Android serves assets with a GET-only loader, so send mutations over IPC.
export const native =
  typeof location !== 'undefined' &&
  (location.protocol === 'wails:' || location.hostname === 'wails.localhost')

const runtime = native ? import('@wailsio/runtime') : null

async function invoke<T>(method: string, ...args: unknown[]): Promise<T> {
  if (!runtime) throw new Error('The native application is unavailable.')
  const { Call } = await runtime
  return Call.ByName('main.Bridge.' + method, ...args) as Promise<T>
}

export async function studioFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!native) return fetch(path, init)
  if (init.signal?.aborted) throw init.signal.reason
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
export async function openCheckout(url: string) {
  if (!validCheckout(url)) throw Error('Invalid checkout address.')
  if (!native) window.open(url, '_blank', 'noopener,noreferrer')
  else if (desktop) await (await import('@wailsio/runtime')).Browser.OpenURL(url)
}
