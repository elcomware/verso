import { Num } from './NumberField'
import { createPortal } from 'react-dom'
import { ArrowLeftRight, Check, Crop, Feather, RotateCcw, X } from 'lucide-react'
import type { useCanvas } from '../Canvas'
import type { Layer, PhotoTrim } from '../layers'
import type { Item } from '../scene'
import { cropSides, defaultFeather, photoFrame, trimSide } from '../geometry'
import './photoControls.css'

type Engine = ReturnType<typeof useCanvas>

export function FeatherAction({ a }: { a: Engine }) {
  return (
    <button type="button" className="pe-btn" title="Feather on canvas" onClick={a.beginFeather}>
      <Feather /> Feather
    </button>
  )
}

export function PhotoControls({ a, hide }: { a: Engine; hide: () => void }) {
  const item = a.item!
  const l = item.l
  return (
    <div className="photo-controls">
      <div>
        <button
          className="pe-btn outline"
          title="Live crop"
          disabled={a.cropping || l.hidden}
          aria-pressed={a.cropping && !a.feathering}
          onClick={() => {
            a.beginCrop()
            if (innerWidth <= 1100) hide()
          }}
        >
          <Crop /> Live crop
        </button>
        <button
          className="pe-btn outline"
          title="Feather image"
          disabled={a.cropping || l.hidden}
          aria-pressed={a.feathering}
          onClick={() => {
            a.beginFeather()
            if (innerWidth <= 1100) hide()
          }}
        >
          <Feather /> Feather
        </button>
      </div>
      <details>
        <summary>Crop by edge</summary>
        <div>
          {(Object.keys(cropSides) as (keyof PhotoTrim)[]).map((side) => (
            <Num
              key={side}
              text={'Crop ' + side + ' percent'}
              caption={side[0].toUpperCase() + side.slice(1)}
              min={0} max={98} step={0.1} unit="%"
              value={(l.trim?.[side] ?? 0) * 100}
              change={(value) => a.patch(trimSide(item, side, value / 100, a.scene.w, a.scene.h))}
            />
          ))}
        </div>
      </details>
    </div>
  )
}

export function FeatherGuide({ item, scale }: { item: Item; scale: number }) {
  const f = item.l.feather
  if (!f) return null
  const frame = photoFrame(item)
  const start = { left: f.x * frame.width - frame.x, top: f.y * frame.height - frame.y }
  const end = { left: f.toX * frame.width - frame.x, top: f.toY * frame.height - frame.y }
  const transform = 'translate(-50%, -50%) scale(' + 1 / scale + ')'
  return (
    <div className="fade-line" aria-hidden>
      <svg>
        <line x1={start.left} y1={start.top} x2={end.left} y2={end.top} />
      </svg>
      <i data-endpoint="start" style={{ ...start, transform }} />
      <i data-endpoint="end" style={{ ...end, transform }} />
    </div>
  )
}

export function PhotoBar({ host, item, feathering, patch, finish, reset }: {
  host: Element | null | undefined
  item: Item
  feathering: boolean
  patch: (change: Partial<Layer>) => void
  finish: (cancel?: boolean) => void
  reset: () => void
}) {
  const l = item.l
  const fade = l.feather ?? defaultFeather(item)
  const mode = feathering ? 'feather' : 'crop'
  const value = Math.round((feathering ? fade.strength : l.zoom ?? 1) * 100)
  const controls = (
    <div className="crop-controls" role="toolbar" aria-label={feathering ? 'Feather image' : 'Live crop'}>
      <span>
        {feathering
          ? 'Drag from transparent to solid'
          : 'Drag an edge to crop or the photo to pan'}
      </span>
      {feathering ? <Feather aria-hidden /> : <Crop aria-hidden />}
      <input
        aria-label={feathering ? 'Feather strength' : 'Crop zoom'}
        type="range"
        min={feathering ? 0 : 100}
        max={feathering ? 100 : 400}
        value={value}
        onChange={(e) => {
          const fraction = Number(e.target.value) / 100
          patch(feathering ? { feather: { ...fade, strength: fraction } } : { zoom: fraction })
        }}
      />
      <output>{value}%</output>
      {feathering && (
        <button
          type="button" title="Reverse feather" aria-label="Reverse feather"
          onClick={() => patch({ feather: {
            ...fade, x: fade.toX, y: fade.toY, toX: fade.x, toY: fade.y,
          } })}
        >
          <ArrowLeftRight />
        </button>
      )}
      <button type="button" title={'Reset ' + mode} aria-label={'Reset ' + mode} onClick={reset}>
        <RotateCcw />
      </button>
      <button type="button" title={'Cancel ' + mode} aria-label={'Cancel ' + mode} onClick={() => finish(true)}>
        <X />
      </button>
      <button type="button" title={'Apply ' + mode} aria-label={'Apply ' + mode} onClick={() => finish()}>
        <Check />
      </button>
    </div>
  )
  return host ? createPortal(controls, host) : controls
}
