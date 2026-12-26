import { usePolicy } from '../Policy'
import { StepControl } from './StepControl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dice5, RefreshCcw, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { Preview } from '../Preview'
import { families, formatInfo, type Format, type Page, type Locale } from '../model'
import { paint } from '../render'
import { compose } from '../scene'
import { measureCopy } from '../artGuard'
import {
  anchors,
  defaultsFor,
  detailedStudies,
  family,
  roles,
  studies,
  studioStudies,
  studioSurface,
  toggleSize,
  treatment,
  tune,
  type Treatment,
} from '../artwork'
import './backgroundStudio.css'

type Props = {
  page: Page
  format: Format
  locale: Locale
  change: (patch: Partial<Page>, remember?: boolean, group?: symbol) => void
}

function Contrast({ page, format, locale }: Pick<Props, 'page' | 'format' | 'locale'>) {
  const [message, set] = useState('')
  useEffect(() => {
    let live = true
    const timer = window.setTimeout(async () => {
      try {
        const canvas = document.createElement('canvas')
        await paint(canvas, page, format, locale, 0.22, 0, '', true)
        if (!live) return
        const risks = measureCopy(canvas, compose(page, format, locale))
          .filter((r) => r.ratio < r.goal)
          .sort((a, b) => a.ratio - b.ratio)
        const first = risks[0]
        set(
          first
            ? 'Low contrast near ' +
                first.name +
                ' (' +
                first.ratio.toFixed(1) +
                '∶1). Adjust the colour or strengthen the text mask.'
            : '',
        )
      } catch {
        if (live) set('This preview could not be checked for contrast.')
      }
    }, 150)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [page, format, locale])
  return message ? (
    <small className="bg-warning" role="status">
      <TriangleAlert size={16} />
      {message}
    </small>
  ) : null
}

function Slider({
  name,
  value,
  min = 0,
  max = 100,
  unit = '%',
  set,
}: {
  name: string
  value: number
  min?: number
  max?: number
  unit?: string
  set: (n: number, group?: symbol) => void
}) {
  const gesture = useRef<symbol | undefined>(undefined)
  return (
    <div className="bg-adjust">
      <span>{name}</span>
      <StepControl name={name} value={value} min={min} max={max} change={set}>
        <input
          type="range"
          aria-label={name}
          min={min}
          max={max}
          step="1"
          value={value}
          onPointerDown={() => (gesture.current = Symbol())}
          onPointerUp={() => (gesture.current = undefined)}
          onPointerCancel={() => (gesture.current = undefined)}
          onChange={(e) => set(+e.target.value, gesture.current)}
        />
      </StepControl>
      <output>
        {Math.round(value)}
        {unit}
      </output>
    </div>
  )
}

function Adjustments(props: Props) {
  const { page, change, format } = props
  const rights = usePolicy()
  const active = treatment(page, format)
  const local = !!page.artwork?.sizes?.[format]
  const photo = !!(page.picture || page.background)
  const set = (patch: Partial<Treatment>, group?: symbol) =>
    change(tune(page, format, patch), true, group)
  const index = family(page.style)
  const study = (page.style >= 19 ? studioStudies : page.style >= 13 ? studies : detailedStudies)[index]
  if (!rights.enabled('control.background'))
    return <small>Adjustments · {rights.unlock('control.background')}</small>
  const right = active.anchor.endsWith('right')
  const top = active.anchor.startsWith('top')
  return (
    <section className="bg-settings">
      <div className="bg-label">
        <b>{photo ? 'Photo adjustments' : families[page.style]}</b>
        <button
          title="Reset adjustments"
          aria-label="Reset adjustments"
          onClick={() =>
            set({
              ...defaultsFor(page),
              ...(!photo && studioSurface),
              mask: photo ? 0 : 82,
              scale: 100,
              overlay: photo ? 38 : page.shade,
            })
          }
        >
          <RefreshCcw size={16} />
          Reset
        </button>
      </div>
      {!photo && study && (
        <details className="bg-guide">
          <summary>{study.purpose}</summary>
          <p>
            {study.focal} at the {active.anchor.replace('-', ' ')}. Place the headline{' '}
            {top ? 'below' : 'above'} and to the {right ? 'left' : 'right'}. {study.copy}
          </p>
        </details>
      )}
      <label
        className="bg-local"
        title={rights.enabled('control.size') ? undefined : rights.unlock('control.size')}
      >
        <input
          type="checkbox"
          disabled={!rights.enabled('control.size')}
          checked={local}
          onChange={() => change(toggleSize(page, format))}
        />
        Adjust only this size ({formatInfo(format)[2]})
      </label>
      {photo ? (
        <Slider name="Overlay" value={active.overlay} set={(overlay, g) => set({ overlay }, g)} />
      ) : (
        <>
          <div className="bg-pair">
            <label>
              Anchor
              <select
                aria-label="Anchor"
                value={active.anchor}
                onChange={(e) => set({ anchor: e.target.value as Treatment['anchor'] })}
              >
                {anchors.map((a) => (
                  <option key={a} value={a}>
                    {a[0].toUpperCase() + a.slice(1).replace('-', ' ')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Colour role
              <select
                aria-label="Colour role"
                value={active.role}
                onChange={(e) => set({ role: e.target.value as Treatment['role'] })}
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {r[0].toUpperCase() + r.slice(1)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="bg-pair" style={{ gridTemplateColumns: '1fr' }}>
            <label>
              {props.locale === 'fr' ? 'Matière' : 'Surface'}
              <select
                aria-label="Surface"
                value={active.material ?? 'plain'}
                onChange={(e) =>
                  set({
                    material: e.target.value as Treatment['material'],
                    depth: active.depth || studioSurface.depth,
                  })
                }
              >
                <option value="plain">{props.locale === 'fr' ? 'Originale' : 'Original'}</option>
                <option value="auto">
                  {props.locale === 'fr' ? 'Selon le motif' : 'Match pattern'}
                </option>
                <option value="paper">{props.locale === 'fr' ? 'Papier fibreux' : 'Fibre paper'}</option>
                <option value="linen">{props.locale === 'fr' ? 'Lin tissé' : 'Woven linen'}</option>
                <option value="steel">{props.locale === 'fr' ? 'Métal brossé' : 'Brushed metal'}</option>
              </select>
            </label>
          </div>
          {active.material && active.material !== 'plain' && (
            <Slider
              name={props.locale === 'fr' ? 'Relief' : 'Texture'}
              value={active.depth ?? 0}
              set={(depth, g) => set({ depth }, g)}
            />
          )}
          <Slider
            name="Pattern scale"
            min={50}
            max={160}
            value={active.scale}
            set={(scale, g) => set({ scale }, g)}
          />
          <Slider
            name="Skew"
            value={active.skew}
            min={-24}
            max={24}
            unit="°"
            set={(skew, g) => set({ skew }, g)}
          />
          <Slider
            name="Intensity"
            value={active.intensity}
            set={(intensity, g) => set({ intensity }, g)}
          />
        </>
      )}
      <Slider name="Text mask" value={active.mask} set={(mask, g) => set({ mask }, g)} />
      {!photo && (
        <div className="bg-seed">
          <span>Seed</span>
          <StepControl
            name="Seed"
            value={active.seed}
            min={0}
            max={9999}
            change={(seed) => set({ seed })}
          >
            <input
              aria-label="Seed"
              type="number"
              min="0"
              max="9999"
              inputMode="numeric"
              value={active.seed}
              onChange={(e) => {
                const seed = Number(e.target.value)
                if (Number.isInteger(seed) && seed >= 0 && seed <= 9999) set({ seed })
              }}
            />
          </StepControl>
          <button onClick={() => set({ seed: (active.seed + 7919) % 10000 })}>
            <Dice5 size={16} />
            Next variation
          </button>
        </div>
      )}
      <Contrast {...props} />
    </section>
  )
}

export function PhotoAdjustments(props: Props) {
  return (
    <div className="bg-studio">
      <Adjustments {...props} />
    </div>
  )
}
const groups = [
  { name: 'Soft', choices: [13, 14, 15, 16, 17, 18] },
  { name: 'Detailed', choices: [6, 7, 8, 9, 10, 11] },
  { name: 'Studio', choices: [19, 20, 21, 22, 23, 24] },
  { name: 'Classic', choices: [12, 0, 1, 2, 3, 4, 5] },
]
export function BackgroundStudio({
  colours,
  prepare,
  ...props
}: Props & { colours: ReactNode; prepare: () => Partial<Page> }) {
  const { page, change, format } = props
  const rights = usePolicy()
  const photo = !!(page.picture || page.background)
  const [tab, group] = useState(
    !photo && page.style >= 19 ? 2 : !photo && page.style >= 6 && page.style <= 11 ? 1 : 0,
  )
  const options = treatment(page, format)
  const pick = (style: number) => {
    const base = { ...prepare(), style, picture: '', background: undefined }
    if (family(style) < 0) return change(base)
    // New choices enable a gentle copy mask. Preserve deliberate edits and
    // size overrides when moving between treatments.
    const artwork = page.artwork ?? { base: { ...defaultsFor(page), mask: 82, ...studioSurface } }
    change({ ...base, artwork })
  }
  const controls = useRef<HTMLDivElement>(null)
  return (
    <div className="bg-studio">
      {photo && <Adjustments {...props} />}
      <div className="bg-label">
        <b>Patterns</b>
        {photo ? (
          <small>Choose a composition</small>
        ) : (
          <button onClick={() => controls.current?.scrollIntoView({ block: 'start' })}>
            <SlidersHorizontal size={15} />
            Adjust pattern
          </button>
        )}
      </div>
      <div className="bg-switch">
        {groups.map((g, j) => (
          <button key={g.name} aria-pressed={j === tab} onClick={() => group(j)}>
            {g.name}
          </button>
        ))}
      </div>
      <div className="gallery bg-grid">
        {groups[tab].choices.map((style) => {
          const selected = !photo && page.style === style
          return (
            <button
              key={style}
              disabled={style !== 12 && !rights.enabled('background.' + style)}
              title={
                style !== 12 && !rights.enabled('background.' + style)
                  ? rights.unlock('background.' + style)
                  : undefined
              }
              aria-pressed={selected}
              className={'tile' + (selected ? ' chosen' : '')}
              onClick={() => pick(style)}
            >
              <Preview
                p={{
                  ...page,
                  style,
                  zoom: options.scale,
                  artwork: {
                    base: page.artwork || selected ? options : { ...options, ...studioSurface },
                  },
                  picture: '',
                  background: undefined,
                }}
                blank
              />
              <span>{families[style]}</span>
            </button>
          )
        })}
      </div>
      {photo && <small>Choosing a pattern replaces the photo on this page.</small>}
      <div ref={controls} className="bg-controls">
        {colours}
        {!photo && family(page.style) >= 0 && <Adjustments {...props} />}
        {!photo && page.style < 6 && rights.enabled('control.background') && (
          <Slider
            name="Pattern scale"
            min={50}
            max={160}
            value={page.zoom}
            set={(zoom, group) => change({ zoom }, true, group)}
          />
        )}
        {!photo && family(page.style) < 0 && <Contrast {...props} />}
      </div>
    </div>
  )
}
