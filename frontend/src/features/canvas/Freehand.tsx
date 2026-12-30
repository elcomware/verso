import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { simplify, type MaskPoint } from '../animation/maskStroke'
import { id } from '../projects/model'
import type { Layer } from '../layers/layers'

export type Pen = { ink: string; size: number; opacity: number }
export function Brushes({
  pen,
  set,
  fr,
  close,
}: {
  pen: Pen
  set: (p: Pen) => void
  fr: boolean
  close: () => void
}) {
  return (
    <div className="canvas-brushes">
      <button type="button" onClick={close}>
        {fr ? 'Sélectionner' : 'Select'}
      </button>
      <label>
        {fr ? 'Couleur' : 'Colour'}
        <input type="color" value={pen.ink} onChange={(e) => set({ ...pen, ink: e.target.value })} />
      </label>
      <label>
        {fr ? 'Épaisseur' : 'Brush size'} · {pen.size}px
        <input
          type="range"
          min="1"
          max="60"
          value={pen.size}
          onChange={(e) => set({ ...pen, size: +e.target.value })}
        />
      </label>
      <label>
        {fr ? 'Opacité' : 'Opacity'} · {Math.round(pen.opacity * 100)}%
        <input
          type="range"
          min="1"
          max="100"
          value={Math.round(pen.opacity * 100)}
          onChange={(e) => set({ ...pen, opacity: +e.target.value / 100 })}
        />
      </label>
    </div>
  )
}

// Pointer samples stay transient until a single pointer-up. Render and export
// use the same bounded line geometry as the inspector and project codecs.
export function Freehand({
  pen,
  w,
  h,
  commit,
  exit,
  fr,
}: {
  pen: Pen
  w: number
  h: number
  commit: (l: Layer) => void
  exit: () => void
  fr: boolean
}) {
  const active = useRef<{ id: number; points: MaskPoint[]; pen: Pen } | undefined>(undefined)
  const [preview, draw] = useState('')
  function cancel() {
    active.current = undefined
    draw('')
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      e.stopPropagation()
      e.preventDefault()
      if (active.current) cancel()
      else exit()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [exit])
  function sample(e: PointerEvent<SVGSVGElement>) {
    const d = active.current
    if (!d || d.id !== e.pointerId) return
    const b = e.currentTarget.getBoundingClientRect()
    const x = Math.max(0, Math.min(w, ((e.clientX - b.x) * w) / b.width))
    const y = Math.max(0, Math.min(h, ((e.clientY - b.y) * h) / b.height))
    const last = d.points.at(-1)
    if (last && Math.hypot(last.x - x, last.y - y) < 0.5) return
    if (d.points.length >= 2048) d.points = d.points.filter((_, i) => i % 2 === 0)
    d.points.push({ x, y })
    draw(d.points.map((p) => p.x + ',' + p.y).join(' '))
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    const d = active.current
    if (!d || d.id !== e.pointerId) return
    sample(e)
    cancel()
    if (d.points.length < 2) return
    const pts = simplify(d.points, 0.8)
    const { size, ink, opacity } = d.pen
    const axes = (values: number[], limit: number) => {
      const lo = Math.min(...values),
        hi = Math.max(...values)
      const span = Math.min(limit, Math.max(limit * 0.01, hi - lo + size))
      return [Math.min(limit - span, Math.max(0, (lo + hi - span) / 2)), span]
    }
    const [x, width] = axes(
        pts.map((p) => p.x),
        w,
      ),
      [y, height] = axes(
        pts.map((p) => p.y),
        h,
      )
    const norm = (n: number) => Math.max(0, Math.min(1, n))
    const points = pts.flatMap((p) => [norm((p.x - x) / width), norm((p.y - y) / height)])
    commit({
      id: id(),
      kind: 'line',
      libraryItem: 'shape.line',
      name: fr ? 'Trait libre' : 'Freehand stroke',
      x: x / w,
      y: y / h,
      w: width / w,
      h: height / h,
      ink,
      opacity,
      pen: { width: size / Math.min(width, height), points },
    })
  }
  return (
    <svg
      className="canvas-pen"
      viewBox={'0 0 ' + w + ' ' + h}
      aria-label={fr ? 'Dessiner' : 'Draw'}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || active.current) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        active.current = { id: e.pointerId, points: [], pen }
        sample(e)
      }}
      onPointerMove={sample}
      onPointerUp={finish}
      onLostPointerCapture={cancel}
      onPointerCancel={cancel}
    >
      <polyline
        points={preview}
        fill="none"
        stroke={pen.ink}
        strokeWidth={pen.size}
        opacity={pen.opacity}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
