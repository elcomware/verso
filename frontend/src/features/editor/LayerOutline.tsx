import { useLayoutEffect, useRef, type DragEvent, type ReactNode } from 'react'
import { ChevronRight, Circle, Eye, EyeOff, Group, Image, LockKeyhole, LockKeyholeOpen, Minus, ScanLine, Shapes, Square, Type } from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import { folderAt, moveBranch, pathOf, type MoveSource } from '../layers/folderTree'
import { layerTitle } from '../layers/layerFolders'
import { stack, update, type Layer } from '../layers/layers'
import type { Page } from '../projects/model'
import type { Item } from '../rendering/scene'
import { GroupHeading } from '../layers/GroupControls'

const icons = { element: Shapes, text: Type, brand: ScanLine, line: Minus, ellipse: Circle, box: Square, image: Image }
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
  done: () => void
}

export function LayerTree({ a, page, change, search, done }: Props) {
  const t = (en: string, fr: string) => a.fr ? fr : en
  const root = useRef<HTMLDivElement>(null)
  const layers = stack(page)
  const query = normal(search)
  const chosen = a.group?.layer.folderId
  const active = chosen ? 'group-' + chosen : 'item-' + a.selection
  const items = a.scene.items.slice().reverse().filter(({ l, raw }) =>
    !(l.kind === 'brand' && page.logo === 'none') &&
    (!query || normal([raw, l.name, l.kind, ...pathOf(l).map(f => f.name)].join(' ')).includes(query)))
  const source = { layer: a.selection, folder: chosen }
  const destinations = new Map<string, string>([['', t('Page root', 'Racine de la page')]])
  for (const l of layers) {
    const path = pathOf(l)
    path.forEach((f, i) => destinations.set(f.id, path.slice(0, i + 1).map(f => f.name).join(' › ')))
  }
  const allowed = a.item ? [...destinations].filter(([key]) => moveBranch(layers, source, key)) : []

  // Keep the chosen row visible without moving the surrounding editor.
  useLayoutEffect(() => {
    const row = root.current?.querySelector<HTMLElement>('[data-outline-path="' + CSS.escape(active) + '"]')
    const scroller = row?.closest('.pe-tree')
    if (!row || !scroller) return
    for (let el = row.parentElement; el && el !== scroller; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement && !el.firstElementChild?.contains(row)) el.open = true
    }
    const at = row.getBoundingClientRect(), view = scroller.getBoundingClientRect()
    if (at.top < view.top) scroller.scrollTop -= view.top - at.top
    else if (at.bottom > view.bottom) scroller.scrollTop += at.bottom - view.bottom
  }, [active, query])

  function move(from: MoveSource, target: string) {
    const next = moveBranch(layers, from, target)
    if (!next) return
    change({ layers: next })
    if (from.folder) a.selectGroup(from.layer, from.folder)
    else a.selectMember(from.layer)
  }

  // Only a local drag of this page revision may supply a source. No path
  // or project content is ever read from a browser's external drag data.
  const drag = useRef<{ layers: Layer[]; source: MoveSource } | undefined>(undefined)
  function begin(event: DragEvent, source: MoveSource) {
    if (query) return event.preventDefault()
    drag.current = { layers, source }
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-verso-layer', 'move')
  }
  function drop(event: DragEvent<HTMLElement>, target: string, commit = false) {
    const draft = drag.current
    if (!draft) return
    event.preventDefault()
    const valid = draft.layers === layers && !!moveBranch(layers, draft.source, target)
    event.dataTransfer.dropEffect = valid ? 'move' : 'none'
    if (commit) {
      drag.current = undefined
      delete event.currentTarget.dataset.moveTarget
      if (valid) move(draft.source, target)
    } else if (valid) event.currentTarget.dataset.moveTarget = 'inside'
  }

  function leaf({ l, raw }: Item) {
    const Icon = icons[l.kind]
    const name = layerTitle(l, raw) || l.kind
    const selected = !a.group && l.id === a.selection
    const lock = (l.locked ? t('Unlock ', 'Déverrouiller ') : t('Lock ', 'Verrouiller ')) + name
    const hide = (l.hidden ? t('Show ', 'Afficher ') : t('Hide ', 'Masquer ')) + name
    return <div key={'item-' + l.id} className={'pe-layer ' + (selected ? 'chosen' : '')}
      draggable={!query && !l.locked} onDragStart={e => begin(e, { layer: l.id })}
      onDragEnd={() => { drag.current = undefined }}>
      <button title={t('Select ', 'Sélectionner ') + name} data-outline-path={'item-' + l.id}
        aria-pressed={selected} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        onFocus={e => { if (!selected && e.currentTarget.matches(':focus-visible')) a.selectMember(l.id) }}
        onClick={e => {
          if ((e.shiftKey || e.ctrlKey || e.metaKey) && a.item && !a.item.l.folderId && !l.folderId && a.selection !== l.id) {
            a.layerTools.editFolder(a.item.l, l.id)
            return
          }
          a.selectMember(l.id)
          done()
        }}>
        {l.photo ? <img src={l.photo} alt="" draggable={false} /> : <Icon />}<span>{name}</span>
      </button>
      <button className="pe-btn" title={lock} aria-label={lock} onClick={() => change(update(page, l, { locked: !l.locked }))}>
        {l.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
      </button>
      <button className="pe-btn" title={hide} aria-label={hide}
        onClick={() => change(update(page, l, { hidden: !l.hidden }))}>{l.hidden ? <EyeOff /> : <Eye />}</button>
    </div>
  }
  function rows(list: Item[], depth = 0): ReactNode {
    return branches(list, depth, !query && !depth).map(({ folder, items, label }) => {
      if (!folder) {
        if (!label || items.length < 2) return items.map(leaf)
        return <details key={'template-' + items[0].l.id} open className="pe-group">
          <summary><ChevronRight /><Group /><span>{label}</span></summary>{items.map(leaf)}
        </details>
      }
      const key = folder.folderId!
      return <details key={key + (query ? ':search' : '')} open className="pe-group pe-folder-heading">
        <summary draggable={!query && !a.layerTools.groupLocked(key)}
          onDragStart={e => begin(e, { layer: folder.id, folder: key })} onDragEnd={() => { drag.current = undefined }}
          onDragOver={e => drop(e, key)} onDrop={e => drop(e, key, true)}
          onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) delete e.currentTarget.dataset.moveTarget }}
          onKeyDown={e => {
            if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
              e.preventDefault()
              e.currentTarget.closest('details')!.open = e.key === 'ArrowRight'
            }
          }}>
          <ChevronRight />
          <GroupHeading a={a} layer={folder} select={() => { a.selectGroup(folder.id, key); done() }} />
        </summary>
        {rows(items, depth + 1)}
      </details>
    })
  }
  return <div ref={root} className="ss-layer-outline" onKeyDown={e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || !e.altKey || e.shiftKey) return
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-outline-path]')
    if (!button || button.dataset.outlinePath !== active || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    a.reorder(e.key === 'ArrowUp' ? 1 : -1)
    requestAnimationFrame(() => button.focus({ preventScroll: true }))
  }}>
    {!items.length && query && <p role="status">{t('No matching layers', 'Aucun calque trouvé')}</p>}
    {rows(items)}
    {allowed.length > 0 && !query && <label className="ss-move-layer">
      {t('Move into', 'Déplacer vers')}
      <select value=":choose" onChange={e => move(source, e.target.value)}>
        <option value=":choose" disabled>{t('Choose a parent', 'Choisir le parent')}</option>
        {allowed.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>}
  </div>
}
