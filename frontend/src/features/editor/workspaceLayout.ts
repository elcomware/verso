import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react'

// The compact drawer never writes desktop geometry. Workspace switches remount
// the editor subtree, not the document or its undo history.
export const LayoutScope = createContext('local')
export function useLayoutKey(part: string) {
  return 'verso.layout.desktop.' + encodeURIComponent(useContext(LayoutScope)) + '.' + part
}
const listeners = new Map<string, Set<() => void>>()
const memory = new Map<string, string>()
function read(key: string) {
  if (memory.has(key)) return memory.get(key)!
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}
export function writeLayout(key: string, value: string) {
  memory.set(key, value)
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    /* session only */
  }
  listeners.get(key)?.forEach((fn) => fn())
}
export function useLayoutValue<T>(part: string, restore: (value: string) => T) {
  const key = useLayoutKey(part)
  const subscribe = useMemo(
    () => (fn: () => void) => {
      const set = listeners.get(key) ?? new Set<() => void>()
      set.add(fn)
      listeners.set(key, set)
      return () => {
        set.delete(fn)
        if (!set.size) listeners.delete(key)
      }
    },
    [key],
  )
  const raw = useSyncExternalStore(subscribe, () => read(key))
  const value = useMemo(() => restore(raw), [raw, restore])
  return [value, (next: T) => writeLayout(key, JSON.stringify(next))] as const
}
export function useLayoutReset(reset: () => void) {
  useEffect(() => {
    window.addEventListener('verso:reset-layout', reset)
    return () => window.removeEventListener('verso:reset-layout', reset)
  }, [reset])
}
