import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Move, PanelLeft, PanelRight, PanelsTopLeft, RotateCcw, X } from 'lucide-react'
import { useLayoutValue, useLayoutReset } from './workspaceLayout'
import './panelDock.css'

type Role = 'inspector' | 'outline'
type Edge = 'left' | 'right'
type Point = { x: number; y: number }
type Position = Edge | Point
type Layout = Record<Role, Position>

const defaults: Layout = { outline: 'left', inspector: 'right' }
function valid(p: Position) {
  return p === 'left' || p === 'right' || (p && Number.isFinite(p.x) && Number.isFinite(p.y))
}
function restore(raw: string): Layout {
  try {
    const s = JSON.parse(raw || 'null')
    if (s && valid(s.outline) && valid(s.inspector) && s.outline !== s.inspector) return s
  } catch {
    /* Optional preference. */
  }
  return defaults
}
export function usePosition(role: Role) {
  return useLayoutValue('positions', restore)[0][role]
}
function panelState(raw: string) {
  try {
    const v = JSON.parse(raw)
    if (['normal', 'min', 'max'].includes(v.mode) && Number.isFinite(v.height))
      return { mode: String(v.mode), height: Number(v.height) }
  } catch {
    /* Use automatic height. */
  }
  return { mode: 'normal', height: 0 }
}

type Drag = { id: number; x: number; y: number; origin: Point; start: Position; target?: Position }
type Props = {
  role: Role
  fr: boolean
  grip: RefObject<HTMLDivElement | null>
  size: number
  change: (size: number) => void
  resetWidth: () => void
}
const panelSelectors = {
  inspector: '[data-editor-panel=inspector],.sv-inspector,.pe-inspect,.pm-options,#wr-properties',
  outline: '[data-editor-panel=outline],.pe-layers,.pm-bin,.wr-outline',
}
const titleHeight = 18

// Keep the original mounted panel, selection, undo history and scroll state.
// Only coordinates and the docked grid column change during a move.
export function PanelDock({ role, fr, grip, size, change, resetWidth }: Props) {
  const other = role === 'outline' ? 'inspector' : 'outline'
  const [layout, save] = useLayoutValue('positions', restore)
  const position = layout[role]
  const [state, update] = useLayoutValue(role + '-state', panelState)
  const corner = useRef<HTMLDivElement>(null)
  const resize = useRef<{
    id: number
    x: number
    y: number
    w: number
    h: number
    before: number
  } | null>(null)
  useLayoutReset(() => {
    save(defaults)
    update(panelState(''))
    choose(false)
  })
  const [moving, move] = useState<Point>()
  const handle = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDialogElement>(null)
  const drag = useRef<Drag | null>(null)
  const suppress = useRef(false)
  const [choices, choose] = useState(false)
  const t = (en: string, f: string) => (fr ? f : en)
  const title =
    role === 'outline'
      ? t('Move pages and layers', 'Déplacer les pages et les calques')
      : t('Move inspector', 'Déplacer les propriétés')
  function set(at: Position) {
    update({ ...state, mode: 'normal' })
    const next = { ...layout, [role]: at }
    if (at === next[other]) next[other] = at === 'left' ? 'right' : 'left'
    save(next)
    choose(false)
  }
  useLayoutEffect(() => {
    const button = handle.current!,
      work = button.parentElement!
    const selector = ':scope > :is(' + panelSelectors[role] + ')'
    let members: HTMLElement[] = []
    const target = moving ?? (state.mode === 'max' ? { x: 5, y: 5 } : position)
    const dock = typeof target === 'string' ? target : 'float'
    const front = () => {
      work.dataset.front = role
    }
    const place = () => {
      const full = state.mode === 'max' && !moving
      const width = full ? Math.max(180, work.clientWidth - 12) : size
      const available = Math.max(work.clientHeight - 14, 120)
      const height = full
        ? available
        : Math.min(
            available,
            Math.max(160, state.height || Math.max(330, Math.round(work.clientHeight * 0.78))),
          )
      const x =
        typeof target === 'string'
          ? 0
          : Math.min(Math.max(target.x, 5), Math.max(5, work.clientWidth - width - 6))
      const y =
        typeof target === 'string'
          ? 0
          : Math.min(Math.max(target.y, 5), Math.max(5, work.clientHeight - height - 6))
      for (const node of members) {
        node.dataset.panelMode = moving ? 'normal' : state.mode
        node.dataset.panelSlot = dock
        node.dataset.dockRole = role
        node.style.setProperty('--panel-width', width + 'px')
        node.style.setProperty('--panel-x', x + 'px')
        node.style.setProperty('--panel-y', y + 'px')
        node.style.setProperty('--panel-height', height + 'px')
      }
    }
    function detach() {
      for (const node of members) {
        node.removeEventListener('pointerdown', front, true)
        node.removeEventListener('focusin', front)
        delete node.dataset.panelMode
        delete node.dataset.panelSlot
        delete node.dataset.dockRole
        for (const key of ['width', 'height', 'x', 'y']) node.style.removeProperty('--panel-' + key)
      }
      members = []
    }
    // The selection or a lazy stage can replace an inspector after the dock mounts.
    function attach() {
      const panel = work.querySelector<HTMLElement>(selector)
      if (members.length && members[1] === panel && members[2] === grip.current &&
        members[3] === corner.current) return
      detach()
      if (!panel || !grip.current || !corner.current) return
      members = [button, panel, grip.current, corner.current]
      for (const node of members) {
        node.addEventListener('pointerdown', front, true)
        node.addEventListener('focusin', front)
      }
      place()
    }
    attach()
    const watch = new ResizeObserver(place)
    watch.observe(work)
    const children = new MutationObserver(attach)
    children.observe(work, { childList: true })
    return () => {
      children.disconnect()
      watch.disconnect()
      detach()
    }
  }, [role, grip, size, position, moving, state])
  function point() {
    const el = handle.current!
    const work=el.parentElement!
    // Inline docking handles can occupy an edge of the panel. The drag
    // origin is the panel, not the narrow handle's local offset.
    const docked=el.dataset.panelMode==='normal'&&(el.dataset.panelSlot==='left'||el.dataset.panelSlot==='right')&&el.getBoundingClientRect().width<40
    const panel=docked?work.querySelector<HTMLElement>(':scope > :is('+panelSelectors[role]+')'):null
    const b = (panel??el).getBoundingClientRect(),
      root = work.getBoundingClientRect()
    return { x: b.left - root.left, y: b.top - root.top }
  }
  function end(commit: boolean) {
    const d = drag.current
    drag.current = null
    move(undefined)
    if (!d) return
    const node = handle.current!
    if (node.hasPointerCapture(d.id)) node.releasePointerCapture(d.id)
    delete node.dataset.snap
    if (commit && d.target) set(d.target)
  }
  useLayoutEffect(() => {
    const cancel = (e: KeyboardEvent) => {
      if (drag.current && e.key === 'Escape') {
        e.stopPropagation()
        end(false)
      }
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [])
  useLayoutEffect(() => {
    const el = menu.current
    if (!el || !choices) return
    el.showModal()
    const b = handle.current!.getBoundingClientRect()
    el.style.left =
      Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, b.left + (b.width - el.offsetWidth) / 2)) +
      'px'
    el.style.top = Math.max(8, Math.min(innerHeight - el.offsetHeight - 8, b.bottom + 4)) + 'px'
    return () => el.close()
  }, [choices])
  return (
    <>
      <button
        type="button"
        ref={handle}
        className="sv-panel-handle"
        aria-label={title}
        title={title + t(' · Drag or click for options', ' · Glisser ou cliquer pour les options')}
        aria-haspopup="dialog"
        aria-expanded={choices}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          e.stopPropagation()
          suppress.current = false
          drag.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            origin: point(),
            start: position,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (d?.id !== e.pointerId) return
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y
          if (!d.target && Math.hypot(dx, dy) < 4) return
          const b = e.currentTarget.parentElement!.getBoundingClientRect()
          const p = { x: d.origin.x + dx, y: d.origin.y + dy }
          const snap = e.clientX < b.left + 36 ? 'left' : e.clientX > b.right - 36 ? 'right' : ''
          e.currentTarget.dataset.snap = snap
          d.target = snap || p
          suppress.current = true
          move(p)
        }}
        onPointerUp={(e) => {
          if (e.pointerId === drag.current?.id) end(true)
        }}
        onPointerCancel={() => end(false)}
        onLostPointerCapture={() => end(false)}
        onKeyDown={(e) => {
          if (e.key === 'Home') {
            e.preventDefault()
            save(defaults)
            return
          }
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
          e.preventDefault()
          e.stopPropagation()
          const p = point(),
            step = e.shiftKey ? 60 : 16
          if (e.key === 'ArrowLeft') p.x -= step
          if (e.key === 'ArrowRight') p.x += step
          if (e.key === 'ArrowUp') p.y -= step
          if (e.key === 'ArrowDown') p.y += step
          set(p)
        }}
        onClick={(e) => {
          if (!suppress.current || e.detail === 0) choose(true)
          suppress.current = false
        }}
      >
        <Move size={14} aria-hidden />
      </button>
      <div
        ref={corner}
        className="sv-panel-corner"
        role="separator"
        tabIndex={0}
        aria-label={t('Resize floating panel', 'Redimensionner le panneau flottant')}
        aria-valuenow={size}
        aria-orientation="vertical"
        onKeyDown={(e) => {
          if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key)) return
          e.stopPropagation()
          e.preventDefault()
          const step = e.shiftKey ? 40 : 12
          if (e.key === 'Enter') {
            resetWidth()
            update(panelState(''))
            return
          }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
            change(size + (e.key === 'ArrowLeft' ? -step : step))
          else
            update({
              ...state,
              height: Math.max(
                160,
                Math.min(
                  innerHeight,
                  parseFloat(e.currentTarget.style.getPropertyValue('--panel-height')) +
                    (e.key === 'ArrowUp' ? -step : step),
                ),
              ),
            })
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          resize.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            w: size,
            h: parseFloat(e.currentTarget.style.getPropertyValue('--panel-height')),
            before: state.height,
          }
        }}
        onPointerMove={(e) => {
          const d = resize.current
          if (d?.id !== e.pointerId) return
          change(d.w + e.clientX - d.x)
          update({ ...state, height: Math.min(innerHeight, Math.max(160, d.h + e.clientY - d.y)) })
        }}
        onPointerUp={() => {
          resize.current = null
        }}
        onLostPointerCapture={() => {
          const d = resize.current
          if (d) {
            change(d.w)
            update({ ...state, height: d.before })
            resize.current = null
          }
        }}
      />
      {choices && (
        <dialog
          ref={menu}
          className="sv-panel-options"
          aria-label={title}
          onCancel={(e) => {
            e.preventDefault()
            e.stopPropagation()
            choose(false)
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) choose(false)
          }}
        >
          <div>
            <header>
              {title}
              <button type="button" aria-label={t('Close', 'Fermer')} onClick={() => choose(false)}>
                <X />
              </button>
            </header>
            {state.mode !== 'normal' && (
              <button
                type="button"
                onClick={() => {
                  update({ ...state, mode: 'normal' })
                  choose(false)
                }}
              >
                {t('Restore panel', 'Restaurer le panneau')}
              </button>
            )}
            {state.mode !== 'min' && (
              <button
                type="button"
                onClick={() => {
                  update({ ...state, mode: 'min' })
                  choose(false)
                }}
              >
                {t('Minimise panel', 'Réduire le panneau')}
              </button>
            )}
            {state.mode !== 'max' && (
              <button
                type="button"
                onClick={() => {
                  update({ ...state, mode: 'max' })
                  choose(false)
                }}
              >
                {t('Maximise panel', 'Agrandir le panneau')}
              </button>
            )}
            <button type="button" aria-pressed={position === 'left'} onClick={() => set('left')}>
              <PanelLeft />
              {t('Dock left', 'Ancrer à gauche')}
            </button>
            <button type="button" aria-pressed={position === 'right'} onClick={() => set('right')}>
              <PanelRight />
              {t('Dock right', 'Ancrer à droite')}
            </button>
            <button
              type="button"
              aria-pressed={typeof position !== 'string'}
              onClick={() => set({ x: position === 'right' ? point().x - 65 : 65, y: 35 })}
            >
              <PanelsTopLeft />
              {t('Float panel', 'Panneau flottant')}
            </button>
            <button
              type="button"
              onClick={() => {
                save(defaults)
                update(panelState(''))
                choose(false)
              }}
            >
              <RotateCcw />
              {t('Reset panel positions', 'Réinitialiser les positions')}
            </button>
          </div>
        </dialog>
      )}
    </>
  )
}
