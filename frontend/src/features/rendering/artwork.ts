import { validParts, type Parts } from './artParts.ts'
import { validFormat } from '../projects/formats.ts'
import type { Format, Page } from '../projects/model.ts'

// Persisted IDs 0–11 and Solid (12) predate these second compositions.
// A family pairs the original plate with a quieter treatment of the same shape.
export const studies = [
  {
    name: 'Fold',
    purpose: 'Finance, business reports and product releases',
    focal: 'Folded planes',
    copy: 'Keep numbers clear of the diagonal seam.',
  },
  {
    name: 'Reed',
    purpose: 'Architecture, music and cultural programmes',
    focal: 'A rhythmic fan',
    copy: 'Keep small print out of the narrow ribs.',
  },
  {
    name: 'Halo',
    purpose: 'Wellness, care and product launches',
    focal: 'Soft circular light',
    copy: 'Keep faces and fine logos outside the brightest ring.',
  },
  {
    name: 'Arcade',
    purpose: 'Property, interiors and hospitality',
    focal: 'An arched opening',
    copy: 'Avoid placing a vertical wordmark across the arch.',
  },
  {
    name: 'Petal',
    purpose: 'Floristry, food and personal care',
    focal: 'Overlapping leaves',
    copy: 'Keep captions away from the leaf tips.',
  },
  {
    name: 'Survey',
    purpose: 'Travel, research and environmental reports',
    focal: 'Topographic contours',
    copy: 'Avoid charts or thin lettering over the contour lines.',
  },
] as const
// The first compositions share the same anchor system, but the focal shapes
// and risks to small details differ from the soft variants.
export const detailedStudies = [
  {
    purpose: 'Finance, manufacturing and product launches',
    focal: 'An interlocking metal bevel',
    copy: 'Avoid placing figures over the narrow metallic edge.',
  },
  {
    purpose: 'Architecture, live performance and events',
    focal: 'A row of acoustic fins',
    copy: 'Keep small type away from the alternating ribs.',
  },
  {
    purpose: 'Publishing, invitations and personal care',
    focal: 'Embossed circles',
    copy: 'Keep fine lettering outside the shadow around each cut.',
  },
  {
    purpose: 'Property, construction and business reports',
    focal: 'A glazed façade',
    copy: 'Keep wordmarks clear of the window grid.',
  },
  {
    purpose: 'Textiles, fashion and hospitality',
    focal: 'Pleated satin',
    copy: 'Avoid placing faces across the bright folds.',
  },
  {
    purpose: 'Travel, logistics and research',
    focal: 'An engraved dial',
    copy: 'Keep numbers and chart labels clear of the engraved ticks.',
  },
] as const

// Append-only positions 19–24. Never repurpose saved style numbers.
export const studioStudies = [
  {
    name: 'Prism',
    purpose: 'Technology · Product launches',
    focal: 'Stacked optical plates',
    copy: 'Place your product name opposite the circuit traces.',
  },
  {
    name: 'Spectrum',
    purpose: 'Technology · Data and networks',
    focal: 'Two fields of signal lines',
    copy: 'Leave the narrow crossing clear of charts and small type.',
  },
  {
    name: 'Folio',
    purpose: 'Education · Admissions and reading',
    focal: 'A fan of bound paper',
    copy: 'Keep the page edges clear of dates and small print.',
  },
  {
    name: 'Observatory',
    purpose: 'Education · Science and research',
    focal: 'An engraved orbital model',
    copy: 'Keep the centre of the model clear of labels.',
  },
  {
    name: 'Delta',
    purpose: 'NGOs · Water and land projects',
    focal: 'A river through contour lines',
    copy: 'This abstract landscape is not a geographic map.',
  },
  {
    name: 'Loom',
    purpose: 'NGOs · Community partnerships',
    focal: 'Two interwoven bands',
    copy: 'Place the campaign title opposite the woven corner.',
  },
] as const
export const additionalNames = [...studies, ...studioStudies].map((s) => s.name)
export const anchors = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
export const roles = ['accent', 'ink', 'paper'] as const
export const materials = ['plain', 'auto', 'paper', 'linen', 'steel'] as const
export const studioSurface = { material: 'auto', depth: 42 } as const
export type Treatment = {
  parts?: Parts
  material?: (typeof materials)[number]
  depth?: number
  anchor: (typeof anchors)[number]
  role: (typeof roles)[number]
  seed: number
  skew: number
  intensity: number
  mask: number
  scale: number
  overlay: number
}
export type Artwork = { base: Treatment; sizes?: Partial<Record<Format, Treatment>> }
export function family(style: number) {
  return style >= 19 ? style - 19 : style >= 13 ? style - 13 : style >= 6 && style <= 11 ? style - 6 : -1
}
export function defaultsFor(p: Page): Treatment {
  return {
    anchor: 'bottom-right',
    role: 'accent',
    seed: 0,
    skew: 0,
    intensity: 100,
    mask: p.style >= 13 ? 82 : 0,
    scale: p.zoom,
    overlay: p.shade,
  }
}
export function treatment(p: Page, format?: Format): Treatment {
  // Older controls and imported files still own page-wide zoom and shade.
  const local = format && p.artwork?.sizes?.[format]
  return local ?? { ...(p.artwork?.base ?? defaultsFor(p)), scale: p.zoom, overlay: p.shade }
}
export function tune(p: Page, format: Format, patch: Partial<Treatment>): Partial<Page> {
  const next = { ...treatment(p, format), ...patch }
  if (p.artwork?.sizes?.[format])
    return { artwork: { ...p.artwork, sizes: { ...p.artwork.sizes, [format]: next } } }
  return { zoom: next.scale, shade: next.overlay, artwork: { ...p.artwork, base: next } }
}
export function toggleSize(p: Page, format: Format): Partial<Page> {
  const sizes = { ...p.artwork?.sizes }
  if (sizes[format]) delete sizes[format]
  else sizes[format] = treatment(p, format)
  return { artwork: { base: treatment(p), sizes: Object.keys(sizes).length ? sizes : undefined } }
}
const range = (value: number, min: number, max: number) =>
  Number.isFinite(value) && value >= min && value <= max
function valid(t: Treatment) {
  return (
    !!t &&
    typeof t === 'object' &&
    (t.parts === undefined || validParts(t.parts)) &&
    (t.material === undefined || materials.includes(t.material)) &&
    (t.depth === undefined || (Number.isInteger(t.depth) && range(t.depth, 0, 100))) &&
    anchors.includes(t.anchor) &&
    roles.includes(t.role) &&
    Number.isInteger(t.skew) &&
    range(t.skew, -24, 24) &&
    Number.isInteger(t.seed) &&
    range(t.seed, 0, 9999) &&
    Number.isInteger(t.intensity) &&
    range(t.intensity, 0, 100) &&
    Number.isInteger(t.mask) &&
    range(t.mask, 0, 100) &&
    range(t.scale, 50, 160) &&
    range(t.overlay, 0, 100)
  )
}
export function validArtwork(a: Artwork) {
  return (
    !!a &&
    valid(a.base) &&
    (a.sizes === undefined ||
      (!!a.sizes &&
        typeof a.sizes === 'object' &&
        !Array.isArray(a.sizes) &&
        Object.entries(a.sizes).every(
          ([format, t]) => validFormat(format) && !!t && valid(t),
        )))
  )
}
