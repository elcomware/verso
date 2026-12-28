import { useState } from 'react'
import {
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Settings2,
  Group,
  Ungroup,
} from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import { distributeLayers, setFolder, layerTitle, type Distribution } from './layerFolders'
import { id, type Page } from '../projects/model'
import { inFolder, pathOf } from './folderTree'
import { branches } from '../editor/LayerOutline'
export { LayerTree } from '../editor/LayerOutline'
import './layerPanel.css'
export { GroupHeading, GroupInspector, GroupBar } from './GroupControls'

type Engine = ReturnType<typeof useCanvas>
export function LayerCommands({ a }: { a: Engine }) {
  const t = (en: string, fr: string) => a.fr ? fr : en
  const tools = a.layerTools
  const grouped = !!a.group
  const member = !!a.item?.l.folderId
  return (
    <div className="pe-commands" role="group" aria-label={t('Layer actions', 'Actions des calques')}>
      <button
        type="button"
        title={grouped ? t('Duplicate group', 'Dupliquer le groupe') : t('Duplicate layer', 'Dupliquer le calque')}
        disabled={!a.item}
        onClick={tools.duplicate}
      >
        <CopyPlus />
        {t('Duplicate', 'Dupliquer')}
      </button>
      <button
        type="button"
        title={grouped ? t('Copy group', 'Copier le groupe') : t('Copy layer', 'Copier le calque')}
        disabled={!a.item}
        onClick={tools.copy}
      >
        <Copy />
        {t('Copy', 'Copier')}
      </button>
      <button type="button" title={t('Paste layers', 'Coller les calques')} disabled={!tools.hasClipboard} onClick={tools.paste}>
        <ClipboardPaste />
        {t('Paste', 'Coller')}
      </button>
      <button
        type="button"
        title={member ? t('Edit group', 'Modifier le groupe') : t('Group layers', 'Grouper les calques')}
        onClick={() => tools.editFolder()}
      >
        {member ? <Settings2 /> : <Group />}
        {member ? t('Edit', 'Modifier') : t('Group', 'Grouper')}
      </button>
    </div>
  )
}

export function LayerFolderEditor(props: { a: Engine; page: Page; change: (d: Partial<Page>) => void }) {
  return <FolderForm key={props.a.layerTools.folderDialog!.folder || 'new'} {...props} />
}

function FolderForm({
  a,
  page,
  change,
}: {
  a: Engine
  page: Page
  change: (d: Partial<Page>) => void
}) {
  const t = (en: string, fr: string) => a.fr ? fr : en
  const tools = a.layerTools
  const { folder, ids } = tools.folderDialog!
  const path = folder ? pathOf(a.scene.items.find(({ l }) => inFolder(l, folder))!.l) : []
  const depth = folder ? path.findIndex(f => f.id === folder) : 0
  const parent = path[depth - 1]
  const choices = a.scene.items.slice().reverse().filter(({ l }) =>
    (!parent || inFolder(l, parent.id)) && (l.kind !== 'brand' || page.logo !== 'none' || !!l.folderId))
  // Offer complete siblings as one checkbox. Editing a parent's membership
  // cannot detach one leaf from a nested group or mutate its geometry.
  const rows = branches(choices, depth).flatMap(row =>
    folder && row.folder?.folderId === folder ? branches(row.items, depth + 1) : [row])
  const [name, rename] = useState(path[depth]?.name ?? t('New group', 'Nouveau groupe'))
  const [checked, check] = useState(new Set(ids))
  const [error, warn] = useState('')
  const [spacing, setSpacing] = useState<Distribution>()
  const protectedLayer = choices.some(({ l }) =>
    checked.has(l.id) && (l.hidden || l.locked || (l.kind === 'brand' && page.logo === 'none')),
  )
  const locked = !!folder && tools.groupLocked(folder)
  const splitChildren = rows.some(row => row.items.length > 1 && checked.has(row.items[0].l.id))
  const canSpace = checked.size >= 3 && !protectedLayer && !splitChildren
  return (
    <form
      className="pe-folder-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (locked) return
        try {
          const arranged = spacing && canSpace
            ? { ...page, layers: distributeLayers(page, a.scene, checked, spacing) }
            : page
          const key = folder || id()
          const layers = setFolder(arranged, [...checked], name, key)
          change({ layers })
          a.selectGroup(checked.has(a.selection) ? a.selection : [...checked][0], key)
          tools.closeFolder()
        } catch (err) {
          warn(a.fr ? 'Vérifiez les calques, leur disposition et le nom du groupe.' : err instanceof Error ? err.message : 'Could not group these layers.')
        }
      }}
    >
      <label>
        {t('Group name', 'Nom du groupe')}
        <input
          aria-label={t('Group name', 'Nom du groupe')}
          disabled={locked}
          value={name}
          maxLength={60}
          required
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <div className="pe-row">
        <b>{t('Layers', 'Calques')}</b>
        <span />
        <small>{checked.size} {t('selected', 'sélectionnés')}</small>
      </div>
      <div className="pe-folder-choices">
        {rows.map(({ items, folder: child }) => {
          const { l, raw } = items[0]
          const title = child?.folderName || layerTitle(l, raw) || l.kind
          return (
            <label key={l.id} title={title}>
              <input
                type="checkbox"
                disabled={locked || items.some(it => it.l.locked)}
                checked={checked.has(l.id)}
                onChange={(e) => {
                  const next = new Set(checked)
                  for (const item of items) {
                    if (e.target.checked) next.add(item.l.id)
                    else next.delete(item.l.id)
                  }
                  check(next)
                  setSpacing(undefined)
                  warn('')
                }}
              />
              <span>{title}</span>
              <small>{child ? t('Group', 'Groupe') : l.kind}</small>
            </label>
          )
        })}
      </div>
      <div className="pe-spacing" role="group" aria-label={t('Distribute layers', 'Répartir les calques')}>
        {(['x', 'y'] as const).map((axis) => {
          const Icon = axis === 'x' ? AlignHorizontalSpaceBetween : AlignVerticalSpaceBetween
          return (
            <button
              key={axis}
              type="button"
              className="pe-btn outline"
              aria-label={axis === 'x' ? t('Distribute horizontally', 'Répartir horizontalement') : t('Distribute vertically', 'Répartir verticalement')}
              aria-pressed={spacing === axis}
              disabled={!canSpace}
              onClick={() => {
                setSpacing(spacing === axis ? undefined : axis)
                warn('')
              }}
            >
              <Icon /> {axis === 'x' ? t('Horizontal', 'Horizontal') : 'Vertical'}
            </button>
          )
        })}
        <small aria-live="polite">
          {checked.size < 3
            ? t('Group two layers or select three or more to space them evenly.', 'Groupez deux calques ou sélectionnez-en au moins trois pour les répartir.')
            : splitChildren
              ? t('Use Arrange contents to space child groups.', 'Utilisez Répartir le contenu pour espacer les groupes.')
            : protectedLayer
              ? t('Show and unlock the selected layers to adjust spacing.', 'Affichez et déverrouillez les calques pour ajuster l’espacement.')
              : spacing
                ? t('Saving will space the layers evenly ' + (spacing === 'x' ? 'across' : 'down') + ' the page.', 'Les calques seront répartis à intervalles égaux.')
                : t('Choose a direction for equal spacing or keep the current positions.', 'Choisissez un axe ou conservez les positions actuelles.')}
        </small>
      </div>
      {error && <div role="alert">{error}</div>}
      {folder && !parent && <button type="button" className="pe-btn outline" disabled={locked}
        onClick={() => a.layerTools.editFolder(choices.find(({ l }) => inFolder(l, folder))!.l, undefined, true)}>
        <Group />{t('Group with other layers', 'Grouper avec d’autres calques')}
      </button>}
      <div className="pe-row">
        {folder && (
          <button type="button" className="pe-btn outline" disabled={locked} onClick={() => tools.dissolve(folder)}>
            <Ungroup />
            {t('Ungroup', 'Dissocier')}
          </button>
        )}
        <span />
        <button type="submit" className="pe-btn black" disabled={locked || checked.size < (folder && ids.length === 1 ? 1 : 2) || !name.trim()}>
          {folder ? t('Save group', 'Enregistrer') : t('Group layers', 'Grouper les calques')}
        </button>
      </div>
    </form>
  )
}
