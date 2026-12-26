import { useState } from 'react'
import {
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  ClipboardPaste,
  Copy,
  CopyPlus,
  FolderCog,
  FolderPlus,
  FolderMinus,
} from 'lucide-react'
import type { useCanvas } from '../Canvas'
import { distributeLayers, setFolder, layerTitle, type Distribution } from '../layerFolders'
import type { Page } from '../model'
import './layerPanel.css'

type Engine = ReturnType<typeof useCanvas>
export function LayerCommands({ a }: { a: Engine }) {
  const tools = a.layerTools
  const grouped = !!a.item?.l.folderId
  return (
    <div className="pe-commands" role="group" aria-label="Layer actions">
      <button
        type="button"
        title={grouped ? 'Duplicate folder' : 'Duplicate layer'}
        disabled={!a.item}
        onClick={tools.duplicate}
      >
        <CopyPlus />
        Duplicate
      </button>
      <button
        type="button"
        title={grouped ? 'Copy folder' : 'Copy layer'}
        disabled={!a.item}
        onClick={tools.copy}
      >
        <Copy />
        Copy
      </button>
      <button type="button" title="Paste layers" disabled={!tools.hasClipboard} onClick={tools.paste}>
        <ClipboardPaste />
        Paste
      </button>
      <button
        type="button"
        title={grouped ? 'Edit folder' : 'Group layers'}
        onClick={() => tools.editFolder()}
      >
        {grouped ? <FolderCog /> : <FolderPlus />}
        {grouped ? 'Folder' : 'Group'}
      </button>
    </div>
  )
}

export function LayerFolderEditor({
  a,
  page,
  change,
}: {
  a: Engine
  page: Page
  change: (d: Partial<Page>) => void
}) {
  const tools = a.layerTools
  const { folder, ids } = tools.folderDialog!
  const choices = a.scene.items
    .slice()
    .reverse()
    .filter(
      ({ l }) =>
        (!l.folderId || l.folderId === folder) &&
        (l.kind !== 'brand' || page.logo !== 'none' || !!l.folderId),
    )
  const [name, rename] = useState(
    (folder && choices.find(({ l }) => l.folderId === folder)?.l.folderName) || 'New folder',
  )
  const [checked, check] = useState(new Set(ids))
  const [error, warn] = useState('')
  const [spacing, setSpacing] = useState<Distribution>()
  const protectedLayer = choices.some(({ l }) =>
    checked.has(l.id) && (l.hidden || l.locked || (l.kind === 'brand' && page.logo === 'none')),
  )
  const canSpace = checked.size >= 3 && !protectedLayer
  return (
    <form
      className="pe-folder-editor"
      onSubmit={(e) => {
        e.preventDefault()
        try {
          const arranged = spacing && canSpace
            ? { ...page, layers: distributeLayers(page, a.scene, checked, spacing) }
            : page
          const layers = setFolder(arranged, [...checked], name, folder)
          change({ layers })
          a.select(checked.has(a.selection) ? a.selection : [...checked][0])
          tools.closeFolder()
        } catch (err) {
          warn(err instanceof Error ? err.message : 'Could not group these layers.')
        }
      }}
    >
      <label>
        Folder name
        <input
          aria-label="Folder name"
          value={name}
          maxLength={60}
          required
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <div className="pe-row">
        <b>Layers</b>
        <span />
        <small>{checked.size} selected</small>
      </div>
      <div className="pe-folder-choices">
        {choices.map(({ l, raw }) => {
          const title = layerTitle(l, raw) || l.kind
          return (
            <label key={l.id} title={title}>
              <input
                type="checkbox"
                checked={checked.has(l.id)}
                onChange={(e) => {
                  const next = new Set(checked)
                  if (e.target.checked) next.add(l.id)
                  else next.delete(l.id)
                  check(next)
                  setSpacing(undefined)
                  warn('')
                }}
              />
              <span>{title}</span>
              <small>{l.kind}</small>
            </label>
          )
        })}
      </div>
      <div className="pe-spacing" role="group" aria-label="Distribute layers">
        {(['x', 'y'] as const).map((axis) => {
          const Icon = axis === 'x' ? AlignHorizontalSpaceBetween : AlignVerticalSpaceBetween
          return (
            <button
              key={axis}
              type="button"
              className="pe-btn outline"
              aria-label={axis === 'x' ? 'Distribute horizontally' : 'Distribute vertically'}
              aria-pressed={spacing === axis}
              disabled={!canSpace}
              onClick={() => {
                setSpacing(spacing === axis ? undefined : axis)
                warn('')
              }}
            >
              <Icon /> {axis === 'x' ? 'Horizontal' : 'Vertical'}
            </button>
          )
        })}
        <small aria-live="polite">
          {checked.size < 3
            ? 'Group two layers or select three or more to space them evenly.'
            : protectedLayer
              ? 'Show and unlock the selected layers to adjust spacing.'
              : spacing
                ? 'Saving will space the layers evenly ' + (spacing === 'x' ? 'across' : 'down') + ' the page.'
                : 'Choose a direction for equal spacing or keep the current positions.'}
        </small>
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="pe-row">
        {folder && (
          <button type="button" className="pe-btn outline" onClick={() => tools.dissolve(folder)}>
            <FolderMinus />
            Ungroup
          </button>
        )}
        <span />
        <button type="submit" className="pe-btn black" disabled={checked.size < 2 || !name.trim()}>
          {folder ? 'Save folder' : 'Group layers'}
        </button>
      </div>
    </form>
  )
}
