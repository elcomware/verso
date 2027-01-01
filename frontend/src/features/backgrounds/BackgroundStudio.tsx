import { PackMotifs } from '../packs/PackMotifs'
import { motifState } from './motifLayers'
import { usePolicy } from '../../app/Policy'
import { StepControl } from '../../ui/StepControl'
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Dice5, RefreshCcw, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { Preview } from '../rendering/Preview'
import { neutral } from '../brand/brand'
import { families, formatInfo, type Format, type Page, type Locale } from '../projects/model'
import { paint, pattern } from '../rendering/render'
import {
  apertures,
  changePart,
  clearStyle,
  examples,
  originalPart,
  pieces,
  type Part,
  type Parts,
} from '../rendering/artParts'
import { compose } from '../rendering/scene'
import { measureCopy } from '../rendering/artGuard'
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
} from '../rendering/artwork'
import {overviewPatterns,patternGroups as groups} from './backgroundShelf'
import './backgroundStudio.css'

// This selection belongs to the open tool, not the document or its undo log.
// The wide editor and the compact drawer mount separate inspector trees.
type PatternView = { open: boolean; index?: number; solo: boolean }

export function usePatternView(active: boolean, page: Page, format: Format) {
  const key = active ? [page.id, page.style, format, !!page.artwork?.sizes?.[format]].join('/') : ''
  const [state, set] = useState<PatternView & { key: string }>({ key, open: false, solo: false })
  if (state.key !== key) set({ key, open: false, solo: false })
  const update = (patch: Partial<PatternView>) =>
    set(current => current.key === key ? { ...current, ...patch } : current)
  return { state, update }
}

type Props = {
  patternView?: ReturnType<typeof usePatternView>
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

// A small, exact-aspect canvas inside the inspector leaves the document
// selection alone. Moving a component commits once, when the pointer lifts.
function PatternParts({
  page,
  format,
  locale,
  parts,
  commit,
  patternView,
}: Pick<Props, 'page' | 'format' | 'locale'> & {
  patternView: ReturnType<typeof usePatternView>
  parts?: Parts
  commit: (parts?: Parts, group?: symbol) => void
}) {
  const fr = locale === 'fr'
  const lang = fr ? 1 : 0
  const [example, recipe] = examples[page.style]!
  const labels = pieces[page.style]!
  const { state: { index = example, solo, open }, update: setView } = patternView
  const [preview, show] = useState<Part>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; start: Part } | undefined>(undefined)
  const id = page.style + '/' + index
  const hint = useId()
  const current = parts?.[id] ?? originalPart
  const part = preview ?? current
  const update = (changes: Partial<Part>, group?: symbol) =>
    commit(changePart(parts, id, { ...current, ...changes }), group)
  const clamp = (value: number) => Math.max(-75, Math.min(75, Math.round(value)))
  const position = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const { width, height } = e.currentTarget.getBoundingClientRect()
    return {
      ...d.start,
      x: clamp(d.start.x + ((e.clientX - d.x) * 100) / width),
      y: clamp(d.start.y + ((e.clientY - d.y) * 100) / height),
    }
  }
  const [w, h] = formatInfo(format)
  useEffect(() => {
    if (!open || !canvas.current) return
    const cv = canvas.current
    const scale = Math.min(600 / w, 400 / h)
    cv.width = Math.round(w * scale)
    cv.height = Math.round(h * scale)
    const ctx = cv.getContext('2d')!
    // Match the renderer's 1080-unit design space, including surface grain.
    const logicalHeight = (1080 * h) / w
    ctx.scale(cv.width / 1080, cv.height / logicalHeight)
    const visible = { ...parts }
    if (preview) visible[id] = preview
    if (solo)
      labels.forEach((_, i) => {
        if (i !== index) visible[page.style + '/' + i] = { ...originalPart, opacity: 0 }
      })
    // A high-contrast proof helps locate translucent paths on a dark
    // background. Neither colours nor visibility here enter project history.
    const display = {
      ...page,
      ...(solo && { light: true, brand: { ...neutral, accent: '#075448' } }),
      ...tune(page, format, {
        parts: visible,
        ...(solo && { material: 'plain', role: 'accent', intensity: 100 }),
      }),
    }
    pattern(ctx, display, 1080, logicalHeight, 0, format)
  }, [page, format, w, h, preview, parts, solo, index, id, labels, open])
  return (
    <details className="bg-parts" open={open} onToggle={(e) => setView({ open: e.currentTarget.open })}>
      <summary data-access="action.backgrounds.edit_pattern_shapes">{fr ? 'Modifier les formes' : 'Edit pattern shapes'}</summary>
      {open && (
        <div className="bg-part-body">
          <div className="bg-pair">
            <label>
              {fr ? 'Forme' : 'Shape'}
              <select data-access="action.backgrounds.shape"
                aria-label={fr ? 'Forme' : 'Shape'}
                value={index}
                onChange={(e) => setView({ index: +e.target.value })}
              >
                {labels.map((name, i) => (
                  <option key={i} value={i}>
                    {name[lang]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fr ? 'Découpe' : 'Shape mask'}
              <select data-access="action.backgrounds.shape_mask"
                aria-label={fr ? 'Découpe' : 'Shape mask'}
                value={part.mask}
                onChange={(e) => update({ mask: e.target.value as Part['mask'] })}
              >
                {Object.entries(apertures).map(([mask, name]) => (
                  <option key={mask} value={mask}>
                    {name[lang]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <canvas
            tabIndex={0}
            role="group"
            aria-describedby={hint}
            ref={canvas}
            style={{ width: Math.min(310, (174 * w) / h), aspectRatio: w + '/' + h }}
            aria-label={(fr ? 'Déplacer ' : 'Move ') + labels[index][lang]}
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary || drag.current) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: current }
            }}
            onPointerMove={(e) => {
              const next = position(e)
              if (next) show(next)
            }}
            onPointerUp={(e) => {
              const next = position(e)
              if (next && (next.x !== current.x || next.y !== current.y)) update(next)
            }}
            onLostPointerCapture={(e) => {
              if (drag.current?.id === e.pointerId) {
                drag.current = undefined
                show(undefined)
              }
            }}
            onKeyDown={(e) => {
              if (!e.key.startsWith('Arrow') || e.ctrlKey || e.metaKey || e.altKey) return
              e.preventDefault()
              e.stopPropagation()
              const d = e.shiftKey ? 10 : 1
              update({
                x: clamp(part.x + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0)),
                y: clamp(part.y + (e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0)),
              })
            }}
          />
          <small id={hint}>
            {fr
              ? 'Faites glisser la forme ou utilisez les flèches. Maj multiplie le pas par dix.'
              : 'Drag or use the arrow keys. Hold Shift for 10% steps.'}
          </small>
          <label className="bg-local">
            <input type="checkbox" checked={solo} onChange={(e) => setView({ solo: e.target.checked })} />
            {fr ? 'Isoler dans l’aperçu' : 'Show only this shape in preview'}
          </label>
          <Slider
            name={fr ? 'Décalage X' : 'X offset'}
            value={part.x}
            min={-75}
            max={75}
            set={(x, g) => update({ x }, g)}
          />
          <Slider
            name={fr ? 'Décalage Y' : 'Y offset'}
            value={part.y}
            min={-75}
            max={75}
            set={(y, g) => update({ y }, g)}
          />
          <Slider
            name="Rotation"
            value={part.angle}
            min={-180}
            max={180}
            unit="°"
            set={(angle, g) => update({ angle }, g)}
          />
          <Slider
            name={fr ? 'Échelle' : 'Shape scale'}
            value={part.scale}
            min={25}
            max={200}
            set={(scale, g) => update({ scale }, g)}
          />
          <Slider
            name={fr ? 'Opacité' : 'Opacity'}
            value={part.opacity}
            set={(opacity, g) => update({ opacity }, g)}
          />
          <div className="bg-label">
            <button type="button" disabled={!parts?.[id]} onClick={() => commit(changePart(parts, id))}>
              {fr ? 'Rétablir la forme' : 'Reset shape'}
            </button>
            {index === example && (
              <button data-access="action.backgrounds.use_example" type="button" onClick={() => update(recipe)}>
                {fr ? 'Appliquer l’exemple' : 'Use example'}
              </button>
            )}
          </div>
        </div>
      )}
    </details>
  )
}

function Adjustments(props: Props) {
  const { page, change, format } = props
  const rights = usePolicy()
  const active = treatment(page, format)
  const local = !!page.artwork?.sizes?.[format]
  const photo = !!(page.picture || page.background)
  const set = (patch: Partial<Treatment>, group?: symbol) => change(tune(page, format, patch), true, group)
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
              ...(!photo && { ...studioSurface, parts: clearStyle(active.parts, page.style) }),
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
          {props.patternView && pieces[page.style] && rights.enabled('background.' + page.style) && (
            <PatternParts
              key={[page.id, page.style, format, local].join('/')}
              {...props}
              patternView={props.patternView}
              parts={active.parts}
              commit={(parts, g) => set({ parts }, g)}
            />
          )}
          <div className="bg-pair">
            <label>
              Anchor
              <select data-access="action.backgrounds.anchor"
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
              <select data-access="action.backgrounds.colour_role"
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
              <select data-access="action.backgrounds.surface"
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
                <option value="auto">{props.locale === 'fr' ? 'Selon le motif' : 'Match pattern'}</option>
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
          <Slider name="Intensity" value={active.intensity} set={(intensity, g) => set({ intensity }, g)} />
        </>
      )}
      <Slider name="Text mask" value={active.mask} set={(mask, g) => set({ mask }, g)} />
      {!photo && (
        <div className="bg-seed">
          <span>Seed</span>
          <StepControl name="Seed" value={active.seed} min={0} max={9999} change={(seed) => set({ seed })}>
            <input data-access="action.backgrounds.seed"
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
export function BackgroundStudio({
  colours,
  prepare,
  compact=false,
  query='',
  ...props
}: Props & { patternView: ReturnType<typeof usePatternView>; colours: ReactNode; prepare: () => Partial<Page>; compact?:boolean; query?:string }) {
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
  const [motifs, displayMotifs] = useState(() => !!motifState(page).current)
  const allowMotifs = rights.enabled('packs') && rights.enabled('tool.templates') &&
    rights.enabled('tool.graphics') && rights.enabled('control.background') && rights.can('projects.write')
  const fr = props.locale === 'fr' || rights.fr
  const [expanded,expand]=useState(()=>!compact||!!motifState(page).current)
  useEffect(()=>{if(compact&&query.trim())expand(false)},[compact,query])
  const renderPattern=(style:number) => {
    const selected = !photo && page.style === style
    return (
      <button
        key={style}
        data-access={style===12?undefined:'background.'+style}
        title={style !== 12 && !rights.enabled('background.' + style) ? rights.unlock('background.' + style) : undefined}
        aria-pressed={selected}
        className={'tile' + (selected ? ' chosen' : '')}
        onClick={() => {
          if(style!==12&&!rights.requireAccess('background.'+style))return
          const index=groups.findIndex(g=>g.choices.some(choice=>choice===style))
          if(index>=0)group(index)
          if(compact)displayMotifs(false)
          pick(style)
        }}
      >
        <Preview p={{...page,style,zoom:options.scale,
          artwork:{base:page.artwork||selected?options:{...options,...studioSurface}},
          picture:'',background:undefined}} blank/>
        <span>{families[style]}</span>
      </button>
    )
  }
  if(compact&&!expanded){
    const choices=overviewPatterns(query)
    return <div className="bg-studio bg-pattern-overview">
      <div className="gallery bg-grid">{choices.map(renderPattern)}</div>
      {!choices.length&&<small role="status">{fr?'Aucun motif correspondant.':'No matching textures.'}</small>}
      <button type="button" className="lineBtn" onClick={()=>expand(true)}>
        <SlidersHorizontal/>{fr?'Tous les motifs et réglages':'All patterns and adjustments'}
      </button>
    </div>
  }
  return (
    <div className="bg-studio">
      {compact&&<button type="button" className="lineBtn" onClick={()=>expand(false)}>{fr?'Retour à l’aperçu des motifs':'Back to texture overview'}</button>}
      {allowMotifs && <div className="bg-source">
        <button data-access="action.backgrounds.patterns" aria-pressed={!motifs} onClick={() => displayMotifs(false)}>{fr ? 'Motifs' : 'Patterns'}</button>
        <button data-access="action.backgrounds.pack_motifs" aria-pressed={motifs} onClick={() => displayMotifs(true)}>{fr ? 'Motifs des packs' : 'Pack motifs'}</button>
      </div>}
      {allowMotifs && motifs ? (
        <PackMotifs page={page} format={format} change={change} prepare={prepare} fr={fr} />
      ) : (
        <>
          {photo && <Adjustments {...props} />}
          <div className="bg-label">
            {!allowMotifs && <b>Patterns</b>}
            {photo ? (
              <small>Choose a composition</small>
            ) : (
              <button data-access="action.backgrounds.adjust_pattern" onClick={() => controls.current?.scrollIntoView({ block: 'start' })}>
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
            {groups[tab].choices.map(renderPattern)}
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
        </>
      )}
    </div>
  )
}
