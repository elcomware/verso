import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { simplify, type MaskPoint } from '../animation/maskStroke'
import { id } from '../projects/model'
import type { Layer } from '../layers/layers'

import { ChevronDown, ChevronUp, Layers3, X } from 'lucide-react'
import { presets, pressureWidth, smoothStroke, type Pen } from './brush'
import './brush.css'

const colours = [
  '#f4eddb',
  '#c69b71',
  '#b63d1d',
  '#802312',
  '#492418',
  '#223430',
  '#e5ebd8',
  '#d9b56f',
  '#bd6b50',
  '#89ab97',
  '#14624f',
  '#102f28',
]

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
  const t = (en: string, french: string) => (fr ? french : en)
  const [compact, fold] = useState(false)
  const sliders = [
    ['size', t('Size', 'Épaisseur'), pen.size, 1, 60, 'px'],
    ['opacity', t('Opacity', 'Opacité'), Math.round(pen.opacity * 100), 1, 100, '%'],
    ['smoothing', t('Smoothing', 'Lissage'), pen.smoothing, 0, 100, '%'],
  ] as const
  return (
    <section className="canvas-brushes" data-compact={compact} aria-label={t('Draw', 'Dessiner')}>
      <header>
        <strong>{t('Draw', 'Dessiner')}</strong>
        <button
          type="button"
          className="brush-fold"
          aria-label={t('Brush settings', 'Réglages du pinceau')}
          aria-expanded={!compact}
          onClick={() => fold(!compact)}
        >
          <span style={{ background: pen.ink }} />
          {pen.size}px
          {compact ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <button type="button" aria-label={t('Select', 'Sélectionner')} onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="brush-options">
        <details open>
          <summary>{t('Brush', 'Pinceau')}</summary>
          {presets.map((p) => (
            <button
              type="button"
              key={p.name}
              aria-pressed={p.name === pen.name}
              onClick={() => set({ ...pen, ...p })}
            >
              <svg aria-hidden viewBox="0 0 80 30">
                <path
                  d="M5 21 Q24 0 34 16 T75 8"
                  stroke="currentColor"
                  fill="none"
                  strokeLinecap="round"
                  strokeWidth={p.size / 3 + 0.5}
                />
              </svg>
              {fr ? p.fr : p.name}
            </button>
          ))}
        </details>
        <details open>
          <summary>{t('Colour', 'Couleur')}</summary>
          <div className="brush-palette">
            {colours.map((ink) => (
              <button
                type="button"
                key={ink}
                aria-label={ink}
                aria-pressed={pen.ink === ink}
                style={{ backgroundColor: ink }}
                onClick={() => set({ ...pen, ink })}
              />
            ))}
          </div>
          <label className="brush-custom">
            <input type="color" value={pen.ink} onChange={(e) => set({ ...pen, ink: e.target.value })} />
            {t('Custom colour', 'Couleur personnalisée')}
          </label>
        </details>
        <details open>
          <summary>{t('Brush settings', 'Réglages du pinceau')}</summary>
          {sliders.map(([key, label, value, min, max, unit]) => (
            <label key={key}>
              {label}
              <input
                type="range"
                aria-label={label}
                min={min}
                max={max}
                value={value}
                onChange={(e) => set({ ...pen, [key]: +e.target.value / (key === 'opacity' ? 100 : 1) })}
              />
              <output>
                {value}
                {unit}
              </output>
            </label>
          ))}
        </details>
        <details>
          <summary>{t('Pressure', 'Pression')}</summary>
          <label className="brush-custom">
            <input
              type="checkbox"
              checked={pen.pressure}
              onChange={(e) => set({ ...pen, pressure: e.target.checked })}
            />
            {t('Use average stylus pressure for width', 'Épaisseur selon la pression moyenne du stylet')}
          </label>
        </details>
      </div>
      <button type="button" className="brush-back" onClick={close}>
        <Layers3 size={16} />
        {t('Back to layers', 'Retour aux calques')}
      </button>
    </section>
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
  const active = useRef<
    { id: number; points: MaskPoint[]; pen: Pen; total: number; count: number } | undefined
  >(undefined)
  const [preview, draw] = useState('')
  const [width, setWidth] = useState(pen.size)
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
    if (d.pen.pressure && e.pointerType === 'pen' && e.pressure > 0) {
      d.total += e.pressure
      d.count++
    }
    setWidth(pressureWidth(d.pen.size, d.total / (d.count || 1)))
    draw(
      smoothStroke(d.points, d.pen.smoothing)
        .map((p) => p.x + ',' + p.y)
        .join(' '),
    )
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    const d = active.current
    if (!d || d.id !== e.pointerId) return
    sample(e)
    cancel()
    if (d.points.length < 2) return
    const pts = simplify(smoothStroke(d.points, d.pen.smoothing), 0.8)
    const { ink, opacity } = d.pen
    const size = pressureWidth(d.pen.size, d.total / (d.count || 1))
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
        active.current = { id: e.pointerId, points: [], pen, total: 0, count: 0 }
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
        strokeWidth={width}
        opacity={pen.opacity}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
