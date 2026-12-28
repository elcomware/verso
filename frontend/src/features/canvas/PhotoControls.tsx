import { useEffect, useRef, useState } from 'react'
import { load } from '../rendering/render'
import { Num } from '../../ui/NumberField'
import { createPortal } from 'react-dom'
import {
  ArrowLeftRight, Check, Crop, Feather, RotateCcw, X, FlipHorizontal, FlipVertical,
  Maximize2, Minimize2, TriangleAlert,
} from 'lucide-react'
import type { useCanvas } from './Canvas'
import type { Layer, PhotoTrim } from '../layers/layers'
import type { Item } from '../rendering/scene'
import { cropSides, defaultFeather, photoFrame, trimSide, photoScale, resetCrop, resetPhoto } from './geometry'
import './photoControls.css'

type Engine = ReturnType<typeof useCanvas>

export function FeatherAction({ a }: { a: Engine }) {
  return (
    <button type="button" className="pe-btn" title="Feather on canvas" onClick={a.beginFeather}>
      <Feather /> Feather
    </button>
  )
}

function PhotoQuality({ item, pixelWidth, hint }: { item: Item; pixelWidth: number; hint?: string }) {
  const [source, setSource] = useState<HTMLImageElement>()
  const src = item.l.photo
  useEffect(() => {
    let valid = true
    setSource(undefined)
    if (src) void load(src).then((image) => {
      if (valid) setSource(image)
    }).catch(() => {})
    return () => { valid = false }
  }, [src])
  const ratio = source ? photoScale(item, source) * pixelWidth / 1080 : 1
  if (ratio <= 1.0001) return hint ? <span>{hint}</span> : null
  return (
    <div className="photo-quality" role="status">
      <TriangleAlert aria-hidden />
      <span>
        Low resolution · {Math.ceil(ratio * 100)}% enlargement
        {!hint && '. Reduce zoom or use a larger image.'}
      </span>
    </div>
  )
}

function FocalPoint({ a }: { a: Engine }) {
  const l = a.item!.l
  const pointer = useRef<number | null>(null)
  const x = l.cropX ?? 0.5, y = l.cropY ?? 0.5
  const limit = (n: number) => Math.min(1, Math.max(0, n))
  const place = (e: React.PointerEvent<HTMLButtonElement>, record: boolean) => {
    const bounds = e.currentTarget.getBoundingClientRect()
    a.patch({
      cropX: limit((e.clientX - bounds.left) / bounds.width),
      cropY: limit((e.clientY - bounds.top) / bounds.height),
    }, record)
  }
  return (
    <details className="photo-focus">
      <summary>Focal point</summary>
      <p>Tap or drag on the original to keep your subject in view. Use arrow keys for precise adjustments.</p>
      <button
        type="button"
        title="Set focal point"
        aria-label="Set focal point"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current = e.pointerId
          place(e, true)
        }}
        onPointerMove={(e) => {
          if (pointer.current === e.pointerId) place(e, false)
        }}
        onLostPointerCapture={() => { pointer.current = null }}
        onKeyDown={(e) => {
          if (!e.key.startsWith('Arrow')) return
          e.preventDefault()
          const step = e.shiftKey ? 0.1 : 0.01
          const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
          const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
          a.patch({ cropX: limit(x + step * dx), cropY: limit(y + step * dy) })
        }}
        onClick={(e) => {
          if (e.detail === 0) a.patch({ cropX: 0.5, cropY: 0.5 })
        }}
      >
        <img src={l.photo} alt="" draggable={false} />
        <i style={{ left: x * 100 + '%', top: y * 100 + '%' }} />
      </button>
      <div>
        <output>{Math.round(x * 100)}% across · {Math.round(y * 100)}% down</output>
        <button type="button" className="pe-btn" onClick={() => a.patch({ cropX: 0.5, cropY: 0.5 })}>
          Centre
        </button>
      </div>
    </details>
  )
}

export function PhotoControls({ a, hide }: { a: Engine; hide: () => void }) {
  const item = a.item!
  const l = item.l
  const { w, h } = a.scene
  const sizing = (photoFit: Layer['photoFit']) => a.patch({
    ...resetCrop(item, w, h), photoFit, cropX: l.cropX, cropY: l.cropY,
  })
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
      {!a.cropping && <PhotoQuality item={item} pixelWidth={a.pixelWidth} />}
      <div className="photo-sizing" role="group" aria-label="Image placement">
        <button type="button" title="Fit image" aria-pressed={l.photoFit === 'fit'} onClick={() => sizing('fit')}>
          <Minimize2 /> Fit
        </button>
        <button type="button" title="Fill frame" aria-pressed={l.photoFit !== 'fit'} onClick={() => sizing('fill')}>
          <Maximize2 /> Fill
        </button>
        <button type="button" title="Flip horizontally" aria-label="Flip horizontally" aria-pressed={!!l.flipX}
          onClick={() => a.patch({ flipX: !l.flipX })}>
          <FlipHorizontal />
        </button>
        <button type="button" title="Flip vertically" aria-label="Flip vertically" aria-pressed={!!l.flipY}
          onClick={() => a.patch({ flipY: !l.flipY })}>
          <FlipVertical />
        </button>
      </div>
      <label className="photo-mask">
        Mask
        <select aria-label="Image mask" value={l.mask ?? ''}
          onChange={(e) => a.patch({ mask: (e.target.value || undefined) as Layer['mask'] })}>
          <option value="">None</option>
          <option value="round">Rounded corners</option>
          <option value="ellipse">Ellipse</option>
          <option value="diamond">Diamond</option>
        </select>
      </label>
      <FocalPoint a={a} />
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
      <button type="button" className="pe-btn" title="Reset image"
        onClick={() => a.patch(resetPhoto(item, w, h))}>
        <RotateCcw /> Reset image
      </button>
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

export function PhotoBar({ host, item, pixelWidth, feathering, patch, finish, reset }: {
  pixelWidth: number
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
      <PhotoQuality
        item={item}
        pixelWidth={pixelWidth}
        hint={feathering ? 'Drag from transparent to solid' : 'Drag an edge to crop or the photo to pan'}
      />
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
