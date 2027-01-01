import { validFace, type Face } from './faces.ts'

// Device preferences, not project contents. The exact same owner namespace
// as local font files is used to avoid leaking a choice across workspaces.
export function createRecentFonts(storage: () => Pick<Storage,'getItem'|'setItem'>) {
  let scope = ''
  let current: Face[] = []
  const listeners = new Set<() => void>()
  const replace = (faces: Face[]) => {
    current = faces
    listeners.forEach(update => update())
  }
  const key = () => scope + '.recent-fonts'
  return {
    list: () => current,
    subscribe(update: () => void) {
      listeners.add(update)
      return () => { listeners.delete(update) }
    },
    open(next: string) {
      scope = next
      let faces: Face[] = []
      try {
        const stored: unknown = JSON.parse(storage().getItem(key()) ?? '[]')
        if (Array.isArray(stored)) faces = [...new Set(stored.filter(validFace))].slice(0,6)
      } catch { /* A damaged or unavailable preference never blocks the editor. */ }
      replace(faces)
    },
    remember(face: Face) {
      if (!scope || !validFace(face)) return
      replace([face,...current.filter(other => other !== face)].slice(0,6))
      try { storage().setItem(key(), JSON.stringify(current)) }
      catch { /* The picker continues to work in memory when storage is disabled. */ }
    },
  }
}
export const recentFonts = createRecentFonts(() => localStorage)

// First-run discovery stays in the full library; a user with actual available
// history gets a smaller chooser until they search or explicitly browse.
export function fontLibraryMode(availableRecent:number,query:string,browsing:boolean) {
  return availableRecent>0 && !query.trim() && !browsing ? 'recent' : 'library'
}
