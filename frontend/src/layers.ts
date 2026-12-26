import type { Page, Locale } from './model.ts'
export type Field = 'label' | 'title' | 'body' | 'footer'
export type Emphasis = { bold?: boolean; italic?: boolean; underline?: boolean; ink?: string }
export type Span = Emphasis & { from: number; to: number }
// Fractions of the untrimmed image frame. Cropping never rewrites its pixels.
export type PhotoTrim = { left: number; top: number; right: number; bottom: number }
export type PhotoFeather = { x: number; y: number; toX: number; toY: number; strength: number }
export type Layer = Emphasis & {
  // Fractions of a scene. Still images always retain the complete composition.
  window?: { start: number; end: number }
  id: string
  kind: 'text' | 'box' | 'ellipse' | 'line' | 'image' | 'brand'
  name?: string
  folderId?: string
  folderName?: string
  textBackground?: string
  photoShade?: boolean
  field?: Field
  en?: string
  fr?: string
  photo?: string
  photoFit?: 'fit' | 'fill'
  mask?: 'ellipse' | 'round' | 'diamond'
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
  locked?: boolean
  face?: 'CormorantGaramond' | 'DM' | 'Display' | 'Narrow' | 'Montserrat' | 'Inter' | 'LiberationSerif'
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
  return { layers: stack(p).map((a) => (a.id === l.id ? { ...a, ...patch } : a)) }
}
export function inkAt(l: Layer, locale: Locale, index: number): Emphasis {
  const r = l.runs?.[locale]?.find((v) => index >= v.from && index < v.to)
  return {
    bold: r?.bold ?? l.bold,
    italic: r?.italic ?? l.italic,
    underline: r?.underline ?? l.underline,
    ink: r?.ink ?? l.ink,
  }
}
function compress(chars: Emphasis[]) {
  const spans: Span[] = []
  for (let i = 0; i < chars.length; i++) {
    const a = chars[i]
    if (Object.values(a).every((v) => v === undefined)) continue
    const prev = spans.at(-1)
    if (
      prev &&
      prev.to === i &&
      prev.ink === a.ink &&
      prev.bold === a.bold &&
      prev.italic === a.italic &&
      prev.underline === a.underline
    )
      prev.to++
    else spans.push({ ...a, from: i, to: i + 1 })
  }
  return spans
}
function expand(n: number, spans: Span[] = []) {
  const chars: Emphasis[] = Array.from({ length: n }, () => ({}))
  for (const { from, to, ...a } of spans) chars.fill(a, from, to)
  return chars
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
    for (const k of ['en', 'fr'] as const)
      runs[k] = l.runs?.[k]
        ?.map((r) => {
          const next = { ...r }
          for (const key of Object.keys(props) as (keyof Emphasis)[]) delete next[key]
          return next
        })
        .filter((r) => Object.keys(r).length > 2)
    return { ...props, runs }
  }
  const chars = expand(n, l.runs?.[lang])
  for (let i = from; i < Math.min(to, n); i++) chars[i] = { ...chars[i], ...props }
  return { runs: { ...l.runs, [lang]: compress(chars) } }
}
export function revise(p: Page, l: Layer, lang: Locale, value: string): Partial<Page> {
  const before = content(p, l, lang)
  let start = 0,
    end = 0
  while (start < before.length && before[start] === value[start]) start++
  while (
    end < Math.min(before.length, value.length) - start &&
    before.at(-1 - end) === value.at(-1 - end)
  )
    end++
  const ch = expand(before.length, l.runs?.[lang])
  const inherit = ch[Math.max(0, start - 1)] ?? {}
  const result = [
    ...ch.slice(0, start),
    ...Array(value.length - start - end).fill(inherit),
    ...ch.slice(before.length - end),
  ]
  const patch: Partial<Layer> = { runs: { ...l.runs, [lang]: compress(result) } }
  if (!l.field) patch[lang] = value
  return { ...update(p, l, patch), ...(l.field ? { [lang]: { ...p[lang], [l.field]: value } } : {}) }
}
export function validLayers(p: Page) {
  if (p.layers === undefined) return true
  if (!Array.isArray(p.layers) || !p.layers.length || p.layers.length > 64) return false
  const folders = new Map<string, string>()
  const ids = new Set<string>(),
    seen = new Set<string>()
  const okInk = (v?: string) => v === undefined || /^#[0-9a-f]{6}$/i.test(v)
  const validFlags = (l: Emphasis) =>
    okInk(l.ink) &&
    [l.bold, l.italic, l.underline].every((v) => v === undefined || typeof v === 'boolean')
  for (const l of p.layers) {
    if (
      !l ||
      !['text', 'box', 'ellipse', 'line', 'image', 'brand'].includes(l.kind) ||
      typeof l.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(l.id) ||
      ids.has(l.id) ||
      !validFlags(l)
    )
      return false
    ids.add(l.id)
    if (l.window !== undefined) {
      const w = l.window
      if (!w || Object.keys(w).length !== 2 || !Number.isFinite(w.start) ||
          !Number.isFinite(w.end) || w.start < 0 || w.end > 1 || w.start > w.end) return false
    }
    if (l.photoShade !== undefined && (l.kind !== 'box' || typeof l.photoShade !== 'boolean')) return false
    if (
      l.textBackground !== undefined &&
      (l.kind !== 'text' || typeof l.textBackground !== 'string' || !okInk(l.textBackground))
    )
      return false
    if (l.folderId !== undefined || l.folderName !== undefined) {
      if (
        typeof l.folderId !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(l.folderId) ||
        typeof l.folderName !== 'string' ||
        l.folderName.trim() === '' ||
        l.folderName.length > 60 ||
        (folders.has(l.folderId) && folders.get(l.folderId) !== l.folderName)
      )
        return false
      folders.set(l.folderId, l.folderName)
    }
    if (l.field && (!fields.includes(l.field) || seen.has(l.field) || l.kind !== 'text')) return false
    if (l.field) seen.add(l.field)
    if (
      l.kind === 'image'
        ? typeof l.photo !== 'string' || !l.photo.startsWith('data:image/jpeg;base64,')
        : l.photo !== undefined
    )
      return false
    if (
      (l.kind !== 'image' && [l.photoFit, l.mask, l.flipX, l.flipY].some((v) => v !== undefined)) ||
      (l.photoFit !== undefined && !['fit', 'fill'].includes(l.photoFit)) ||
      (l.mask !== undefined && !['ellipse', 'round', 'diamond'].includes(l.mask)) ||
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
      (l.face &&
        ![
          'Inter',
          'Montserrat',
          'LiberationSerif',
          'DM',
          'Display',
          'Narrow',
          'CormorantGaramond',
        ].includes(l.face))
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
      const runs = l.runs?.[lang] ?? []
      if (!Array.isArray(runs) || runs.length > 256) return false
      let i = 0
      for (const r of runs) {
        if (
          !Number.isInteger(r.from) ||
          !Number.isInteger(r.to) ||
          r.from < i ||
          r.to <= r.from ||
          r.to > s.length ||
          !validFlags(r)
        )
          return false
        i = r.to
      }
    }
  }
  return true
}
