import { renderFace } from './fonts/localFonts.ts'
import { correctionMarks } from './features/spelling/correction.ts'
import { validFace, type Face } from './fonts/faces.ts'
import type { CSSProperties } from 'react'

// Offsets follow DOM selection and textarea conventions (UTF-16). A percentage
// scales the surrounding font, so changing the typeface or output format
// preserves the hierarchy of a paragraph. Links apply to article runs only.
export type RichStyle = {
  typeface?: Face
  bold?: boolean
  italic?: boolean
  underline?: boolean
  ink?: string
  highlight?: string
  strike?: boolean
  script?: 'sub' | 'super'
  scale?: number
}
type Attributes = RichStyle & { href?: string }
export type RichRun = Attributes & { from: number; to: number }
export type LetterCase = 'upper' | 'lower' | 'title'
export function validRichStyle(style: RichStyle) {
  const colour = (v?: string) => v === undefined || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))
  return !!style && typeof style === 'object' && !Array.isArray(style) &&
    (style.typeface === undefined || validFace(style.typeface)) &&
    colour(style.ink) && colour(style.highlight) &&
    [style.bold, style.italic, style.underline, style.strike].every(v => v === undefined || typeof v === 'boolean') &&
    (style.scale === undefined || (Number.isInteger(style.scale) && style.scale >= 50 && style.scale <= 300)) &&
    (style.script === undefined || style.script === 'sub' || style.script === 'super')
}

export function richCSS(style: RichStyle): CSSProperties {
  const decoration = [style.underline && 'underline', style.strike && 'line-through'].filter(Boolean).join(' ')
  return {
    ...(style.bold !== undefined && { fontWeight: style.bold ? 700 : 400 }),
    ...(style.italic !== undefined && { fontStyle: style.italic ? 'italic' : 'normal' }),
    ...(decoration && { textDecoration: decoration }),
    ...(style.typeface && validFace(style.typeface) && { fontFamily: renderFace(style.typeface) }),
    ...(style.ink && { color: style.ink }),
    ...(style.highlight && { backgroundColor: style.highlight }),
    ...(style.script && { verticalAlign: style.script }),
    ...((style.scale || style.script) && { fontSize: (style.scale ?? 100) * (style.script ? 0.7 : 1) + '%' }),
  }
}

const keys = ['typeface', 'bold', 'italic', 'underline', 'ink', 'highlight', 'strike', 'script', 'scale', 'href'] as const
const empty = {}
function expand(n: number, runs: RichRun[]) {
  const data: Attributes[] = new Array(n).fill(empty)
  for (const { from, to, ...style } of runs) data.fill(style, from, to)
  return data
}
function compress(data: Attributes[]) {
  const runs: RichRun[] = []
  for (let i = 0; i < data.length; i++) {
    const style = data[i]
    if (style === empty) continue
    const last = runs.at(-1)
    if (last && last.to === i && keys.every(k => last[k] === style[k])) last.to++
    else {
      const span: RichRun = { from: i, to: i + 1 }
      for (const key of keys) if (style[key] !== undefined) Object.assign(span, { [key]: style[key] })
      if (Object.keys(span).length > 2) runs.push(span)
    }
  }
  return runs
}

export function applyRichStyle(runs: RichRun[], from: number, to: number, patch: Attributes): RichRun[] {
  if (from >= to) return runs
  const data = expand(Math.max(to, runs.at(-1)?.to ?? 0), runs)
  for (let i = from; i < to; i++) data[i] = { ...data[i], ...patch }
  return compress(data)
}

export function reviseRichText(runs: RichRun[], before: string, after: string): RichRun[] {
  if (!runs.length || before === after) return runs
  let start = 0, end = 0
  while (start < before.length && before[start] === after[start]) start++
  while (end < Math.min(before.length, after.length) - start && before.at(-1-end) === after.at(-1-end)) end++
  const original = expand(before.length, runs)
  const correction = correctionMarks(before, after, original)
  if (correction) return compress(correction)
  const inherit = original[Math.max(0, start - 1)] ?? empty
  return compress([
    ...original.slice(0, start),
    ...new Array(after.length - start - end).fill(inherit),
    ...original.slice(before.length - end),
  ])
}

// Case mapping can expand a letter into several UTF-16 units, e.g. Straße →
// STRASSE. Carry the original styling onto every new unit and shift later runs.
export function changeRichCase(text: string, runs: RichRun[], from: number, to: number, mode: LetterCase) {
  const data = expand(text.length, runs)
  const out = data.slice(0, from)
  let result = '', cursor = from, first = true
  for (const char of text.slice(from, to)) {
    const mapped = mode === 'upper' || (mode === 'title' && first) ? char.toUpperCase() : char.toLowerCase()
    result += mapped
    for (let i = 0; i < mapped.length; i++) out.push(data[cursor])
    if (!/\p{M}/u.test(char)) first = !/[\p{L}\p{N}’']/u.test(char)
    cursor += char.length
  }
  return {
    text: text.slice(0, from) + result + text.slice(to),
    runs: compress(out.concat(data.slice(to))),
    to: from + result.length,
  }
}
