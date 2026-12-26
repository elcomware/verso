import type { Page, Copy } from './model.ts'

export interface Brand {
  name: string
  logo: string
  accent: string
  ink: string
  paper: string
  font: 'Inter' | 'Montserrat' | 'LiberationSerif'
  heading?: 'Inter' | 'Montserrat' | 'LiberationSerif'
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
export const validBrand = (b: Brand) =>
  !!b &&
  validName(b.name) &&
  ['Inter', 'Montserrat', 'LiberationSerif'].includes(b.font) &&
  (b.heading === undefined || ['Inter', 'Montserrat', 'LiberationSerif'].includes(b.heading)) &&
  typeof b.logo === 'string' &&
  (!b.logo || /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(b.logo)) &&
  [b.ink, b.accent, b.paper].every((v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v))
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
