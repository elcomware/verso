import { useKits, library } from './Kits'
import { useCallback, useEffect, useRef, useState } from 'react'
import { readTrash } from './projectTrash'
import { browserDrafts, localNamespace, studioFetch } from './platform'
import { createProject, type Project, type Summary } from './model'
export async function request<T>(url: string, opts: RequestInit = {}): Promise<T> {
  const r = await studioFetch('/api/projects' + url, opts)
  if (!r.ok) throw Error((await r.json()).error || 'Cannot open local project')
  return r.status === 204 ? (undefined as T) : await r.json()
}
export function useProjects() {
  const kits = useKits()
  const [p, set] = useState<Project>(() => createProject())
  const [status, show] = useState('Opening…'),
    [ready, start] = useState(false)
  const [history, H] = useState<Project[]>([]),
    [future, F] = useState<Project[]>([])
  const editGroup = useRef<symbol | undefined>(undefined)
  const current = useRef(p),
    saved = useRef<Project | null>(null),
    rev = useRef(0),
    lock = useRef(Promise.resolve())
  const update = (next: Project) => {
    current.current = next
    set(next)
    show(next === saved.current ? 'Saved locally' : 'Unsaved')
  }
  const replace = (doc: Project) => {
    editGroup.current = undefined
    H([])
    F([])
    rev.current = doc.revision
    saved.current = doc.revision ? doc : null
    update(doc)
    show(doc.revision ? 'Saved locally' : 'Unsaved')
  }
  useEffect(() => {
    const refreshed = (event: Event) => {
      const next = (event as CustomEvent<Project>).detail
      // Never swap a dirty editor or skip over another window's save.
      if (next?.id === current.current.id && current.current === saved.current &&
          next.revision === rev.current + 1) replace(next)
    }
    window.addEventListener('studio:drive-replaced', refreshed)
    return () => window.removeEventListener('studio:drive-replaced', refreshed)
  }, [])
  const save = useCallback(() => {
    const fn = async () => {
      const doc = current.current
      if (doc === saved.current) return
      show('Saving…')
      try {
        const body = JSON.stringify({ ...doc, revision: rev.current })
        if (new Blob([body]).size > 16 * 1024 * 1024)
          throw Error('Project exceeds 16 MB. Remove a photo or export a project copy.')
        const meta = await request<Summary>('/' + doc.id, {
          method: 'PUT',
          body,
          headers: { 'Content-Type': 'application/json' },
        })
        if (doc.id === current.current.id) {
          saved.current = doc
          rev.current = meta.revision
          show(doc === current.current ? 'Saved locally' : 'Saving…')
        }
      } catch (e) {
        show('Save failed · ' + (e as Error).message)
        throw e
      }
    }
    lock.current = lock.current.catch(() => {}).then(fn)
    return lock.current
  }, [])
  useEffect(() => {
    ;(async () => {
      try {
        const [list, assets] = await Promise.all([request<Summary[]>(''), library().catch(() => null)])
        if (assets) kits.set(assets)
        const trash = readTrash(localNamespace()) ?? []
        const recent = list.find(doc => !trash.includes(doc.id))
        if (recent) replace(await request<Project>('/' + recent.id))
        else if (new URLSearchParams(location.search).get('start') === 'post') {
          replace(createProject(assets?.brand ?? undefined))
        } else {
          // A gallery visit does not create an empty project or arm the unload guard.
          saved.current = current.current
          show('New project')
        }
      } catch (e) {
        // A failed open must never autosave a placeholder over the draft list.
        if (browserDrafts) saved.current = current.current
        show('Storage unavailable · ' + (e as Error).message)
      }
      start(true)
    })()
  }, [])
  useEffect(() => {
    if (!ready || saved.current === p) return
    const timeout = setTimeout(() => void save().catch(() => {}), 650)
    return () => clearTimeout(timeout)
  }, [p, ready, save])
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (current.current !== saved.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const persist = () => {
      if (document.hidden && ready) void save().catch(() => {})
    }
    window.addEventListener('beforeunload', guard)
    document.addEventListener('visibilitychange', persist)
    return () => {
      window.removeEventListener('beforeunload', guard)
      document.removeEventListener('visibilitychange', persist)
    }
  }, [ready, save])
  // Inline changes still autosave. Group consecutive writes to the same
  // editing session so Undo and Cancel both return to the pre-edit text.
  function edit(patch: Partial<Project>, remember = true, group?: symbol) {
    if (remember && (!group || editGroup.current !== group)) {
      H([...history.slice(-39), p])
      F([])
    }
    editGroup.current = group
    update({ ...p, ...patch, schema: 2 })
    show('Unsaved')
  }
  function cancelEdit(group: symbol) {
    if (editGroup.current !== group || !history.length) return
    editGroup.current = undefined
    update(history.at(-1)!)
    H(history.slice(0, -1))
  }
  const undo = () => {
    editGroup.current = undefined
    if (history.length) {
      F([p, ...future])
      update(history.at(-1)!)
      H(history.slice(0, -1))
    }
  }
  const redo = () => {
    editGroup.current = undefined
    if (future.length) {
      H([...history, p])
      update(future[0])
      F(future.slice(1))
    }
  }
  return {
    kits,
    p,
    edit,
    cancelEdit,
    undo,
    redo,
    save,
    replace,
    ready,
    status,
    dirty: () => saved.current !== current.current,
    lastRevision: () => rev.current,
    canUndo: !!history.length,
    canRedo: !!future.length,
  }
}
