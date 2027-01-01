import { useEffect, useRef, useState } from 'react'
import { load } from '../rendering/render'
import { Num } from '../../ui/NumberField'
import { createPortal } from 'react-dom'
import {
  ArrowLeftRight, Check, Crop, Feather, RotateCcw, X, FlipHorizontal, FlipVertical,
  Maximize2, Minimize2, TriangleAlert, Scan, Images, Globe2, Diamond, Square, Circle, RectangleHorizontal, Layers3,
} from 'lucide-react'
import type { useCanvas } from './Canvas'
import type { Layer, PhotoTrim } from '../layers/layers'
import type { Item } from '../rendering/scene'
import { cropSides, defaultFeather, photoFrame, trimSide, photoScale, resetCrop, resetPhoto } from './geometry'
import { photoRatioPatch, photoRatios } from './photoRatios'
import './photoControls.css'

type Engine = ReturnType<typeof useCanvas>

export function FeatherAction({ a }: { a: Engine }) {
  return (
    <button data-access="action.canvas.feather_on_canvas" type="button" className="pe-btn" title={a.fr ? 'Fondu sur le canevas' : 'Feather on canvas'} onClick={a.beginFeather}>
      <Feather /> {a.fr ? 'Fondu' : 'Feather'}
    </button>
  )
}

function usePhotoSource(src: Layer['photo']) {
  const [source, setSource] = useState<HTMLImageElement | null>()
  useEffect(() => {
    let valid = true
    setSource(undefined)
    if (src) void load(src).then((image) => {
      if (valid) setSource(image)
    }).catch(() => { if (valid) setSource(null) })
    return () => { valid = false }
  }, [src])
  return source
}

export function PhotoSource({ a, replace, online }: { a: Engine; replace: () => void; online: () => void }) {
  const { fr } = a
  const item = a.item!
  const source = usePhotoSource(item.l.photo)
  const extension = item.l.photo?.match(/^data:image\/(jpeg|png|webp);/i)?.[1].toUpperCase()
  const library = fr ? 'Remplacer l’image' : 'Replace image'
  const free = fr ? 'Remplacer par une image libre' : 'Replace with a free image'
  return <>
    <div className="photo-source">
      <img src={item.l.photo} alt={fr ? 'Image d’origine' : 'Source image'} draggable={false} />
      <div>
        <strong>Source{extension && ' · ' + extension}</strong>
        <small>{source ? source.naturalWidth + ' × ' + source.naturalHeight + ' px'
          : source === null ? (fr ? 'Image indisponible' : 'Image unavailable') : (fr ? 'Chargement…' : 'Loading…')}</small>
      </div>
    </div>
    <div className="photo-replace">
      <button data-access="tool.media" type="button" className="pe-btn outline" title={library} aria-label={library} onClick={replace}>
        <Images />{fr ? 'Médiathèque' : 'Media library'}
      </button>
      <button type="button" className="pe-btn outline" title={free} aria-label={free} onClick={online}>
        <Globe2 />{fr ? 'Images libres' : 'Free images'}
      </button>
    </div>
    <PhotoQuality item={item} pixelWidth={a.pixelWidth} source={source} fr={fr} />
  </>
}

function PhotoQuality({ item, pixelWidth, source, fr, hint }: {
  item: Item; pixelWidth: number; source?: HTMLImageElement | null; fr: boolean; hint?: string
}) {
  const ratio = source ? photoScale(item, source) * pixelWidth / 1080 : 1
  if (ratio <= 1.0001) return hint ? <span>{hint}</span> : null
  return (
    <div className="photo-quality" role="status">
      <TriangleAlert aria-hidden />
      <span>
        {fr ? 'Résolution faible · Agrandissement de ' : 'Low resolution · '}{Math.ceil(ratio * 100)}{fr ? ' %' : '% enlargement'}
        {!hint && (fr ? '. Réduisez le zoom ou utilisez une plus grande image.' : '. Reduce zoom or use a larger image.')}
      </span>
    </div>
  )
}

// Keep arrow navigation inside these grids. Moving focus must not nudge
// the selected canvas layer, or commit a resize before the user chooses it.
function gridKeys(event: React.KeyboardEvent<HTMLDivElement>, columns: number) {
  if (!event.key.startsWith('Arrow') || event.altKey || event.metaKey || event.ctrlKey) return
  event.preventDefault()
  event.stopPropagation()
  const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
  const at = buttons.indexOf(event.target as HTMLButtonElement)
  const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
  const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
  if (at < 0 || at % columns + dx < 0 || at % columns + dx >= columns) return
  buttons[at + dx + dy * columns]?.focus()
}

function PhotoRatios({ a, source }: { a: Engine; source?: HTMLImageElement | null }) {
  const item = a.item!
  const { fr } = a
  const original = source ? source.naturalWidth / source.naturalHeight : 0
  const label = fr ? 'Proportions du cadre' : 'Frame aspect ratio'
  const matches = (ratio: number) => Math.abs(item.w / item.h - ratio) < .0001
  const preset = photoRatios.some(([w, h]) => matches(w / h))
  return <div className="photo-ratios" role="group" aria-label={label} onKeyDown={e => gridKeys(e, 5)}>
    {[null, ...photoRatios].map((size) => {
      const ratio = size ? size[0] / size[1] : original
      const name = size ? size.join(':') : 'Original'
      const title = size ? label + ' · ' + name : (fr ? 'Proportions de l’image d’origine' : 'Original image ratio')
      const patch = photoRatioPatch(item, a.scene, ratio)
      const active = matches(ratio) && (size !== null || !preset)
      return <button key={name} type="button" title={title} aria-label={title}
        disabled={!patch} aria-pressed={active} onClick={() => { if (patch && !matches(ratio)) a.patch(patch) }}>
        {size ? <svg aria-hidden viewBox="0 0 26 20" height={20} width={26} fill="none">
          <rect x={13 - Math.min(11, 8 * ratio)} y={10 - Math.min(8, 11 / ratio)}
            width={Math.min(22, 16 * ratio)} height={Math.min(16, 22 / ratio)} rx="1.5" stroke="currentColor" strokeWidth="1.4" />
        </svg> : <Scan aria-hidden />}
        <span>{name}</span>
      </button>
    })}
  </div>
}

const positions = {
  en: ['top left', 'top centre', 'top right', 'left', 'centre', 'right', 'bottom left', 'bottom centre', 'bottom right'],
  fr: ['en haut à gauche', 'en haut au centre', 'en haut à droite', 'à gauche', 'au centre', 'à droite',
    'en bas à gauche', 'en bas au centre', 'en bas à droite'],
}
function FocusGrid({ a }: { a: Engine }) {
  const l = a.item!.l
  const label = a.fr ? 'Point d’ancrage' : 'Focus position'
  return <div className="photo-anchors" role="group" aria-label={label} onKeyDown={e => gridKeys(e, 3)}>
    {positions[a.fr ? 'fr' : 'en'].map((name, index) => {
      const cropX = (index % 3) / 2, cropY = Math.floor(index / 3) / 2
      const selected = cropX === (l.cropX ?? .5) && cropY === (l.cropY ?? .5)
      const title = label + ' · ' + name
      return <button type="button" key={name} title={title} aria-label={title} aria-pressed={selected}
        onClick={() => { if (!selected) a.patch({ cropX, cropY }) }} />
    })}
  </div>
}

export function FocalPoint({ a }: { a: Engine }) {
  const l = a.item!.l
  const pointer = useRef<number | null>(null)
  const x = l.cropX ?? 0.5, y = l.cropY ?? 0.5
  const limit = (n: number) => Math.min(1, Math.max(0, n))
  const title = a.fr ? 'Définir le point focal' : 'Set focal point'
  const place = (e: React.PointerEvent<HTMLButtonElement>, record: boolean) => {
    const bounds = e.currentTarget.getBoundingClientRect()
    a.patch({
      cropX: limit((e.clientX - bounds.left) / bounds.width),
      cropY: limit((e.clientY - bounds.top) / bounds.height),
    }, record)
  }
  return (
    <div className="photo-focus">
      <p>{a.fr ? 'Cliquez ou faites glisser la cible. Affinez avec les flèches.' : 'Tap or drag on the original. Use arrow keys for fine adjustments.'}</p>
      <button
        type="button"
        className="photo-target"
        title={title}
        aria-label={title}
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
          e.stopPropagation()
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
        <output>X {Math.round(x * 100)}% · Y {Math.round(y * 100)}%</output>
        <button data-access="action.canvas.centre" type="button" className="pe-btn" onClick={() => a.patch({ cropX: 0.5, cropY: 0.5 })}>
          {a.fr ? 'Centrer' : 'Centre'}
        </button>
      </div>
    </div>
  )
}

const trimLabels = { left: 'Gauche', top: 'Haut', right: 'Droite', bottom: 'Bas' }
export function PhotoControls({ a, hide }: { a: Engine; hide: () => void }) {
  const item = a.item!
  const l = item.l
  const { fr } = a
  const { w, h } = a.scene
  const source = usePhotoSource(l.photo)
  const sizing = (photoFit: Layer['photoFit']) => a.patch({
    ...resetCrop(item, w, h), photoFit, cropX: l.cropX, cropY: l.cropY,
  })
  const flipX = fr ? 'Miroir horizontal' : 'Flip horizontally'
  const flipY = fr ? 'Miroir vertical' : 'Flip vertically'
  const reset = fr ? 'Réinitialiser l’image' : 'Reset image'
  const Mask = l.mask === 'round' ? RectangleHorizontal : l.mask === 'ellipse' || l.mask === 'leftHalf' || l.mask === 'rightHalf' ? Circle : l.mask === 'diamond' ? Diamond : Square
  return (
    <div className="photo-controls">
      <div className="photo-actions">
        <button data-access="action.canvas.live_crop" type="button" className="pe-btn outline" title={fr ? 'Recadrage direct' : 'Live crop'}
          disabled={a.cropping || l.hidden} aria-pressed={a.cropping && !a.feathering}
          onClick={() => { a.beginCrop(); if (innerWidth <= 1100) hide() }}>
          <Crop />{fr ? 'Recadrer' : 'Live crop'}
        </button>
        <button data-access="action.canvas.feather_image" type="button" className="pe-btn outline" title={fr ? 'Fondu de l’image' : 'Feather image'}
          disabled={a.cropping || l.hidden} aria-pressed={a.feathering}
          onClick={() => { a.beginFeather(); if (innerWidth <= 1100) hide() }}>
          <Feather />{fr ? 'Fondu' : 'Feather'}
        </button>
        <button type="button" className="pe-btn" title={reset} aria-label={reset}
          onClick={() => a.patch(resetPhoto(item, w, h))}><RotateCcw /></button>
      </div>
      {!a.cropping && <PhotoQuality item={item} pixelWidth={a.pixelWidth} source={source} fr={fr}/>}
      <div className="photo-ratio-label">
        <span>{fr ? 'Proportions' : 'Aspect ratio'}</span>
        {source && <output>Source · {source.naturalWidth} × {source.naturalHeight} px</output>}
      </div>
      <PhotoRatios a={a} source={source} />
      <div className="photo-sizing" role="group" aria-label={fr ? 'Placement de l’image' : 'Image placement'}>
        <button type="button" title={fr ? 'Ajuster l’image' : 'Fit image'} aria-pressed={l.photoFit === 'fit'} onClick={() => sizing('fit')}>
          <Minimize2 />{fr ? 'Ajuster' : 'Fit'}
        </button>
        <button data-access="action.canvas.fill_frame" type="button" title={fr ? 'Remplir le cadre' : 'Fill frame'} aria-pressed={l.photoFit !== 'fit'} onClick={() => sizing('fill')}>
          <Maximize2 />{fr ? 'Remplir' : 'Fill'}
        </button>
        <button type="button" title={flipX} aria-label={flipX} aria-pressed={!!l.flipX}
          onClick={() => a.patch({ flipX: !l.flipX })}>
          <FlipHorizontal />
        </button>
        <button type="button" title={flipY} aria-label={flipY} aria-pressed={!!l.flipY}
          onClick={() => a.patch({ flipY: !l.flipY })}>
          <FlipVertical />
        </button>
      </div>
      <div className="photo-framing">
        <div>
          <label className="photo-mask">
            <span><Mask aria-hidden />{fr ? 'Masque' : 'Mask'}</span>
            <select data-access="layer.photoFit" aria-label={fr ? 'Masque de l’image' : 'Image mask'} value={l.mask ?? ''}
              onChange={(e) => a.patch({ mask: (e.target.value || undefined) as Layer['mask'] })}>
              <option value="">{fr ? 'Aucun' : 'None'}</option>
              <option value="round">{fr ? 'Arrondi' : 'Rounded'}</option>
              <option value="ellipse">Ellipse</option>
              <option value="leftHalf">{fr ? 'Demi-cercle gauche' : 'Left semicircle'}</option>
              <option value="rightHalf">{fr ? 'Demi-cercle droit' : 'Right semicircle'}</option>
              <option value="diamond">{fr ? 'Losange' : 'Diamond'}</option>
            </select>
          </label>
          <span>{fr ? 'Point d’ancrage' : 'Focus position'}</span>
        </div>
        <FocusGrid a={a} />
      </div>
      {(l.mask==='leftHalf'||l.mask==='rightHalf') && <small>
        {fr ? 'Pour relier deux pages, remplacez les deux moitiés par la même photo et gardez le même point d’ancrage.'
          : 'To join two pages, replace both halves with the same photo and keep the same focus position.'}
      </small>}
    </div>
  )
}

export function CropEdges({ a }: { a: Engine }) {
  const item = a.item!
  const { l } = item
  const { fr } = a
  return (
    <div className="photo-edges">
      {(Object.keys(cropSides) as (keyof PhotoTrim)[]).map((side) => (
        <Num
          key={side}
          text={fr ? 'Recadrage en pourcentage · ' + trimLabels[side] : 'Crop ' + side + ' percent'}
          caption={fr ? trimLabels[side] : side[0].toUpperCase() + side.slice(1)}
          min={0} max={98} step={0.1} unit="%"
          value={(l.trim?.[side] ?? 0) * 100}
          change={(value) => a.patch(trimSide(item, side, value / 100, a.scene.w, a.scene.h))}
        />
      ))}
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

export function PhotoBar({ fr, host, item, pixelWidth, feathering, pageContext, togglePageContext, patch, finish, reset }: {
  fr: boolean
  pixelWidth: number
  host: Element | null | undefined
  item: Item
  feathering: boolean
  pageContext?: boolean
  togglePageContext?: () => void
  patch: (change: Partial<Layer>) => void
  finish: (cancel?: boolean) => void
  reset: () => void
}) {
  const l = item.l
  const fade = l.feather ?? defaultFeather(item)
  const source = usePhotoSource(l.photo)
  const mode = fr ? (feathering ? 'le fondu' : 'le recadrage') : (feathering ? 'feather' : 'crop')
  const resetLabel = (fr ? 'Réinitialiser ' : 'Reset ') + mode
  const cancelLabel = (fr ? 'Annuler ' : 'Cancel ') + mode
  const applyLabel = (fr ? 'Appliquer ' : 'Apply ') + mode
  const reverse = fr ? 'Inverser le fondu' : 'Reverse feather'
  const value = Math.round((feathering ? fade.strength : l.zoom ?? 1) * 100)
  const controls = (
    <div className="crop-controls" role="toolbar" aria-label={fr ? (feathering ? 'Fondu de l’image' : 'Recadrage direct') : (feathering ? 'Feather image' : 'Live crop')}>
      <PhotoQuality
        item={item}
        pixelWidth={pixelWidth}
        fr={fr} source={source}
        hint={fr ? (feathering ? 'Glissez de transparent à opaque' : 'Faites glisser un bord ou la photo')
          : (feathering ? 'Drag from transparent to solid' : 'Drag an edge to crop or the photo to pan')}
      />
      {feathering ? <Feather aria-hidden /> : <Crop aria-hidden />}
      <input
        aria-label={fr ? (feathering ? 'Intensité du fondu' : 'Zoom de recadrage') : (feathering ? 'Feather strength' : 'Crop zoom')}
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
          type="button" title={reverse} aria-label={reverse}
          onClick={() => patch({ feather: {
            ...fade, x: fade.toX, y: fade.toY, toX: fade.x, toY: fade.y,
          } })}
        >
          <ArrowLeftRight />
        </button>
      )}
      <button type="button" title={resetLabel} aria-label={resetLabel} onClick={reset}>
        <RotateCcw />
      </button>
      {pageContext!==undefined&&<button type="button" className="crop-context"
        aria-pressed={pageContext} aria-label={fr?'Afficher les autres calques':'Show page context'}
        title={fr?'Afficher les autres calques':'Show page context'} onClick={togglePageContext}>
        <Layers3 aria-hidden/>{fr?'Page entière':'Page context'}
      </button>}
      <div className="crop-actions">
        <button type="button" title={cancelLabel} aria-label={cancelLabel} onClick={() => finish(true)}>
          <X aria-hidden />{fr?'Annuler':'Cancel'}
        </button>
        <button type="button" className="crop-apply" title={applyLabel} aria-label={applyLabel} onClick={() => finish()}>
          <Check aria-hidden />{fr?'Appliquer':feathering?'Apply feather':'Apply crop'}
        </button>
      </div>
    </div>
  )
  return host ? createPortal(controls, host) : controls
}
