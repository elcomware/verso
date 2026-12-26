import React, { useEffect, useState, useRef, useLayoutEffect } from 'react'
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  LockKeyhole,
  LockKeyholeOpen,
  Square,
  Circle,
  Copy,
  Trash2,
  Type,
  ImagePlus,
  Eye,
  EyeOff,
  ArrowDown,
  ArrowUp,
  Minus,
  Check,
  X,
  Pencil,
  Settings2,
  Scan,
} from 'lucide-react'
import { type Page, type Locale, type Format, id, formats, accents } from './model'
import { compose, type Item } from './scene'
import { photo, fonts } from './render'
import { revise, update, stack, mark, inkAt, content, type Layer, type Emphasis } from './layers'
import { Inline, type RangePair } from './Inline'
import './canvas.css'

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const icons = { text: Type, line: Minus, box: Square, ellipse: Circle, brand: Scan, image: ImagePlus }
const labels = {
  text: 'Text',
  box: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  image: 'Image',
  brand: 'Brand',
}
type Args = {
  p: Page
  lang: Locale
  format: Format
  change: (patch: Partial<Page>, record?: boolean, group?: symbol) => void
  cancelEdit: (group: symbol) => void
  closePanel: () => void
  notify: (message: string) => void
  inactive: boolean
}
type Grab = {
  x: number
  y: number
  start: Item
  resize: boolean
  dragged: boolean
  scale: number
  secondTap: boolean
}
type MarkKey = 'bold' | 'italic' | 'underline'

export function useCanvas({ p, lang, format, change, cancelEdit, closePanel, notify, inactive }: Args) {
  const [, refresh] = useState(0)
  const [selection, pick] = useState(''),
    [typing, type] = useState(false),
    [range, setRange] = useState<RangePair>([0, 0])
  const [scale, fit] = useState(0.5),
    [guides, toggle] = useState(false),
    [snap, guide] = useState([false, false])
  const [sheet, setSheet] = useState(false)
  const frame = useRef<HTMLDivElement>(null),
    drag = useRef<Grab | null>(null)
  useEffect(() => {
    void fonts.then(() => refresh((n) => n + 1)).catch(() => {})
  }, [])
  const scene = compose(p, format, lang),
    { w, h } = scene
  const item = scene.items.find((it) => it.l.id === selection),
    l = item?.l
  const z = scene.items.findIndex((it) => it.l.id === selection)
  const [pixelWidth, pixelHeight] = formats[format]
  const selected = !!item && !inactive
  const editing = !!(selected && typing && l?.kind === 'text' && !l.locked && !l.hidden)
  const session = React.useMemo(() => Symbol(), [selection, editing, p.id, format, lang])
  const cancel = () => {
    cancelEdit(session)
    type(false)
  }
  const select = (value = '', edit = false) => {
    pick(value)
    type(edit)
    setRange([0, 0])
    setSheet(false)
  }
  const reset = () => select()
  useEffect(() => {
    reset()
    drag.current = null
  }, [p.id, lang, format, inactive])
  useLayoutEffect(() => {
    if (!frame.current) return
    const observer = new ResizeObserver(([r]) => fit(r.contentRect.width / w))
    observer.observe(frame.current)

    return () => observer.disconnect()
  }, [w, inactive])
  function patch(value: Partial<Layer>, record = true) {
    if (l) change(update(p, l, value), record, editing ? session : undefined)
  }
  const ink = l ? inkAt(l, lang, editing ? range[0] : -1) : {}
  const apply = (props: Emphasis) => {
    if (!l || l.locked || !item) return
    const a = editing ? range : [0, 0]
    const next = mark(l, lang, item.raw.length, a[0], a[1], props)
    if ((next.runs?.[lang]?.length ?? 0) > 256)
      return notify('This text has reached its formatting limit.')
    patch(next)
  }
  function active(key: MarkKey) {
    return ink[key] ?? (key === 'bold' && !!item?.bold)
  }
  const formatKey = (key: MarkKey) => apply({ [key]: !active(key) })
  function add(kind: Layer['kind'], src?: string) {
    if (stack(p).length >= 64) return notify('This page already has 64 layers.')
    const text = kind === 'text'
    const layer: Layer = {
      id: id(),
      kind,
      name: labels[kind],
      x: text ? 0.09 : 0.33,
      y: text ? 0.68 : 0.36,
      w: text ? 0.75 : 0.34,
      h: kind === 'line' ? 0.005 : kind === 'ellipse' ? Math.min(0.31, (0.34 * w) / h) : 0.2,
      ...(text ? { en: 'Your text here', fr: 'Votre texte ici', size: 52, bold: true } : {}),
      ...(src ? { photo: src } : {}),
    }
    change({ layers: [...stack(p), layer] })
    closePanel()
    select(layer.id, text)
  }
  async function insert(file: File) {
    try {
      add('image', await photo(file))
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Cannot read image.')
    }
  }
  function reorder(delta: number) {
    if (z < 0 || l?.locked) return
    const layers = stack(p).slice(),
      [one] = layers.splice(z, 1)
    layers.splice(clamp(z + delta, 0, layers.length), 0, one)
    change({ layers })
  }
  function duplicate() {
    if (!item || !l || stack(p).length >= 64) return notify('This page already has 64 layers.')
    const copy: Layer = {
      ...l,
      id: id(),
      field: undefined,
      name: (l.name ?? labels[l.kind]) + ' copy',
      x: clamp((item.x + 22) / w, 0, Math.max(0, 1 - item.w / w)),
      y: clamp((item.y + item.h + 12) / h, 0, Math.max(0, 1 - item.h / h)),
      w: item.w / w,
      locked: false,
      hidden: false,
    }
    if (l.kind === 'text')
      Object.assign(copy, {
        en: content(p, l, 'en'),
        fr: content(p, l, 'fr'),
        bold: item.bold,
        face: item.face,
        size: item.nominal,
        ink: item.ink,
        leading: item.leading,
        tracking: item.tracking,
        align: item.align,
      })
    change({ layers: [...stack(p), copy] })
    select(copy.id)
  }
  function remove() {
    if (!l || l.locked) return
    if (l.field || l.kind === 'brand') patch({ hidden: true })
    else change({ layers: stack(p).filter((x) => x.id !== l.id) })
    reset()
  }
  function position(it: Item, x: number, y: number, sticky = false) {
    const sx = sticky && Math.abs(x + it.w / 2 - w / 2) < 8 / scale,
      sy = sticky && Math.abs(y + it.h / 2 - h / 2) < 8 / scale
    if (sticky) guide([sx, sy])
    return {
      x: clamp(sx ? 0.5 - it.w / (2 * w) : x / w, 0, 1 - it.w / w),
      y: clamp(sy ? 0.5 - it.h / (2 * h) : y / h, 0, 1 - it.h / h),
      w: clamp(it.w / w, 0.01),
    }
  }
  function grab(e: React.PointerEvent<HTMLElement>, it: Item, resize = false) {
    e.stopPropagation()
    if (it.l.locked) return
    if (it.l.id !== selection || !typing) select(it.l.id)
    if (typing && selection === it.l.id && !resize) return
    if (resize) type(false)
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      start: it,
      resize,
      dragged: false,
      scale,
      secondTap: e.pointerType === 'touch' && it.l.kind === 'text' && selection === it.l.id && !resize,
    }
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d) return
    const dx = (e.clientX - d.x) / d.scale,
      dy = (e.clientY - d.y) / d.scale
    if (!d.dragged && Math.abs(dx) + Math.abs(dy) < 3 / d.scale) return
    const it = d.start
    const ax = it.x / w,
      ay = it.y / h
    const patch = d.resize
      ? {
          x: ax,
          y: ay,
          w: clamp((it.w + dx) / w, 0.035, 1 - ax),
          ...(it.l.kind === 'text' || it.l.kind === 'brand'
            ? {}
            : { h: clamp((it.h + dy) / h, 0.002, 1 - ay) }),
        }
      : position(it, it.x + dx, it.y + dy, !e.altKey)
    change(update(p, it.l, patch), !d.dragged)
    d.dragged = true
  }
  function release(e: React.PointerEvent) {
    const d = drag.current
    if (e.type === 'pointerup' && d?.secondTap && !d.dragged) select(d.start.l.id, true)
    drag.current = null
    guide([false, false])
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        document.querySelector('dialog[open]') ||
        inactive ||
        e.defaultPrevented ||
        e.altKey ||
        !item ||
        !l
      )
        return
      const el = e.target as HTMLElement
      if (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      if (e.key === 'Escape') {
        if (editing) cancel()
        else reset()
        return
      }
      if (l.locked || editing) return
      const step = e.shiftKey ? 10 : 1
      if (e.key === 'Delete' || e.key === 'Backspace') {
        remove()
      } else if (e.key === 'Enter' && l.kind === 'text' && el.tagName !== 'BUTTON') select(l.id, true)
      else if (e.key.toLowerCase() === 'd' && (e.ctrlKey || e.metaKey)) duplicate()
      else if (e.key.startsWith('Arrow')) {
        const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
        const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        patch(
          position(item, item.x + (step * x * w) / pixelWidth, item.y + (step * y * h) / pixelHeight),
        )
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const overlay = (
    <div
      className="layer-surface"
      style={{ width: w, height: h, transform: 'scale(' + scale + ')' }}
      onPointerDown={reset}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {scene.items.map((it) => {
        const obj = it.l,
          active = obj.id === selection
        if (
          obj.hidden ||
          (obj.kind === 'brand' && p.logo === 'none') ||
          (!it.raw && obj.kind === 'text' && !active)
        )
          return null
        const edit = () => {
          if (!obj.locked) select(obj.id, obj.kind === 'text')
        }
        return (
          <div
            key={obj.id}
            data-layer={obj.id}
            tabIndex={obj.locked ? -1 : 0}
            role="group"
            aria-label={obj.name ?? labels[obj.kind]}
            className={'hit ' + (active ? 'picked ' : '') + (obj.locked ? 'frozen' : '')}
            style={{
              left: it.x,
              top: it.y,
              width: it.w,
              height: it.h,
              transform: 'rotate(' + (obj.angle ?? 0) + 'deg)',
              zIndex: active && editing ? 100 : undefined,
            }}
            onPointerDown={(e) => grab(e, it)}
            onDoubleClick={(e) => {
              if (e.target === e.currentTarget) edit()
            }}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && e.key === 'Enter') {
                e.preventDefault()
                edit()
              }
            }}
            onFocus={(e) => {
              if (e.target === e.currentTarget && !active) pick(obj.id)
            }}
          >
            {active && editing && (
              <Inline
                item={it}
                lang={lang}
                range={range}
                setRange={setRange}
                cancel={cancel}
                finish={() => type(false)}
                format={formatKey}
                write={(v) => change(revise(p, obj, lang, v), true, session)}
              />
            )}
            {active && !editing && !obj.locked && (
              <>
                <span className="anchor top-anchor" />
                <span className="anchor left-anchor" />
                <span className="anchor right-anchor" />
                <button
                  title="Resize layer"
                  className="anchor resize-anchor"
                  onPointerDown={(e) => grab(e, it, true)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                      e.preventDefault()
                      patch({
                        w: clamp(
                          it.w / w + (e.key === 'ArrowRight' ? 0.01 : -0.01),
                          0.035,
                          1 - it.x / w,
                        ),
                      })
                    }
                  }}
                />
              </>
            )}
          </div>
        )
      })}
      {guides && <div className="safe-guide" />}
      {snap[0] && <div className="snap vertical" />}
      {snap[1] && <div className="snap horizontal" />}
    </div>
  )
  const addPanel = (
    <div className="object-panel">
      <div className="add-grid">
        {(['text', 'box', 'ellipse', 'line'] as const).map((k) => {
          const Icon = icons[k]
          return (
            <button key={k} title={'Add ' + labels[k].toLowerCase()} onClick={() => add(k)}>
              <Icon />
              {labels[k]}
            </button>
          )
        })}
      </div>
      <label className="lineBtn">
        <ImagePlus />
        Place image
        <input
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void insert(f)
            e.target.value = ''
          }}
        />
      </label>
    </div>
  )
  const layerList = (
    <div className="layer-list">
      <small>
        Top to bottom · {scene.items.filter((it) => it.l.kind !== 'brand' || p.logo !== 'none').length}{' '}
        layers
      </small>
      {scene.items
        .slice()
        .reverse()
        .map(({ l: obj, raw }) => {
          if (obj.kind === 'brand' && p.logo === 'none') return null
          const Icon = icons[obj.kind]
          const name = obj.name ?? labels[obj.kind]
          return (
            <div key={obj.id} className={'layer-row ' + (obj.id === selection ? 'is-selected' : '')}>
              <button
                className="pick"
                title={'Select ' + name}
                onClick={() => {
                  select(obj.id)
                  closePanel()
                }}
              >
                <Icon />
                <span>{obj.kind === 'text' ? raw || name : name}</span>
              </button>
              <button
                title={(obj.locked ? 'Unlock ' : 'Lock ') + name}
                onClick={() => {
                  change(update(p, obj, { locked: !obj.locked }))
                  type(false)
                }}
              >
                {obj.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
              </button>
              <button
                title={(obj.hidden ? 'Show ' : 'Hide ') + name}
                onClick={() => {
                  change(update(p, obj, { hidden: !obj.hidden }))
                  type(false)
                }}
              >
                {obj.hidden ? <EyeOff /> : <Eye />}
              </button>
            </div>
          )
        })}
    </div>
  )
  function num(
    label: string,
    value: number,
    min: number,
    max: number,
    fn: (n: number) => void,
    step = 1,
  ) {
    return (
      <label className="num" key={label}>
        <span>{label}</span>
        <Numeric name={label} n={value} min={min} max={max} step={step} onChange={fn} />
      </label>
    )
  }
  const colour =
    item && l && l.kind !== 'brand' && l.kind !== 'image' ? (
      <label className="color" title="Colour">
        <input
          aria-label="Layer colour"
          type="color"
          value={ink.ink ?? item.ink}
          onChange={(e) => apply({ ink: e.target.value })}
        />
      </label>
    ) : null
  const alignment =
    item && l?.kind === 'text'
      ? (['left', 'center', 'right'] as const).map((dir, i) => {
          const Icon = [AlignLeft, AlignCenter, AlignRight][i]
          return (
            <button
              onMouseDown={(e) => e.preventDefault()}
              key={dir}
              title={'Align ' + dir}
              aria-pressed={item.align === dir}
              onClick={() => patch({ align: dir })}
            >
              <Icon />
            </button>
          )
        })
      : null
  const emphasis = (
    <>
      {' '}
      {(['bold', 'italic', 'underline'] as const).map((key, i) => {
        const Icon = [Bold, Italic, Underline][i]
        return (
          <button
            key={key}
            aria-pressed={active(key)}
            title={key[0].toUpperCase() + key.slice(1)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => formatKey(key)}
          >
            <Icon />
          </button>
        )
      })}
    </>
  )
  const inlineTools =
    editing && item && w * scale >= 260 && h * scale >= 146 ? (
      <div
        className="inline-tools"
        role="toolbar"
        aria-label="Format selected words"
        style={{
          left: Math.min(Math.max(6, item.x * scale), w * scale - 282),
          top:
            item.y * scale >= 58
              ? item.y * scale - 52
              : Math.min((item.y + item.h) * scale + 8, h * scale - 48),
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {emphasis}
        {colour}
        <button title="Cancel edits" aria-label="Cancel edits" onClick={cancel}>
          <X />
        </button>
        <button title="Finish editing" onClick={() => type(false)}>
          <Check /> Done
        </button>
      </div>
    ) : null
  const fontSize = item ? num('Font size', item.nominal, 8, 400, (n) => patch({ size: n })) : null
  const bar =
    selected && l && item ? (
      <div className="context-bar" role="toolbar" aria-label="Selection tools">
        {l.locked || l.hidden ? (
          <button onClick={() => patch({ hidden: false, locked: false })}>
            <LockKeyhole />
            Unlock and show
          </button>
        ) : (
          <>
            {l.kind === 'text' && (
              <>
                {!inlineTools && editing && (
                  <button title="Cancel edits" aria-label="Cancel edits" onClick={cancel}>
                    <X />
                  </button>
                )}
                {!inlineTools && (
                  <button
                    title={editing ? 'Finish editing' : 'Edit on canvas'}
                    onClick={() => {
                      type(!editing)
                      setRange([0, 0])
                    }}
                  >
                    {editing ? <Check /> : <Pencil />}
                  </button>
                )}
                <select
                  aria-label="Font family"
                  value={item.face}
                  onChange={(e) => patch({ face: e.target.value as Layer['face'] })}
                >
                  <option>Inter</option>
                  <option>Montserrat</option>
                  <option value="CormorantGaramond">Cormorant Garamond</option>
                  <option value="DM">DM Sans</option>
                  <option value="Narrow">Barlow Condensed</option>
                  <option value="Display">Bodoni Moda</option>
                  <option value="LiberationSerif">Liberation Serif</option>
                </select>
                {fontSize}
                {!inlineTools && emphasis}
              </>
            )}
            {!inlineTools && colour}
            {alignment}
            {l.kind !== 'text' && (
              <>
                <button title="Lower layer" disabled={!z} onClick={() => reorder(-1)}>
                  <ArrowDown />
                </button>
                <button
                  title="Raise layer"
                  disabled={z === scene.items.length - 1}
                  onClick={() => reorder(1)}
                >
                  <ArrowUp />
                </button>
              </>
            )}
            <button title="Duplicate object" onClick={duplicate}>
              <Copy />
            </button>
            <button title="Remove object" onClick={remove}>
              <Trash2 />
            </button>
          </>
        )}
        <button className="settings-button" title="Object settings" onClick={() => setSheet(!sheet)}>
          <Settings2 />
        </button>
        <button title="Deselect" onClick={reset}>
          {editing ? 'Deselect' : 'Done'}
        </button>
      </div>
    ) : null
  const inspector =
    selected && l && item ? (
      <div className="inspector">
        <div className="section">
          <h2>{l.name ?? labels[l.kind]}</h2>
          <button
            title={l.locked ? 'Unlock selected object' : 'Lock selected object'}
            onClick={() => {
              patch({ locked: !l.locked })
              type(false)
            }}
          >
            {l.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
          </button>
        </div>
        {l.hidden && (
          <button className="lineBtn" onClick={() => patch({ hidden: false })}>
            <Eye />
            Show layer
          </button>
        )}
        <fieldset disabled={l.locked}>
          {l.kind === 'image' && (
            <>
              <label className="lineBtn">
                <ImagePlus /> Replace image
                <input
                  aria-label="Replace image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    try {
                      patch({ photo: await photo(file) })
                    } catch (e) {
                      notify(e instanceof Error ? e.message : 'Cannot open image')
                    }
                  }}
                />
              </label>
              <div className="eyebrow">Image crop</div>
              <div className="pair">
                {num('Horizontal %', (l.cropX ?? 0.5) * 100, 0, 100, (n) => patch({ cropX: n / 100 }))}
                {num('Vertical %', (l.cropY ?? 0.5) * 100, 0, 100, (n) => patch({ cropY: n / 100 }))}
              </div>
              <label className="range">
                Zoom · {Math.round((l.zoom ?? 1) * 100)}%
                <input
                  aria-label="Image zoom"
                  type="range"
                  min={100}
                  max={400}
                  value={Math.round((l.zoom ?? 1) * 100)}
                  onChange={(e) => patch({ zoom: Number(e.target.value) / 100 })}
                />
              </label>
              <button className="reset-layer" onClick={() => patch({ cropX: 0.5, cropY: 0.5, zoom: 1 })}>
                Centre and fit image
              </button>
            </>
          )}
          {l.kind === 'text' && (
            <>
              <textarea
                aria-label="Selected text"
                rows={3}
                value={item.raw}
                onFocus={() => {
                  type(false)
                  setRange([0, 0])
                }}
                maxLength={2000}
                onChange={(e) => change(revise(p, l, lang, e.target.value))}
              />
              <div className="eyebrow">Typography</div>
              <div className="pair">
                {num('Line height', item.leading, 0.8, 2.5, (n) => patch({ leading: n }), 0.05)}
                {num('Tracking', item.tracking, -24, 24, (n) => patch({ tracking: n }), 0.5)}
              </div>
            </>
          )}
          {colour && (
            <div className="ink-row">
              <code>{(ink.ink ?? item.ink).toUpperCase()}</code>
              {(p.brand
                ? [...new Set([p.brand.accent, p.brand.paper, p.brand.ink, '#FFFFFF', '#111722'])]
                : [...Object.values(accents), '#FFFFFF', '#111722']
              ).map((col) => (
                <button
                  key={col}
                  title={'Apply ' + col}
                  style={{ background: col }}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => apply({ ink: col })}
                />
              ))}
            </div>
          )}
          <div className="eyebrow">
            Position & size <span>px</span>
          </div>
          <div className="pair">
            {num('X', (item.x / w) * pixelWidth, 0, pixelWidth, (n) =>
              patch(position(item, (n * w) / pixelWidth, item.y)),
            )}
            {num('Y', (item.y / h) * pixelHeight, 0, pixelHeight, (n) =>
              patch(position(item, item.x, (n * h) / pixelHeight)),
            )}
            {num('Width', (item.w / w) * pixelWidth, Math.ceil(0.01 * pixelWidth), pixelWidth, (n) =>
              patch({ w: clamp(n / pixelWidth, 0.01, 1 - item.x / w) }),
            )}
            {l.kind === 'text' || l.kind === 'brand' ? (
              <label className="num">
                Height<output>{Math.round((item.h / h) * pixelHeight)} · Auto</output>
              </label>
            ) : (
              num(
                'Height',
                (item.h / h) * pixelHeight,
                Math.ceil(0.001 * pixelHeight),
                pixelHeight,
                (n) => patch({ h: clamp(n / pixelHeight, 0.001, 1 - item.y / h) }),
              )
            )}
            {num('Rotation °', l.angle ?? 0, -180, 180, (n) => patch({ angle: n }))}
            {num('Opacity %', (l.opacity ?? 1) * 100, 0, 100, (n) => patch({ opacity: n / 100 }))}
          </div>
          {l.kind === 'text' && (
            <div className="layer-order">
              <button title="Move down" disabled={!z} onClick={() => reorder(-1)}>
                <ArrowDown /> Lower
              </button>
              <button title="Move up" disabled={z === scene.items.length - 1} onClick={() => reorder(1)}>
                <ArrowUp /> Raise
              </button>
            </div>
          )}
          {l.field && !p.edition && (
            <button
              className="reset-layer"
              onClick={() => patch({ x: undefined, y: undefined, w: undefined, angle: 0 })}
            >
              Reset position
            </button>
          )}
        </fieldset>
      </div>
    ) : null
  return {
    selection,
    item,
    scene,
    ink,
    patch,
    apply,
    formatKey,
    active,
    add,
    remove,
    reorder,
    duplicate,
    z,
    cancel,
    finish: () => type(false),
    reset,
    editing,
    bar,
    layerList,
    addPanel,
    overlay,
    inlineTools,
    inspector,
    frame,
    scale,
    guides,
    select,
    insert,
    toggleGuides: () => toggle(!guides),
    addText: () => add('text'),
    floating:
      sheet && inspector ? (
        <div className="floating-settings">
          {inspector}
          <button className="gold" onClick={() => setSheet(false)}>
            Done
          </button>
        </div>
      ) : null,
  }
}

function Numeric({
  n,
  min,
  max,
  step,
  name,
  onChange,
}: {
  n: number
  min: number
  max: number
  step: number
  name: string
  onChange: (v: number) => void
}) {
  const output = String(step === 1 ? Math.round(n) : Number(n.toFixed(2)))
  const [text, set] = useState(output)
  useEffect(() => set(output), [output])
  const commit = () => {
    if (!text || !Number.isFinite(Number(text))) return set(output)
    const value = clamp(Number(text), min, max)
    if (value !== Number(output)) onChange(value)
    set(String(value))
  }
  return (
    <input
      type="number"
      aria-label={name}
      min={min}
      max={max}
      step={step}
      value={text}
      onChange={(e) => set(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          // Committing returns focus to the text. Never insert the same Enter there.
          e.preventDefault()
          e.stopPropagation()
        }
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') set(output)
      }}
    />
  )
}
