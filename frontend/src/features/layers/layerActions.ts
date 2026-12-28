import { useEffect, useState } from 'react'
import { captureLayers, pasteLayers, removeLayer, removeGroup, lockGroup, toggleGroupVisibility, ungroup, type LayerClip } from './layerFolders'
import { inFolder, pathOf } from './folderTree'
import { stack } from './layers'
import type { Page } from '../projects/model'
import type { Scene } from '../rendering/scene'

type Options = {
  p: Page
  scene: Scene
  selection: string
  select: (id?: string) => void
  change: (delta: Partial<Page>) => void
  notify: (message: string) => void
  disabled: boolean
  single: boolean
  selectedFolder?: string
  fr: boolean
}

export function useLayerActions({ p, scene, selection, select, change, notify, disabled, single, selectedFolder, fr }: Options) {
  // Local clipboard only, scoped to this mounted editor. No clipboard permissions
  // or persistent copies of users' artwork on a shared device.
  const [clipboard, store] = useState<LayerClip | null>(null)
  const [repeats, increment] = useState(0)
  const [folderDialog, setFolderDialog] = useState<{ folder?: string; ids: string[] } | null>(null)
  useEffect(() => {
    setFolderDialog(null)
    increment(0)
  }, [p.id])
  const layers = stack(p)
  const at = layers.findIndex((l) => l.id === selection)
  const current = layers[at]
  const folder = selectedFolder || current?.folderId
  const whole = !single && folder
  const groupLocked = (key: string) => layers.some(l => inFolder(l, key) && l.locked)
  const lockedFolder = !!whole && groupLocked(whole)
  function toggleLock(key = folder) {
    if (!key) return
    change({ layers: lockGroup(p, key, !groupLocked(key)) })
  }
  function deleteGroup(key = folder) {
    if (!key || groupLocked(key)) return
    change({ layers: removeGroup(p, key) })
    if (current && inFolder(current, key)) select()
  }
  function toggleVisibility(key: string) {
    if (!key || groupLocked(key)) return
    const next = toggleGroupVisibility(p, key)
    if (next.some((l, i) => l !== layers[i])) change({ layers: next })
  }
  function editFolder(layer?: typeof current, extra?: string, wrap = false) {
    const target = wrap ? undefined : layer ? layer.folderId : folder
    const selected = layer ?? current
    setFolderDialog({
      folder: target,
      ids: target
        ? layers.filter((l) => inFolder(l, target)).map((l) => l.id)
        : selected?.folderId
          ? layers.filter(l => inFolder(l, pathOf(selected)[0].id)).map(l => l.id)
          : [selected?.id, extra].filter((v): v is string => !!v),
    })
  }
  function dissolve(key = folder) {
    if (!key || groupLocked(key)) return
    change({ layers: ungroup(p, key) })
    setFolderDialog(null)
  }
  function reorder(delta: number) {
    if (!current || current.locked || lockedFolder) return
    const chosen = (l: typeof current) => whole ? inFolder(l, whole) : l.id === current.id
    const block = layers.filter(chosen)
    const next = layers.filter(l => !chosen(l))
    const edge = layers.indexOf(delta > 0 ? block[block.length - 1] : block[0])
    const spot = layers.slice(0, edge).filter(l => !chosen(l)).length
    next.splice(Math.max(0, Math.min(spot + delta, next.length)), 0, ...block)
    change({ layers: next })
  }
  function copy() {
    if (!current) return
    store(captureLayers(p, scene, current, single, folder))
    increment(0)
    notify(whole ? (fr ? 'Groupe copié' : 'Group copied') : (fr ? 'Calque copié' : 'Layer copied'))
  }
  function insert(clip: LayerClip, repeat: number) {
    try {
      const pasted = pasteLayers(p, clip, repeat)
      change({ layers: pasted.layers })
      select(pasted.selection)
      return true
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cannot paste the selected layers.')
      return false
    }
  }
  function paste() {
    if (clipboard && insert(clipboard, repeats)) increment(repeats + 1)
  }
  function duplicate() {
    if (current) insert(captureLayers(p, scene, current, single, folder), 0)
  }
  function remove() {
    if (!current || current.locked) return
    if (whole) return deleteGroup(whole)
    change({ layers: removeLayer(p, current) })
    select()
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        disabled ||
        e.defaultPrevented ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        document.querySelector('dialog[open]')
      )
        return
      const el = e.target as HTMLElement
      if (el.isContentEditable || el.closest?.('input,textarea,select')) return
      const k = e.key.toLowerCase()
      if (e.shiftKey && k !== 'g') return
      if (k === 'v' && clipboard) paste()
      else if (!current) return
      else if (k === 'd') duplicate()
      else if (k === 'c' && !window.getSelection()?.toString()) copy()
      else if (k === 'g' && e.shiftKey && folder) dissolve()
      else if (k === 'g' && !e.shiftKey) editFolder(undefined, undefined, single && !!folder)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return {
    copy,
    paste,
    duplicate,
    remove,
    reorder,
    hasClipboard: !!clipboard,
    lockedFolder,
    groupLocked,
    toggleLock,
    toggleVisibility,
    deleteGroup,
    folderDialog,
    editFolder,
    dissolve,
    closeFolder: () => setFolderDialog(null),
  }
}
