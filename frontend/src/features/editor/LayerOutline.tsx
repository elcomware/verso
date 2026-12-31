import {LayerMenu,type MenuTarget} from './LayerMenu'
import { usePolicy } from '../../app/Policy'
import { useLayoutEffect, useMemo, useState, useRef, type DragEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Circle, Ellipsis, Eye, EyeOff, Group, Image, LockKeyhole, LockKeyholeOpen, Minus, ScanLine, Shapes, Square, Type } from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import { folderAt, inFolder, pathOf, withPath, type MoveSource } from '../layers/folderTree'
import { containerPaths, moveContainer, reorderEmpty } from '../layers/containers'
import { layerTitle } from '../layers/layerFolders'
import { stack, update, type Layer } from '../layers/layers'
import type { Page } from '../projects/model'
import type { Item } from '../rendering/scene'
import { GroupHeading } from '../layers/GroupControls'
import { useHints } from './OutlineBar'
import { glyph } from '../../ui/glyph'
import './outlineRows.css'

const icons = { element: Shapes, text: Type, brand: ScanLine, line: Minus, ellipse: Circle, box: Square, image: Image }
const kindNames = {
  element: 'icon vector élément icône', text: 'texte', brand:'logo marque', line:'ligne',
  ellipse:'circle cercle', box:'square rectangle shape forme carré', image:'photo',
}
const templateGroups = new Map([['wordmark','Masthead'], ['label','Masthead'], ['arrow','Footer'], ['footer','Footer']])
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()

type Branch = { folder?: Layer; label?: string; items: Item[] }

// The first visible occurrence places a branch. Its other members can be
// interleaved in the paint stack, which this outline never rewrites.
export function branches(items: Item[], depth: number, templates = false): Branch[] {
  const rows: Branch[] = []
  const groups = new Map<string, Branch>()
  for (const item of items) {
    const { l } = item
    const f = pathOf(l)[depth]
    if (f) {
      let row = groups.get(f.id)
      if (!row) {
        row = { folder: folderAt(l, f.id), items: [] }
        groups.set(f.id, row)
        rows.push(row)
      }
      row.items.push(item)
    } else {
      const label = templates && l.kind === 'text' ? templateGroups.get(l.id) : undefined
      const last = rows.at(-1)
      if (label && last?.label === label) last.items.push(item)
      else rows.push({ label, items: [item] })
    }
  }
  return rows
}

type Props = {
  a: ReturnType<typeof useCanvas>
  page: Page
  change: (patch: Partial<Page>) => void
  search: string
  done: (member?: Layer) => void
  scene?:boolean
}

export function LayerTree({ a, page, change, search, done, scene }: Props) {
  const t = (en: string, fr: string) => a.fr ? fr : en
  const root = useRef<HTMLDivElement>(null)
  const [menu,openMenu]=useState<MenuTarget>()
  const {requireAccess}=usePolicy()
  const { events: { onKeyDown: dismissHint, ...hints }, tooltip } = useHints()
  const layers = stack(page)
  // Keep long, grouped designs scannable on first open. The selected
  // branch is revealed below. Editing a layer never refolds the outline.
  const compactGroups = useRef(layers.length >= 32).current
  const query = normal(search)
  const paths = useMemo(() => containerPaths(page), [page])
  const chosen = a.activeFolder
  const active = chosen ? 'group-' + chosen : 'item-' + a.selection
  const items = a.scene.items.slice().reverse().filter(({ l, raw }) =>
    !(l.kind === 'brand' && page.logo === 'none') &&
    (!query || normal([raw, l.name, l.kind, l.field, l.decoration, kindNames[l.kind], ...pathOf(l).map(f => f.name)].join(' ')).includes(query)))
  // Empty containers have real paths, but no paint order. List them first
  // among siblings, preserving the user's order and the artwork stack.
  const occupied = new Set(items.flatMap(({ l }) => pathOf(l).map(f => f.id)))
  const layouts = new Map(page.containers?.map(c => [c.id, c.layout]))
  const empty = new Map<string, Branch[]>()
  const visible = new Set<string>()
  for (const {id} of page.containers ?? []) {
    const path = paths.get(id)
    if (path && (!query || path.some(f => normal(f.name).includes(query))))
      for (const folder of path) visible.add(folder.id)
  }
  for (const {id} of page.containers ?? []) {
    const path = paths.get(id)
    if (!path || occupied.has(id) || !visible.has(id)) continue
    const parent = path.at(-2)?.id ?? ''
    const row = { folder: withPath({ id:'', kind:'box' }, path), items: [] }
    const children = empty.get(parent)
    if (children) children.push(row)
    else empty.set(parent, [row])
  }
  function children(list: Item[], parent = '') {
    const depth = paths.get(parent)?.length ?? 0
    return [...(empty.get(parent) ?? []), ...branches(list, depth, !query && !parent)]
  }

  const source = useMemo(() => ({ layer: a.selection, folder: chosen }), [a.selection, chosen])
  const moving = !query && (chosen ? paths.has(chosen) : !!a.item)
  const parentPath = chosen ? paths.get(chosen)?.slice(0,-1) ?? [] : a.item ? pathOf(a.item.l) : []
  const parent = parentPath.at(-1)?.id ?? ''
  const siblings = moving ? children(parent ? items.filter(it => inFolder(it.l, parent)) : items, parent) : []
  const index = siblings.findIndex(row => chosen ? row.folder?.folderId === chosen :
    !row.folder && row.items.some(it => it.l.id === a.selection))
  const allowed = useMemo(() => {
    if (!moving) return []
    const destinations = new Map<string, string>([['', a.fr ? 'Racine de la page' : 'Page root']])
    for (const [key, path] of paths) destinations.set(key, path.map(f => f.name).join(' › '))
    return [...destinations].filter(([key]) => moveContainer(page, source, key))
  }, [moving, page, paths, source, a.fr])
  const parents = new Set(allowed.map(([key]) => key))
  const above = parentPath.at(-2)?.id ?? ''
  const into = index > 0 ? siblings.slice(0,index).reverse().find(row =>
    row.folder && parents.has(row.folder.folderId!))?.folder?.folderId : undefined
  const locked = chosen ? a.layerTools.groupLocked(chosen) : a.item?.l.locked
  const block = chosen ? layers.filter(l => inFolder(l, chosen)) : []
  function canReorder(delta: number) {
    if (!chosen) return delta > 0 ? a.z >= 0 && a.z < layers.length - 1 : a.z > 0
    if (!block.length) return !!reorderEmpty(page, chosen, delta)
    const edge = delta > 0 ? -1 : 0
    return block.at(edge) !== layers.at(edge)
  }

  // Keep the chosen row visible without moving the surrounding editor.
  useLayoutEffect(() => {
    const row = root.current?.querySelector<HTMLElement>('[data-outline-path="' + CSS.escape(active) + '"]')
    const scroller = row?.closest('.pe-tree')
    if (!row || !scroller) return
    for (let el = row.parentElement; el && el !== scroller; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement && !el.firstElementChild?.contains(row)) el.open = true
    }
    const at = row.getBoundingClientRect(), view = scroller.getBoundingClientRect()
    const bottom = root.current?.querySelector('.ss-move-layer')?.getBoundingClientRect().top ?? view.bottom
    if (at.top < view.top) scroller.scrollTop -= view.top - at.top
    else if (at.bottom > bottom) scroller.scrollTop += at.bottom - bottom
  }, [active, query, parent, index, a.z, page.id])

  function move(from: MoveSource, target: string) {
    if(!requireAccess('layer.order'))return
    const next = moveContainer(page, from, target)
    if (!next) return
    change(next)
    if (from.folder) a.selectGroup(from.layer, from.folder)
    else a.selectMember(from.layer)
  }

  const moves = [
    ['ArrowUp', ArrowUp, t('Move selection up','Monter la sélection'), canReorder(1), () => a.reorder(1)],
    ['ArrowDown', ArrowDown, t('Move selection down','Descendre la sélection'), canReorder(-1), () => a.reorder(-1)],
    ['ArrowLeft', ArrowLeft, t('Outdent','Diminuer le retrait'), !!parent && parents.has(above), () => move(source, above)],
    ['ArrowRight', ArrowRight, t('Indent','Augmenter le retrait'), !!into, () => move(source, into!)],
  ] as const
  function arrow(key: string, keyboard = false) {
    const action = moves.find(([k]) => k === key)
    if (!action?.[3] || !moving || locked) return
    action[4]()
    // Indenting can remount a row under another parent. Focus its new node.
    if (keyboard) requestAnimationFrame(() =>
      root.current?.querySelector<HTMLButtonElement>('[data-outline-path="' + CSS.escape(active) + '"]')?.focus({preventScroll:true}))
  }

  // Only a local drag of this page revision may supply a source. No path
  // or project content is ever read from a browser's external drag data.
  const drag = useRef<{ layers: Layer[]; containers: Page['containers']; source: MoveSource } | undefined>(undefined)
  function begin(event: DragEvent, source: MoveSource) {
    if (query) return event.preventDefault()
    drag.current = { layers, containers: page.containers, source }
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-verso-layer', 'move')
  }
  function drop(event: DragEvent<HTMLElement>, target: string, commit = false) {
    const draft = drag.current
    if (!draft) return
    event.preventDefault()
    const valid = draft.layers === layers && draft.containers === page.containers && !!moveContainer(page, draft.source, target)
    event.dataTransfer.dropEffect = valid ? 'move' : 'none'
    if (commit) {
      drag.current = undefined
      delete event.currentTarget.dataset.moveTarget
      if (valid) move(draft.source, target)
    } else if (valid) event.currentTarget.dataset.moveTarget = 'inside'
    else delete event.currentTarget.dataset.moveTarget
  }
  function destination(key:string) {
    return {
      onDragOver: (e:DragEvent<HTMLElement>) => drop(e, key),
      onDrop: (e:DragEvent<HTMLElement>) => drop(e, key, true),
      onDragLeave: (e:DragEvent<HTMLElement>) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          delete e.currentTarget.dataset.moveTarget
      },
    }
  }

  function leaf({ l, raw }: Item) {
    const name = layerTitle(l, raw) || l.kind
    const layerName = l.name?.trim()
    const namedText = l.kind === 'text' && layerName && layerName !== name ? layerName : undefined
    const placeholder=scene && l.kind==='text'&&!raw?.trim()
    const selected = !chosen && (l.id === a.selection || a.multi.some(it=>it.l.id===l.id))
    const actions=(x:number,y:number,rename=false)=>{
      a.selectMember(l.id)
      openMenu({id:l.id,name,x,y,rename})
    }
    const lock = (l.locked ? t('Unlock ', 'Déverrouiller ') : t('Lock ', 'Verrouiller ')) + name
    const hide = (l.hidden ? t('Show ', 'Afficher ') : t('Hide ', 'Masquer ')) + name
    return <div key={'item-' + l.id} className={'pe-layer ' + (selected ? 'chosen' : '')}
      onContextMenu={e=>{e.preventDefault();actions(e.clientX,e.clientY)}}
      onKeyDown={e=>{
        if(e.key!=='ContextMenu'&&!(e.key==='F10'&&e.shiftKey)&&e.key!=='F2')return
        e.preventDefault()
        const r=e.currentTarget.getBoundingClientRect()
        actions(r.right-10,r.top,e.key==='F2'&&!l.locked)
      }}
      draggable={!query && !l.locked} onDragStart={e => begin(e, { layer: l.id })}
      onDragEnd={() => { drag.current = undefined }}>
      <button type="button" title={t('Select ', 'Sélectionner ') + name} data-outline-path={'item-' + l.id}
        data-hint={namedText ? namedText + ' · ' + (name.length > 72 ? name.slice(0, 71) + '…' : name) : undefined}
        aria-description={placeholder?t('Empty text layer','Calque de texte vide'):namedText}
        aria-pressed={selected} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
        onMouseDown={e=>{if((e.ctrlKey||e.metaKey)&&a.extend)e.preventDefault()}}
        onFocus={e => { if (!selected && e.currentTarget.matches(':focus-visible')) a.selectMember(l.id) }}
        onClick={e => {
          if((e.ctrlKey||e.metaKey)&&a.extend){
            a.extend(l.id,e.shiftKey)
            return
          }
          if ((e.shiftKey || e.ctrlKey || e.metaKey) && a.item && !chosen && a.selection !== l.id && a.item.l.folderId === l.folderId) {
            a.layerTools.groupPair(a.selection, l.id)
            return
          }
          a.selectMember(l.id)
          done(l)
        }}>
        {l.photo ? <img src={l.photo} alt="" draggable={false} /> : glyph(icons[l.kind])}<span>{name}</span>
        {placeholder&&<small aria-hidden="true" className="pm-placeholder">{t('Empty','Vide')}</small>}
      </button>
      {selected&&!a.multiple&&<button type="button" className="pe-btn layer-menu-button" aria-haspopup="dialog"
        aria-label={t('Layer actions','Actions du calque')} onClick={e=>{
          const rect=e.currentTarget.getBoundingClientRect()
          actions(rect.right,rect.bottom)
        }}>{glyph(Ellipsis)}</button>}
      <button type="button" className="pe-btn" data-access="layer.lock" title={lock} aria-label={lock} onClick={() => change(update(page, l, { locked: !l.locked }))}>
        {glyph(l.locked ? LockKeyhole : LockKeyholeOpen)}
      </button>
      <button type="button" className="pe-btn" data-access="layer.visibility" title={hide} aria-label={hide}
        onClick={() => change(update(page, l, { hidden: !l.hidden }))}>{glyph(l.hidden ? EyeOff : Eye)}</button>
    </div>
  }
  function rows(list: Item[], parent = ''): ReactNode {
    return children(list, parent).map(({ folder, items, label }) => {
      if (!folder) {
        if (!label || items.length < 2) return items.map(leaf)
        return <details key={'template-' + items[0].l.id} open className="pe-group">
          <summary title={t('Expand or collapse ', 'Développer ou réduire ') + label}>
            {glyph(ChevronRight)}{glyph(Group)}<span>{label}</span>
          </summary>{items.map(leaf)}
        </details>
      }
      const key = folder.folderId!
      return <details key={key + (query ? ':search' : '')} open={!compactGroups || !!query} className="pe-group pe-folder-heading">
        <summary title={t('Expand or collapse ', 'Développer ou réduire ') + folder.folderName}
          draggable={!query && !a.layerTools.groupLocked(key)}
          onDragStart={e => begin(e, { layer: folder.id, folder: key })} onDragEnd={() => { drag.current = undefined }}
          {...destination(key)}
          onKeyDown={e => {
            if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
              e.preventDefault()
              e.currentTarget.closest('details')!.open = e.key === 'ArrowRight'
            }
          }}>
          {glyph(ChevronRight)}
          <GroupHeading a={a} layer={folder} layout={layouts.get(key)} select={() => { a.selectGroup(folder.id, key); done() }} />
        </summary>
        {rows(items, key)}
        {!items.length && !empty.has(key) && !query &&
          <div className="ss-layer-drop" {...destination(key)}>{t('Drop layers here','Déposez les calques ici')}</div>}
      </details>
    })
  }
  return <div ref={root} className="ss-layer-outline" {...hints} onWheel={dismissHint} onKeyDown={e => {
    dismissHint()
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || !e.altKey || e.shiftKey) return
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-outline-path]')
    if (!button || button.dataset.outlinePath !== active || !moves.some(([key]) => key === e.key)) return
    e.preventDefault()
    e.stopPropagation()
    arrow(e.key, true)
  }}>
    {tooltip}
    {!items.length && !empty.size && query && <p role="status">{t('No matching layers', 'Aucun calque trouvé')}</p>}
    {rows(items)}
    {menu&&a.item?.l.id===menu.id&&!chosen&&<LayerMenu a={a} page={page} change={change}
      target={menu} close={()=>openMenu(undefined)}/>}
    {moving && !a.multiple && <div className="ss-move-layer" role="group" aria-label={t('Move selection','Déplacer la sélection')}>
      {moves.map(([key,Icon,title,enabled]) => <button type="button" key={key} disabled={locked || !enabled}
        data-access="layer.order" aria-label={title} aria-keyshortcuts={'Alt+' + key} onClick={() => arrow(key)}
        title={title + ' · Alt+' + ({ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→'})[key]}>
        {glyph(Icon)}
      </button>)}
      <select data-access="action.editor.move_into" aria-label={t('Move into','Déplacer vers')} title={t('Choose a parent', 'Choisir le parent')}
        disabled={!allowed.length} value=":choose" onChange={e => move(source, e.target.value)}>
        <option value=":choose" disabled>{t('Move into','Déplacer vers')}</option>
        {allowed.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>}
  </div>
}
