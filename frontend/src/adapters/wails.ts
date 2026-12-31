import { deviceInFrench } from './profileKeys.ts'
import type { WindowPort } from '../ports/host.ts'

// Browser builds use the same endpoints as native installations. Wails on
// Android serves assets with a GET-only loader, so send mutations over IPC.
export const native =
  typeof location !== 'undefined' &&
  (location.protocol === 'wails:' || location.hostname === 'wails.localhost')
export const desktop = native && new URLSearchParams(location.search).get('host') === 'desktop'

// The bridge is registered under the Go package where its type is declared.
export const bridgeMethod = (method: string) =>
  'github.com/elcomware/verso/internal/adapters/host.Bridge.' + method

const runtime = native ? import('@wailsio/runtime') : null

export async function invoke<T>(method: string, ...args: unknown[]): Promise<T> {
  if (!runtime) throw new Error('The native application is unavailable.')
  const { Call } = await runtime
  try {
    return await (Call.ByName(bridgeMethod(method), ...args) as Promise<T>)
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'VERSO_EXPORT_DESTINATION') throw error
    const locale = document.querySelector<HTMLDialogElement>('dialog[open][lang]')?.lang
    const fr = locale ? locale.startsWith('fr') : deviceInFrench()
    throw new Error(fr
      ? 'Enregistrement impossible. Vérifiez l’espace disponible et choisissez un dossier accessible en écriture.'
      : 'Couldn’t save the file. Check available space and choose a folder you can write to.')
  }
}

export async function openDesktopURL(address: string) {
  if (!runtime || !desktop) throw Error('The desktop browser is unavailable.')
  return (await runtime).Browser.OpenURL(address)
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
