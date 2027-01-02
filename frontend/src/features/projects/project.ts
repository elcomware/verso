import {stageSnapshot,forgetSnapshot} from './recovery'
import { scheduleAutosave } from '../canvas/gestureSave'
import { activeNumericGesture } from '../../ui/numericGesture'
import { useKits, library } from '../brand/Kits'
import { useCallback, useEffect, useRef, useState } from 'react'
import { readTrash } from './projectTrash'
import {readOpenProject,rememberOpenProject,selectOpenProject,tabStorage} from './projectResume'
import { browserDrafts, localNamespace, studioFetch } from '../../adapters/platform'
import { blankPage, createProject, type Project, type Summary } from './model'
export async function request<T>(url: string, opts: RequestInit = {}): Promise<T> {
  const r = await studioFetch('/api/projects' + url, opts)
  if (!r.ok) throw Error((await r.json()).error || 'Cannot open local project')
  return r.status === 204 ? (undefined as T) : await r.json()
}
// Read only for a thumbnail after a successful list response. Opening or
// duplicating a design always goes back through the project endpoint.
export type PreviewLookup = (row: Summary, workspace: string) => Project | undefined

export type EditTarget=(doc:Project,index:number,guard:()=>void,
  change:(current:Project)=>Pick<Project,'pages'|'imageSources'>,mode?:'edit'|'copy')=>Promise<void>
export function useProjects() {
  const kits = useKits()
  const [p, set] = useState<Project>(() => ({...createProject(),pages:[blankPage()]}))
  const [status, show] = useState('Opening…'),
    [ready, start] = useState(false)
  const [history, H] = useState<Project[]>([]),
    [future, F] = useState<Project[]>([])
  const editGroup = useRef<symbol | undefined>(undefined)
  const current = useRef(p),
    saved = useRef<Project | null>(null),
    stamp = useRef<{ workspace: string; updated: string } | null>(null),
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
    stamp.current = doc.revision ? { workspace: localNamespace(), updated: doc.updated } : null
    update(doc)
    if(doc.revision)rememberOpenProject(tabStorage(),localNamespace(),doc.id)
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
      const workspace = localNamespace()
      show('Saving…')
      try {
        const body = JSON.stringify({ ...doc, revision: rev.current })
        if (new Blob([body]).size > 16 * 1024 * 1024)
          throw Error('Project exceeds 16 MB. Remove a photo or export a project copy.')
        // Store the pending payload before the PUT. A rejected save or a lost
        // connection leaves a recoverable revision independent of the source.
        const snapshot=rev.current>0?await stageSnapshot(workspace,doc.id,body):undefined
        if(workspace!==localNamespace())throw Error('Workspace changed. Reopen the project.')
        const meta = await request<Summary>('/' + doc.id, {
          method: 'PUT',
          body,
          headers: { 'Content-Type': 'application/json' },
        })
        if(snapshot&&meta.id===doc.id)void forgetSnapshot(snapshot).catch(()=>{})
        if (doc.id === current.current.id) {
          saved.current = doc
          rev.current = meta.revision
          // The live editor retains its object identity after a PUT. Its
          // embedded revision and timestamp can precede this receipt.
          stamp.current = meta.id === doc.id ? { workspace, updated: meta.updated } : null
          if(meta.id===doc.id&&workspace===localNamespace())rememberOpenProject(tabStorage(),workspace,doc.id)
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
        const workspace=localNamespace(),trash = readTrash(workspace) ?? []
        const recent = selectOpenProject(list,trash,readOpenProject(tabStorage(),workspace))
        if (recent) replace(await request<Project>('/' + recent.id))
        else if (new URLSearchParams(location.search).get('start') === 'post') {
          replace({...createProject(),pages:[blankPage(assets?.brand ?? undefined)]})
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
    return scheduleAutosave(save)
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
  // Adopt only the receipt for the exact clean revision renamed from Home.
  // Keep the editor's history and selection, and never replace a newer edit.
  const renamed = useCallback((row: Summary) => {
    const doc = current.current
    if (doc !== saved.current || row.id !== doc.id || row.revision !== rev.current + 1) return
    const next = { ...doc, name:row.name, revision:row.revision, updated:row.updated }
    rev.current = row.revision
    stamp.current = {workspace:localNamespace(),updated:row.updated}
    saved.current = next
    editGroup.current = undefined
    H(previous=>[...previous.slice(-39),doc])
    F([])
    update(next)
  }, [])
  const previewOf = useCallback<PreviewLookup>((row, workspace) => {
    const doc = current.current
    // SQLite list timestamps have millisecond precision, PUT receipts can include nanoseconds.
    if (!row.updated || !stamp.current || stamp.current.workspace !== workspace ||
        localNamespace() !== workspace || doc !== saved.current || doc.id !== row.id ||
        doc.name !== row.name || !(row.revision > 0) || rev.current !== row.revision ||
        Date.parse(stamp.current.updated) !== Date.parse(row.updated)) return undefined
    return doc
  }, [])
  // Inline changes still autosave. Group consecutive writes to the same
  // editing session so Undo and Cancel both return to the pre-edit text.
  function edit(patch: Partial<Project>, remember = true, group?: symbol) {
    group ??= activeNumericGesture()
    if (remember && (!group || editGroup.current !== group)) {
      H([...history.slice(-39), p])
      F([])
    }
    editGroup.current = group
    update({ ...p, ...patch, schema: 2 })
    show('Unsaved')
  }
  // A library insertion may target a different saved document. Start its
  // history with the exact unmodified revision, never the previous editor.
  function openWithEdit(base:Project, patch:Pick<Project,'pages'|'imageSources'>) {
    if(current.current!==saved.current)throw Error('Unsaved changes')
    if(current.current.id===base.id){
      if(rev.current!==base.revision||current.current!==p)throw Error('Project changed')
      edit(patch)
      return
    }
    replace(base)
    H([base])
    update({...base,...patch,schema:2})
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
      const restored=history.at(-1)!
      update(restored)
      H(history.slice(0, -1))
      return restored
    }
  }
  const redo = () => {
    editGroup.current = undefined
    if (future.length) {
      H([...history, p])
      const restored=future[0]
      update(restored)
      F(future.slice(1))
      return restored
    }
  }
  return {
    kits,
    p,
    edit,
    cancelEdit,
    openWithEdit,
    undo,
    redo,
    save,
    replace,
    ready,
    status,
    dirty: () => saved.current !== current.current,
    renamed,
    lastRevision: () => rev.current,
    previewOf,
    canUndo: !!history.length,
    canRedo: !!future.length,
  }
}
