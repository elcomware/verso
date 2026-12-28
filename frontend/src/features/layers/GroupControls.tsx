import { useState } from 'react'
import {
  ArrowDown, ArrowUp, Eye, EyeOff, Columns2, CopyPlus, Group, LayoutGrid, LockKeyhole, LockKeyholeOpen,
  MoveHorizontal, MoveVertical, Rows2, Settings2, Trash2, Ungroup, X, type LucideIcon,
} from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import { groupContents, type GroupLayout } from './layerGroupGeometry'
import type { Layer } from './layers'
import { inFolder, pathOf } from './folderTree'
import { layerTitle } from './layerFolders'
import { Num } from '../../ui/NumberField'

type Engine = ReturnType<typeof useCanvas>

function Action({ title, Icon, run, disabled = false, label }: {
  title: string
  Icon: LucideIcon
  run: () => void
  disabled?: boolean
  label?: string
}) {
  return <button type="button" className="pe-btn" title={title} aria-label={title} disabled={disabled}
    onClick={e => { e.preventDefault(); run() }}><Icon />{label}</button>
}

function Lock({ a, layer, suffix = '' }: { a: Engine; layer: Layer; suffix?: string }) {
  const key = layer.folderId!
  const locked = a.layerTools.groupLocked(key)
  const title = locked ? a.fr ? 'Déverrouiller le groupe' : 'Unlock group'
    : a.fr ? 'Verrouiller le groupe' : 'Lock group'
  return <Action title={title + suffix} Icon={locked ? LockKeyhole : LockKeyholeOpen}
    run={() => a.layerTools.toggleLock(key)} />
}

export function GroupHeading({ a, layer, select }: { a: Engine; layer: Layer; select: () => void }) {
  const name = layer.folderName!
  const members = a.scene.items.filter(it => inFolder(it.l, layer.folderId!))
  const hidden = members.some(it => it.l.hiddenBy === layer.folderId) || members.every(it => it.l.hidden)
  const inherited = hidden && members.every(it => it.l.hiddenBy && it.l.hiddenBy !== layer.folderId)
  const visibility = hidden ? (a.fr ? 'Afficher le groupe ' : 'Show group ') : (a.fr ? 'Masquer le groupe ' : 'Hide group ')
  const title = (a.fr ? 'Sélectionner le groupe ' : 'Select group ') + name
  return <>
    <button type="button" className="pe-group-pick" data-outline-path={'group-' + layer.folderId} title={title} aria-label={title}
      aria-pressed={a.group?.layer.folderId === layer.folderId}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onFocus={e => {
        if (a.group?.layer.folderId !== layer.folderId && e.currentTarget.matches(':focus-visible'))
          a.selectGroup(layer.id, layer.folderId!)
      }}
      onClick={e => { e.preventDefault(); select() }}>
      <Group /><span>{name}</span>
    </button>
    <Action title={visibility + name} Icon={hidden ? EyeOff : Eye} disabled={inherited || a.layerTools.groupLocked(layer.folderId!)}
      run={() => a.layerTools.toggleVisibility(layer.folderId!)} />
    <Lock a={a} layer={layer} suffix={' ' + name} />
    <Action title={(a.fr ? 'Gérer le groupe ' : 'Manage group ') + name} Icon={Settings2}
      run={() => a.layerTools.editFolder(layer)} />
    <Action title={(a.fr ? 'Supprimer le groupe ' : 'Delete group ') + name} Icon={Trash2}
      disabled={a.layerTools.groupLocked(layer.folderId!)} run={() => a.layerTools.deleteGroup(layer.folderId)} />
  </>
}

export function GroupBar({ a, details }: { a: Engine; details: () => void }) {
  const { layer, locked } = a.group!
  return <div className="pe-text-tools pe-image-tools" role="toolbar" aria-label={a.fr ? 'Actions du groupe' : 'Group actions'}>
    <Action title={a.fr ? 'Réglages du groupe' : 'Group settings'} Icon={Group} run={details}
      label={a.fr ? 'Groupe' : 'Group'} />
    <Lock a={a} layer={layer} />
    <Action title={a.fr ? 'Dupliquer le groupe sélectionné' : 'Duplicate selected group'} Icon={CopyPlus} run={a.duplicate} />
    <Action title={a.fr ? 'Dissocier le groupe' : 'Ungroup selection'} Icon={Ungroup}
      disabled={locked} run={() => a.layerTools.dissolve()} />
    <Action title={a.fr ? 'Supprimer le groupe sélectionné' : 'Delete selected group'} Icon={Trash2}
      disabled={locked} run={a.remove} />
  </div>
}

export function GroupInspector({ a, hide }: { a: Engine; hide: () => void }) {
  const group = a.group!
  const { layer, locked, items } = group
  const t = (en: string, fr: string) => a.fr ? fr : en
  const [gap, setGap] = useState(12)
  const [padding, setPadding] = useState(12)
  const [error, warn] = useState(false)
  const [columns, setColumns] = useState(2)
  const [align, setAlign] = useState(0.5)
  const contents = groupContents(group)
  const children = new Map<string, Layer>()
  for (const { l } of items) {
    const child = pathOf(l)[pathOf(layer).length]
    if (child && !children.has(child.id)) children.set(child.id, l)
  }
  const scale = a.pixelWidth / a.scene.w
  const modes: [GroupLayout, string, LucideIcon][] = [
    ['column', t('Stack', 'Pile'), Rows2],
    ['row', t('Row', 'Rangée'), Columns2],
    ['grid', t(columns + ' columns', columns + ' colonnes'), LayoutGrid],
  ]
  return <div className="pe-inspect pe-group-inspector">
    <div className="pe-heading">
      <Group /><b title={layer.folderName}>{layer.folderName}</b><span />
      <Lock a={a} layer={layer} />
      <Action title={t('Close inspector', 'Fermer l’inspecteur')} Icon={X} run={hide} />
    </div>
    {layer.ancestors?.length && <div className="ss-group-path">
      {layer.ancestors.map(parent => <button type="button" key={parent.id}
        onClick={() => a.selectGroup(layer.id, parent.id)}>↑ {parent.name}</button>)}
    </div>}
    <div className="pe-section pe-group-tools">
      <div className="pe-row">
        <strong>{items.length} {t('layers', 'calques')}</strong>
        <span />
        <Action title={t('Edit group', 'Modifier le groupe')} Icon={Settings2}
          run={() => a.layerTools.editFolder()} label={t('Edit', 'Modifier')} />
        <Action title={t('Duplicate selected group', 'Dupliquer le groupe sélectionné')} Icon={CopyPlus} run={a.duplicate} />
        <Action title={t('Delete group', 'Supprimer le groupe')} Icon={Trash2} disabled={locked} run={a.remove} />
      </div>
      {locked && <small>{t('Unlock the group to edit its members.', 'Déverrouillez le groupe pour le modifier.')}</small>}
      <div className="pe-pair">
        <Action title={t('Ungroup', 'Dissocier')} label={t('Ungroup', 'Dissocier')} Icon={Ungroup}
          disabled={locked} run={() => a.layerTools.dissolve()} />
        <div className="pe-row">
          <Action title={t('Lower group', 'Reculer le groupe')} Icon={ArrowDown}
            disabled={locked || a.scene.items[0] === items[0]} run={() => a.reorder(-1)} />
          <Action title={t('Raise group', 'Avancer le groupe')} Icon={ArrowUp}
            disabled={locked || a.scene.items.at(-1) === items.at(-1)} run={() => a.reorder(1)} />
        </div>
      </div>
    </div>
    <fieldset disabled={locked}>
      <div className="pe-section">
        <div className="pe-row"><strong>{t('Position & size', 'Position et taille')}</strong><span /><small>px</small></div>
        <div className="pe-pair">
          <Num text="X" value={group.x * scale} min={0} max={Math.max(0, a.pixelWidth - group.w * scale)}
            change={x => a.placeGroup(x)} />
          <Num text="Y" value={group.y * scale} min={0} max={Math.max(0, a.pixelHeight - group.h * scale)}
            change={y => a.placeGroup(undefined, y)} />
          <Num text={t('Width', 'Largeur')} caption={<MoveHorizontal />} value={group.w * scale}
            min={1} max={a.pixelWidth} change={w => a.resize(w)} />
          <Num text={t('Height', 'Hauteur')} caption={<MoveVertical />} value={group.h * scale}
            min={1} max={a.pixelHeight} change={h => a.resize(undefined, h)} />
        </div>
        <small>{t('Resizing scales all layers together.', 'Les calques conservent leurs proportions.')}</small>
      </div>
      {contents.length > 0 && <div className="pe-section">
        <strong>{t('Arrange contents', 'Répartir le contenu')}</strong>
        <div className="pe-pair">
          <div><small>{t('Gap', 'Espacement')}</small>
            <Num text={t('Gap', 'Espacement')} caption="↔" min={0} max={a.pixelWidth} value={gap}
              change={n => { setGap(n); warn(false) }} /></div>
          <div><small>{t('Padding', 'Marge interne')}</small>
            <Num text={t('Padding', 'Marge interne')} caption="↦" min={0} max={a.pixelWidth} value={padding}
              change={n => { setPadding(n); warn(false) }} /></div>
        </div>
        <div className="pe-pair ss-group-grid">
          <label>{t('Grid columns', 'Colonnes')}
            <select value={columns} onChange={e=>setColumns(Number(e.target.value))}>
              {[2,3,4,5,6].map(c=><option key={c}>{c}</option>)}
            </select>
          </label>
          <label>{t('Cell alignment', 'Alignement')}
            <select value={align} onChange={e=>setAlign(Number(e.target.value))}>
              <option value="0">{t('Start','Début')}</option>
              <option value="0.5">{t('Center','Centré')}</option>
              <option value="1">{t('End','Fin')}</option>
            </select>
          </label>
        </div>
        <div className="pe-group-layouts">
          {modes.map(([mode, name, Icon]) => <Action key={mode} Icon={Icon} label={name} title={name}
            run={() => warn(!a.layoutGroup(mode, gap, padding, columns, align))} />)}
        </div>
        {contents.length < items.length && <small>{t('The back panel stays in place.', 'Le fond reste en place.')}</small>}
        {error && <small role="alert">{t('Enlarge the group or reduce the gap and padding.', 'Agrandissez le groupe ou réduisez les marges et les espaces.')}</small>}
      </div>}
    </fieldset>
    <div className="pe-section">
      <strong>{t('Edit a layer', 'Modifier un calque')}</strong>
      <div className="pe-group-members">
        {[...children].map(([key, l]) => <button type="button" key={'child-' + key}
          onClick={() => a.selectGroup(l.id, key)}>
          <Group /><span>{pathOf(l).find(f => f.id === key)?.name}</span>
        </button>)}
        {items.slice().reverse().map(({ l, raw }) => <button type="button" key={l.id} onClick={() => a.selectMember(l.id)}>
          <span>{layerTitle(l, raw) || l.kind}</span>{l.locked && <LockKeyhole />}
        </button>)}
      </div>
    </div>
  </div>
}
