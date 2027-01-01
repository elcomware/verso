import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  GripHorizontal,
  GripVertical,
  ChevronsRight,
  ChevronsLeft,
  MoveHorizontal,
  MoveVertical,
} from 'lucide-react'
import { stageIcons } from './posterChrome'
import { useLayoutKey, useLayoutValue } from './workspaceLayout'
import { restorePlacement, type Placement } from './stagePlacement'
import { useHints } from './OutlineBar'

type Point = { x: number; y: number }
type Drag = { id: number; start: Point; origin: Point; target?: Point }
const snap = 20

function restore(preference: string): Point | null {
  try {
    const p = JSON.parse(localStorage.getItem(preference) || 'null')
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) return { x: p.x, y: p.y }
  } catch {
    /* A disposable profile may not allow preferences. */
  }
  return null
}

// Only the handle moves the palette. Authoring gestures, the document and its
// undo history never receive move events or contain the workspace preference.
export function StageDock({ children, fr, defaultIcons=false }: { children: ReactNode; fr?: boolean; defaultIcons?:boolean }) {
  const { events, tooltip } = useHints()
  const preference = useLayoutKey('mode-palette')
  const [position, setPosition] = useState(() => restore(preference))
  const [edge, setEdge] = useLayoutValue('toolbar-edge', restorePlacement)
  const [maximised, maximise] = useLayoutValue('toolbar-maximised', (v) => v === 'true')
  const [reduced, minimise] = useLayoutValue('toolbar-minimised', (v) => v === 'true')
  const menu = useRef<HTMLDialogElement>(null)
  const t = (en: string, french: string) => (fr ? french : en)
  const [labelPreference, setLabelPreference] = useState<string|null>(() => {
    try { return localStorage.getItem(preference + '-labels') }
    catch { return null }
  })
  const icons=stageIcons(labelPreference,defaultIcons)
  function toggleLabels() {
    const next=icons?'visible':'hidden'
    setLabelPreference(next)
    try { localStorage.setItem(preference + '-labels', next) }
    catch { /* in-memory preference */ }
  }
  function resetLabels() {
    setLabelPreference(null)
    try { localStorage.removeItem(preference + '-labels') }
    catch { /* in-memory preference */ }
  }
  const [horizontal, setHorizontal] = useState(() => {
    try {
      return localStorage.getItem(preference + '-axis') === 'row'
    } catch {
      return false
    }
  })
  function turn() {
    setHorizontal(!horizontal)
    try {
      localStorage.setItem(preference + '-axis', horizontal ? 'column' : 'row')
    } catch {
      /* in-memory preference */
    }
  }
  const palette = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const suppress = useRef(false)
  const bounds = useRef({ top: 42, right: 0, bottom: 0 })

  function draw(target: Point) {
    const el = palette.current!
    const { top, right, bottom } = bounds.current
    const x = Math.max(6, Math.min(right, Math.round(target.x)))
    const y = Math.max(top + 5, Math.min(bottom, Math.round(target.y)))
    el.style.setProperty('--dock-x', x + 'px')
    el.style.setProperty('--dock-y', y + 'px')
    return { x, y }
  }
  useLayoutEffect(() => {
    const el = palette.current!
    const workspace = el.closest<HTMLElement>('.sv-workspace')!
    const head = workspace.querySelector<HTMLElement>('.pe-head,.ar-top')!
    const size = () => {
      const top = head.offsetHeight
      // The dock and ribbon share a row in the wide visual editors.
      workspace.style.setProperty('--stage-inline-size', el.offsetWidth + 'px')
      el.style.setProperty('--dock-top', top + 'px')
      bounds.current = {
        top,
        right: window.innerWidth - el.offsetWidth - 6,
        bottom: window.innerHeight - el.offsetHeight - 6,
      }
      if (drag.current?.target) draw(drag.current.target)
      else if (position) draw(position)
    }
    size()
    const observer = new ResizeObserver(size)
    observer.observe(head)
    observer.observe(el)
    window.addEventListener('resize', size)
    return () => {
      observer.disconnect()
      workspace.style.removeProperty('--stage-inline-size')
      window.removeEventListener('resize', size)
    }
  }, [position, horizontal])

  function save(next: Point | null, placement: Placement = 'free') {
    maximise(false)
    setEdge(placement)
    setPosition(next)
    try {
      if (next) localStorage.setItem(preference, JSON.stringify(next))
      else localStorage.removeItem(preference)
    } catch {
      /* Keep the current view usable with storage disabled. */
    }
  }
  function finish(commit: boolean) {
    const el = palette.current!
    const target = drag.current?.target
    drag.current = null
    delete el.dataset.moving
    delete el.dataset.snap
    if (target && commit) {
      if (target.x <= snap) save(null)
      else if (target.x >= bounds.current.right - snap) save(null, 'right')
      else if (target.y <= bounds.current.top + snap) save(null, 'top')
      else if (target.y >= bounds.current.bottom - snap) save(null, 'bottom')
      else save(draw(target))
    } else if (position) draw(position)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y
    if (!d.target && Math.hypot(dx, dy) < 4) return
    const el = palette.current!
    if (!d.target) {
      el.dataset.moving = 'true'
      // The rail is now only as tall as its tools. A one-event drag can
      // finish before ResizeObserver delivers the new dimensions.
      bounds.current.bottom = window.innerHeight - el.offsetHeight - 6
      bounds.current.right = window.innerWidth - el.offsetWidth - 6
      suppress.current = true
    }
    d.target = { x: d.origin.x + dx, y: d.origin.y + dy }
    el.dataset.snap = String(d.target.x <= snap || d.target.x >= bounds.current.right - snap ||
      d.target.y <= bounds.current.top + snap || d.target.y >= bounds.current.bottom - snap)
    draw(d.target)
  }
  function keys(e: KeyboardEvent<HTMLButtonElement>) {
    const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!dx && !dy && e.key !== 'Home' && e.key !== 'End' && e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    if (drag.current) {
      finish(false)
      return
    }
    if (!dx && !dy) {
      save(null, e.key === 'End' ? 'right' : 'free')
      return
    }
    const rect = palette.current!.getBoundingClientRect()
    const step = e.shiftKey ? 64 : 16
    const target = { x: (position || edge === 'right' ? rect.x : 80) + dx * step, y: rect.y + dy * step }
    save(position ? draw(target) : target)
  }

  const action = t('Toolbar layout', 'Disposition des outils')
  const tip = fr
    ? 'Glisser ou déplacer avec les flèches. Origine pour ancrer à gauche, Fin à droite.'
    : 'Drag or use arrow keys to move. Home docks left, End docks right.'
  const axis = horizontal
    ? fr
      ? 'Passer à la verticale'
      : 'Arrange vertically'
    : fr
      ? 'Passer à l’horizontale'
      : 'Arrange horizontally'
  const labels = icons
    ? fr
      ? 'Afficher les libellés'
      : 'Show tool labels'
    : fr
      ? 'Masquer les libellés'
      : 'Hide tool labels'
  function layout(command: string) {
    menu.current?.close()
    const r = palette.current!.getBoundingClientRect()
    maximise(command === 'max')
    minimise(command === 'min')
    if (command === 'row' || command === 'column') {
      if (horizontal !== (command === 'row')) turn()
      save(position ?? { x: Math.max(24, r.x), y: Math.max(bounds.current.top + 12, r.y) })
    } else if (command === 'top' || command === 'bottom' || command === 'right') save(null, command)
    else if (command === 'left') save(null)
    else if (command === 'reset') {
      save(null)
      if (horizontal) turn()
      resetLabels()
      window.dispatchEvent(new Event('verso:reset-layout'))
    }
  }
  const commands = [
    ['left', 'Dock left', 'Ancrer à gauche'],
    ['right', 'Dock right', 'Ancrer à droite'],
    ['top', 'Dock top', 'Ancrer en haut'],
    ['bottom', 'Dock bottom', 'Ancrer en bas'],
    ['row', 'Float horizontally', 'Flotter horizontalement'],
    ['column', 'Float vertically', 'Flotter verticalement'],
    reduced || maximised
      ? ['restore', 'Restore toolbar', 'Restaurer la barre']
      : ['min', 'Minimise toolbar', 'Réduire la barre'],
    ...(maximised ? [] : [['max', 'Maximise toolbar', 'Agrandir la barre']]),
    ['reset', 'Reset workspace', 'Réinitialiser l’espace de travail'],
  ]
  return (
    <>
      <div
        {...events}
        data-maximised={maximised}
        data-reduced={reduced}
        data-edge={maximised ? 'top' : edge}
        data-icons={icons && !maximised}
        data-axis={maximised || edge === 'top' || edge === 'bottom' || (position && horizontal) ? 'row' : 'column'}
        ref={palette}
        className="sv-stage"
        data-dock={maximised || position || edge === 'top' || edge === 'bottom' ? 'float' : edge === 'right' ? 'right' : 'left'}
      >
        <button
          type="button"
          className="sv-grab"
          aria-label={action}
          aria-haspopup="dialog"
          aria-description={tip}
          title={action}
          onKeyDown={keys}
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary || drag.current) return
            suppress.current = false
            const { x, y } = palette.current!.getBoundingClientRect()
            e.currentTarget.setPointerCapture(e.pointerId)
            e.currentTarget.focus({ preventScroll: true })
            drag.current = { id: e.pointerId, start: { x: e.clientX, y: e.clientY }, origin: { x, y } }
          }}
          onPointerMove={move}
          onPointerUp={(e) => {
            if (drag.current?.id === e.pointerId) finish(true)
          }}
          onLostPointerCapture={(e) => {
            if (drag.current?.id === e.pointerId) finish(false)
          }}
          onClick={(e) => {
            if (e.detail && suppress.current) return
            menu.current?.showModal()
          }}
        >
          {position && horizontal ? <GripVertical aria-hidden /> : <GripHorizontal aria-hidden />}
        </button>
        {children}
        {position && (
          <button className="sv-turn" type="button" title={axis} aria-label={axis} onClick={turn}>
            {horizontal ? (
              <MoveVertical size={16} aria-hidden />
            ) : (
              <MoveHorizontal size={16} aria-hidden />
            )}
          </button>
        )}
        <button
          type="button"
          className="sv-labels"
          aria-label={labels}
          title={labels}
          onClick={toggleLabels}
        >
          {icons ? <ChevronsRight size={16} aria-hidden /> : <ChevronsLeft size={16} aria-hidden />}
        </button>
        {tooltip}
      </div>
      <dialog
        className="sv-panel-options sv-layout-menu"
        ref={menu}
        aria-label={t('Toolbar layout', 'Disposition des outils')}
        onClick={(e) => {
          if (e.target === e.currentTarget) menu.current?.close()
        }}
      >
        <div>
          <header>
            {t('Toolbar layout', 'Disposition des outils')}
            <button
              type="button"
              aria-label={t('Close', 'Fermer')}
              onClick={() => menu.current?.close()}
            >
              ×
            </button>
          </header>
          {commands.map(([id, en, french]) => (
            <button key={id} type="button" data-layout-command={id} onClick={() => layout(id)}>
              {t(en, french)}
            </button>
          ))}
        </div>
      </dialog>
    </>
  )
}
