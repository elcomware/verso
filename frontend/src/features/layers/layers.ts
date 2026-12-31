import {validGraphic,type DataGraphic} from '../datagraphics/model.ts'
import { pigments, type ElementPalette } from './elements/elementPalette.ts'
import {validPhotoTone,type PhotoTone} from './photoTone.ts'
import {validProperties, type LayerKind, type LayerProperties} from './properties.ts'
import { validLayerPhoto } from '../media/raster.ts'
import { inFolder, validPath, type Folder, type FolderIndex } from './folderTree.ts'
import { packNames, componentPacks } from '../plans/buildAccess.ts'
import { validFace, type Face } from '../typography/faces.ts'
import type { Page, Locale } from '../projects/model.ts'
import { applyRichStyle, changeRichCase, reviseRichText, validRichStyle, type LetterCase, type RichStyle } from '../typography/richStyle.ts'
export type Field = 'label' | 'title' | 'body' | 'footer'
export type Emphasis = RichStyle
export type Span = Emphasis & { from: number; to: number }
// Fractions of the untrimmed image frame. Cropping never rewrites its pixels.
export type PhotoTrim = { left: number; top: number; right: number; bottom: number }
export type PhotoFeather = { x: number; y: number; toX: number; toY: number; strength: number }
// Provenance for checking reuse. This value never grants access by itself.
export const libraryPacks = [...packNames, ...Object.keys(componentPacks) as (keyof typeof componentPacks)[]] as const
// Projects carry these IDs and colours. The drawing commands stay bundled.
export const decorations = [
  'grid', 'footer', 'capsule', 'panel', 'halftone', 'halftoneFine', 'halftoneBand', 'halftoneShort',
  'lowerDiagonal', 'diagonalField', 'taperedEdge', 'wave', 'swell', 'halfDisc',
  'pinstripe', 'pennant', 'arc', 'spark', 'ticket', 'rosette', 'rail', 'port', 'current', 'echo',
] as const
export type Decoration = typeof decorations[number]
export const allowsCentreTint = (name?:Decoration) => name==='capsule' || name==='panel' || name==='current'
export type Layer = Emphasis & LayerProperties & {
  visual?:DataGraphic
  interaction?: import('../mockup/model.ts').Interaction
  decoration?: Decoration
  // Fractions of a scene. Still images always retain the complete composition.
  window?: { start: number; end: number }
  id: string
  kind: LayerKind
  name?: string
  libraryItem?: string
  libraryPack?: typeof libraryPacks[number]
  // Shape properties scale with the object, even when the whole group is resized.
  cornerRadius?: number
  pen?: {points:number[];width:number}
  strokeWidth?: number
  strokeInk?: string
  outlineOnly?: boolean
  folderId?: string
  folderName?: string
  ancestors?: Folder[]
  textBackground?: string
  photoShade?: boolean
  field?: Field
  en?: string
  fr?: string
  photo?: string
  tone?: PhotoTone
  elementId?: number
  elementPaper?: string
  elementPalette?: ElementPalette
  photoFit?: 'fit' | 'fill'
  mask?: 'ellipse' | 'round' | 'diamond' | 'leftHalf' | 'rightHalf'
  flipX?: boolean
  flipY?: boolean
  trim?: PhotoTrim
  feather?: PhotoFeather
  cropX?: number
  cropY?: number
  zoom?: number
  x?: number
  y?: number
  w?: number
  h?: number
  angle?: number
  opacity?: number
  hidden?: boolean
  // Records which folder hid this otherwise visible layer.
  hiddenBy?: string
  locked?: boolean
  face?: Face
  size?: number
  align?: 'left' | 'center' | 'right'
  tracking?: number
  leading?: number
  runs?: Partial<Record<Locale, Span[]>>
}
export const fields: Field[] = ['label', 'title', 'body', 'footer']
const original: Layer[] = [
  { id: 'brand', kind: 'brand', name: 'Logo' },
  ...fields.map((field, i): Layer => ({
    id: field,
    kind: 'text',
    field,
    name: ['Eyebrow', 'Headline', 'Supporting text', 'Footer'][i],
  })),
]
export function stack(p: Page) {
  return p.layers?.length ? p.layers : original
}
export function content(p: Page, l: Layer, lang: Locale) {
  return l.field ? p[lang][l.field] : (l[lang] ?? '')
}
export function update(p: Page, l: Layer, patch: Partial<Layer>) {
  const fields = 'hidden' in patch ? { ...patch, hiddenBy: undefined } : patch
  return { layers: stack(p).map((a) => (a.id === l.id ? { ...a, ...fields } : a)) }
}
export function inkAt(l: Layer, locale: Locale, index: number): Emphasis {
  const r = l.runs?.[locale]?.find((v) => index >= v.from && index < v.to)
  return {
    typeface: r?.typeface,
    bold: r?.bold ?? l.bold,
    italic: r?.italic ?? l.italic,
    underline: r?.underline ?? l.underline,
    ink: r?.ink ?? l.ink,
    strike: r?.strike ?? l.strike,
    script: r?.script ?? l.script,
    scale: r?.scale ?? l.scale,
    highlight: r?.highlight ?? l.highlight,
  }
}
export function mark(
  l: Layer,
  lang: Locale,
  n: number,
  from: number,
  to: number,
  props: Emphasis,
): Partial<Layer> {
  if (from === to) {
    const runs: Layer['runs'] = {}
    for (const k of ['en', 'fr'] as const) {
      const spans = l.runs?.[k]
      if (!spans) continue
      runs[k] = spans
        .map((r) => {
          const next = { ...r }
          for (const key of Object.keys(props) as (keyof Emphasis)[]) delete next[key]
          return next
        })
        .filter((r) => Object.keys(r).length > 2)
    }
    return { ...props, runs }
  }
  const spans = applyRichStyle(l.runs?.[lang] ?? [], from, Math.min(to, n), props)
  return { runs: { ...l.runs, [lang]: spans } }
}

function replaceText(p: Page, l: Layer, lang: Locale, value: string, runs: Span[]): Partial<Page> {
  const patch: Partial<Layer> = { runs: { ...l.runs, [lang]: runs } }
  if (!l.field) patch[lang] = value
  return { ...update(p, l, patch), ...(l.field ? { [lang]: { ...p[lang], [l.field]: value } } : {}) }
}

export function revise(p: Page, l: Layer, lang: Locale, value: string): Partial<Page> {
  const runs = reviseRichText(l.runs?.[lang] ?? [], content(p, l, lang), value)
  return replaceText(p, l, lang, value, runs)
}

export function letterCase(p: Page, l: Layer, lang: Locale, from: number, to: number, mode: LetterCase) {
  const value = content(p, l, lang)
  const selected = from < to
  const edit = changeRichCase(value, l.runs?.[lang] ?? [], selected ? from : 0, selected ? to : value.length, mode)
  if (edit.text.length > 4000 || edit.runs.length > 256) return
  return { patch: replaceText(p, l, lang, edit.text, edit.runs), end: selected ? edit.to : to }
}

// One validator for shared fields and format-specific copy.
export function validTextRuns(runs: Span[], text: string): boolean {
  if (!Array.isArray(runs) || runs.length > 256) return false
  const splitsPair = (pos: number) => /[\uD800-\uDBFF]/.test(text.charAt(pos - 1)) && /[\uDC00-\uDFFF]/.test(text.charAt(pos))
  let cursor = 0
  for (const r of runs) {
    if (!validRichStyle(r) || 'href' in r || !Number.isInteger(r.from) || !Number.isInteger(r.to) ||
        r.from < cursor || r.to <= r.from || r.to > text.length || splitsPair(r.from) || splitsPair(r.to))
      return false
    cursor = r.to
  }
  return true
}

export function validLayers(p: Page) {
  if (p.layers === undefined) return true
  if (!Array.isArray(p.layers) || !p.layers.length || p.layers.length > 64) return false
  const folders: FolderIndex = new Map()
  const ids = new Set<string>(),
    seen = new Set<string>()
  const okInk = (v?: string) => v === undefined || /^#[0-9a-f]{6}$/i.test(v)
  for (const l of p.layers) {
    if (
      !l ||
      !['text', 'box', 'ellipse', 'line', 'image', 'brand', 'element'].includes(l.kind) ||
      typeof l.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(l.id) ||
      ids.has(l.id) ||
      !validGraphic(l,p.layers) || !validProperties(l) || !validRichStyle(l) || l.typeface !== undefined ||
      (l.kind !== 'text' && [l.highlight, l.strike, l.script, l.scale].some(v => v !== undefined))
    )
      return false
    if (l.pen !== undefined) {
      const pen = l.pen
      if (!pen || l.kind !== 'line' || !Number.isFinite(pen.width) || pen.width <= 0 || pen.width > 1 ||
          !Array.isArray(pen.points) || pen.points.length < 4 || pen.points.length > 4096 ||
          pen.points.length % 2 || !pen.points.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) return false
    }
    ids.add(l.id)
    if (l.libraryItem !== undefined && (typeof l.libraryItem !== 'string' ||
      !/^(component|photo|pattern|graphic|preset|portrait|shape|template)\.[a-zA-Z0-9 ._-]{1,92}$/.test(l.libraryItem))) return false
    if (l.libraryPack !== undefined && !libraryPacks.includes(l.libraryPack)) return false
    if ([l.cornerRadius, l.strokeWidth, l.strokeInk, l.outlineOnly].some(v => v !== undefined)) {
      if (l.kind !== 'box' && l.kind !== 'ellipse') return false
      if (l.strokeInk !== undefined && (typeof l.strokeInk !== 'string' || !okInk(l.strokeInk))) return false
      if (l.outlineOnly !== undefined && typeof l.outlineOnly !== 'boolean') return false
      if (l.outlineOnly && !l.strokeWidth) return false
    }
    if (l.window !== undefined) {
      const w = l.window
      if (!w || Object.keys(w).length !== 2 || !Number.isFinite(w.start) ||
          !Number.isFinite(w.end) || w.start < 0 || w.end > 1 || w.start > w.end) return false
    }
    if (l.decoration !== undefined && (l.kind !== 'box' || !decorations.includes(l.decoration) ||
      l.photoShade !== undefined || l.cropX !== undefined || l.cropY !== undefined || l.zoom !== undefined ||
      'd' in l || 'paths' in l || 'svg' in l || 'gradient' in l)) return false
    if (l.elementPaper !== undefined && (
      (l.kind !== 'element' && !allowsCentreTint(l.decoration)) || typeof l.elementPaper !== 'string' || !okInk(l.elementPaper)
    )) return false
    if (l.kind === 'element') {
      // The saved ID selects a bundled path set. Never interpret project-supplied geometry.
      const n = l.elementId
      if ('d' in l || 'paths' in l || 'svg' in l || 'gradient' in l) return false
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 244 || !l.ink ||
        l.cropX !== undefined || l.cropY !== undefined || l.zoom !== undefined) return false
      if (l.elementPalette !== undefined) {
        const map=l.elementPalette
        if(!map || typeof map!=='object' || Array.isArray(map) || !pigments[n] ||
          Object.keys(map).length>24 || Object.entries(map).some(([key,value]) =>
            !/^#[0-9A-F]{6}$/.test(key) || key==='#142F3A' || typeof value!=='string' || !okInk(value)))return false
      }
    } else if (l.elementId !== undefined || l.elementPalette!==undefined) return false
    if (l.photoShade !== undefined && (l.kind !== 'box' || typeof l.photoShade !== 'boolean')) return false
    if (
      l.textBackground !== undefined &&
      (l.kind !== 'text' || typeof l.textBackground !== 'string' || !okInk(l.textBackground))
    )
      return false
    if (!validPath(l, folders)) return false
    if (l.hiddenBy !== undefined && (!l.hidden || typeof l.hiddenBy !== 'string' || !inFolder(l, l.hiddenBy)))
      return false
    if (l.field && (!fields.includes(l.field) || seen.has(l.field) || l.kind !== 'text')) return false
    if (l.field) seen.add(l.field)
    if (l.tone !== undefined && (l.kind !== 'image' || !validPhotoTone(l.tone))) return false
    if (l.kind === 'image' ? !validLayerPhoto(l.photo) : l.photo !== undefined) return false
    if (
      (l.kind !== 'image' && [l.photoFit, l.mask, l.flipX, l.flipY].some((v) => v !== undefined)) ||
      (l.photoFit !== undefined && !['fit', 'fill'].includes(l.photoFit)) ||
      (l.mask !== undefined && !['ellipse', 'round', 'diamond', 'leftHalf', 'rightHalf'].includes(l.mask)) ||
      [l.flipX, l.flipY].some((v) => v !== undefined && typeof v !== 'boolean')
    ) return false
    const { trim, feather } = l
    const fraction = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1
    if (trim !== undefined && (
      l.kind !== 'image' || !trim ||
      ![trim.left, trim.top, trim.right, trim.bottom].every(fraction) ||
      trim.left + trim.right > 0.98 || trim.top + trim.bottom > 0.98
    )) return false
    if (feather !== undefined && (
      l.kind !== 'image' || !feather ||
      ![feather.x, feather.y, feather.toX, feather.toY, feather.strength].every(fraction) ||
      (feather.x === feather.toX && feather.y === feather.toY)
    )) return false
    if (
      (l.align && !['left', 'center', 'right'].includes(l.align)) ||
      (l.face !== undefined && !validFace(l.face))
    )
      return false
    if (l.name !== undefined && (typeof l.name !== 'string' || l.name.length > 60)) return false
    if (![l.hidden, l.locked].every((v) => v === undefined || typeof v === 'boolean')) return false
    for (const [key, min, max] of [
      ['x', 0, 1],
      ['y', 0, 1],
      ['w', 0.01, 1],
      ['h', 0.001, 1],
      ['size', 8, 400],
      ['angle', -180, 180],
      ['tracking', -24, 24],
      ['leading', 0.8, 2.5],
      ['opacity', 0, 1],
      ['cornerRadius', 0, 50],
      ['strokeWidth', 0, 50],
      ['cropX', 0, 1],
      ['cropY', 0, 1],
      ['zoom', 1, 4],
    ] as const) {
      const val = l[key]
      if (val !== undefined && (!Number.isFinite(val) || val < min || val > max)) return false
    }
    if (
      l.runs !== undefined &&
      (!l.runs ||
        typeof l.runs !== 'object' ||
        Array.isArray(l.runs) ||
        Object.keys(l.runs).some((k) => !['en', 'fr'].includes(k) || l.kind !== 'text'))
    )
      return false
    for (const lang of ['en', 'fr'] as const) {
      const s = content(p, l, lang)
      if (typeof s !== 'string' || s.length > 4000) return false
      if (!validTextRuns(l.runs?.[lang] ?? [], s)) return false
    }
  }
  return true
}
