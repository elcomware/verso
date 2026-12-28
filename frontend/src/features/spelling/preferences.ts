import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { changed, checkKey, decode, snapshot, wordKey } from './remembered'
import type { Language } from './words'

// React listens both to other tabs and to changes made by the current F7
// popup. A listener carries only its storage key and no document content.
export function usePreference(key: string) {
  const subscribe = useCallback((refresh: () => void) => {
    function local(event: Event) {
      if ((event as CustomEvent).detail === key) refresh()
    }
    function remote(event: StorageEvent) {
      if (event.key === null || event.key === key) refresh()
    }
    window.addEventListener(changed, local)
    window.addEventListener('storage', remote)
    return () => {
      window.removeEventListener(changed, local)
      window.removeEventListener('storage', remote)
    }
  }, [key])
  return useSyncExternalStore(subscribe, () => snapshot(key))
}

export function useChecking(workspace: string) {
  return usePreference(checkKey(workspace)) !== 'off'
}

export function useDictionary(workspace: string, lang: Language) {
  const key = wordKey(workspace, lang)
  const raw = usePreference(key)
  return useMemo(() => {
    const words = decode(raw)
    return {key, raw, words: words ?? [], failed: words === undefined}
  }, [key, raw])
}

export function useSavedWords(workspace: string, lang: Language) {
  return useDictionary(workspace, lang).words
}
