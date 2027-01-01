import { validFace, type Face } from '../typography/faces.ts'
import type { Page, Copy } from '../projects/model.ts'

export interface Brand {
  name: string
  logo: string
  accent: string
  ink: string
  paper: string
  font: Face
  heading?: Face
  labelStyle?: {face:Face;bold:boolean}
  extraSwatches?: string[]
}
export interface Background {
  name: string
  src: string
}
export interface Pack extends PackRevision {
  id: string
  previous?: PackRevision
}
export interface PackRevision {
  version?: number
  name: string
  backgrounds: Background[]
}
export interface Library {
  studio?: { wordmark: string; logo: string }
  brand: Brand | null
  packs: Pack[]
}

export const neutral: Brand = {
  name: 'Personal',
  logo: '',
  accent: '#85878B',
  ink: '#202226',
  paper: '#FAF9F6',
  font: 'Inter',
}
export function mix(a: string, b: string, t: number) {
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function contrast(a: string, b: string) {
  function l(c: string) {
    return [1, 3, 5]
      .map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0)
  }
  const x = l(a) + 0.05,
    y = l(b) + 0.05
  return Math.max(x, y) / Math.min(x, y)
}
export function readable(b: Brand, light: boolean) {
  const base = light ? b.paper : b.ink,
    target = light ? b.ink : b.paper
  for (let s = 0; s < 11; s++) {
    const ink = mix(b.accent, target, s / 10)
    if (contrast(ink, base) >= 4.5) return ink
  }
  return target
}
export const validName = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 80
export const maxExtraSwatches=13
const isHex=(value:unknown):value is string => typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value)
// Preserve role values and authored order. Extra colours never acquire a role
// or affect automatic recolouring, and case is ignored only for uniqueness.
export function brandSwatches(b:Brand):string[]{
  const seen=new Set<string>()
  return [b.ink,b.accent,b.paper,...(b.extraSwatches??[])].filter(c=>{
    const key=c.toLowerCase()
    if(seen.has(key))return false
    seen.add(key);return true
  })
}
export function validExtraSwatches(roles:string[],extra:unknown){
  if(extra==null)return true // absent (legacy) or JSON null means no extras
  if(!Array.isArray(extra)||extra.length>maxExtraSwatches||!extra.every(isHex))return false
  const seen=new Set(roles.map(c=>c.toLowerCase()))
  return extra.every(c=>{
    const key=c.toLowerCase()
    if(seen.has(key))return false
    seen.add(key);return true
  })
}
// The optional label role is only applied to actual label fields or explicitly
// inserted brand labels. Old documents retain their previous body-font fallback.
export function brandFieldFace(brand:Brand|undefined,field?:string):Face|undefined{
  return field==='label'&&brand?.labelStyle ? brand.labelStyle.face :
    field==='title' ? brand?.heading??brand?.font : brand?.font
}
export function validLabelStyle(value:unknown):boolean{
  if(value==null)return true
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const s=value as Record<string,unknown>
  return Object.keys(s).length===2&&validFace(s.face)&&typeof s.bold==='boolean'
}
export function sameBrand(a:Brand,b:Brand){
  return (['name','logo','accent','ink','paper','font','heading'] as const).every(k=>a[k]===b[k])&&
    a.labelStyle?.face===b.labelStyle?.face&&a.labelStyle?.bold===b.labelStyle?.bold&&
    JSON.stringify(a.extraSwatches??[])===JSON.stringify(b.extraSwatches??[])
}
// Extended profiles predate portable extra swatches. Retain their named rows
// in the profile, derive only unique non-role values for the page snapshot.
export function brandWithPalette(b:Brand,colours:{hex:string;role?:'ink'|'accent'|'paper'}[]):Brand{
  const {extraSwatches:previous,...next}=b
  for(const c of colours)if(c.role)next[c.role]=c.hex
  const seen=new Set([next.ink,next.accent,next.paper].map(c=>c.toLowerCase()))
  const extraSwatches=colours.filter(c=>!c.role&&isHex(c.hex)).map(c=>c.hex).filter(c=>{
    const key=c.toLowerCase()
    if(seen.has(key))return false
    seen.add(key);return true
  })
  return extraSwatches.length?{...next,extraSwatches}:next
}
export const validBrand = (b: Brand) =>
  !!b &&
  validName(b.name) &&
  validFace(b.font) &&
  (b.heading === undefined || validFace(b.heading)) && validLabelStyle(b.labelStyle) &&
  typeof b.logo === 'string' &&
  (!b.logo || /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(b.logo)) &&
  [b.ink, b.accent, b.paper].every(isHex) && validExtraSwatches([b.ink,b.accent,b.paper],b.extraSwatches)
export const validBackground = (v: Background) =>
  !!v &&
  validName(v.name) &&
  typeof v.src === 'string' &&
  /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(v.src)
// Replacing a kit changes shared colours, type and logo data even if the
// layer object itself is untouched. Leave that page intact when locked.
export function brandLocked(p: Page): boolean {
  return !!p.layers?.some(l => l.locked && (l.kind === 'brand' || l.id === 'wordmark' || !!l.field))
}
export function withBrand(p: Page, brand: Brand): Page {
  if (brandLocked(p)) return p
  const revise = (copy: Copy) => ({
    ...copy,
    footer:
      !copy.footer || copy.footer === 'elcomware.com' || copy.footer === p.brand?.name
        ? brand.name === neutral.name
          ? ''
          : brand.name
        : copy.footer,
  })
  const en = revise(p.en),
    fr = revise(p.fr)
  return {
    ...p,
    brand,
    logo: brand.logo ? 'full' : 'none',
    en,
    fr,
    ...(p.layers
      ? {
          layers: p.layers.map((l) => {
            if (l.kind === 'brand') return l
            if (l.field !== 'footer' || !l.runs) return l
            const runs = { ...l.runs }
            if (en.footer !== p.en.footer) delete runs.en
            if (fr.footer !== p.fr.footer) delete runs.fr
            return { ...l, runs }
          }),
        }
      : {}),
  }
}
