export const formats = {
  portrait: [1080, 1350, 'Portrait', 'LinkedIn, Instagram'],
  square: [1080, 1080, 'Square', 'Instagram, Facebook'],
  story: [1080, 1920, 'Story', 'Reels, Shorts, TikTok'],
  wide: [1200, 630, 'Link preview', 'Facebook, LinkedIn'],
  landscape: [1920, 1080, 'Landscape', 'YouTube, X'],
  pin: [1000, 1500, 'Pin', 'Pinterest'],
  cover: [1584, 396, 'Cover', 'LinkedIn profile'],
} as const

export type Preset = keyof typeof formats
export type Format = Preset | `custom-${number}x${number}`
export const minDimension = 128
export const maxDimension = 4096

// One canonical ID per custom size, including size-specific artwork and copy.
// Keep these bounds in sync with internal/domain/project/formats.go.
function dimensions(value: string) {
  const match = /^custom-([1-9]\d{2,3})x([1-9]\d{2,3})$/.exec(value)
  if (!match) return
  const w = Number(match[1]),
    h = Number(match[2])
  if (
    Math.min(w, h) < minDimension ||
    Math.max(w, h) > maxDimension ||
    Math.max(w, h) > 4 * Math.min(w, h)
  )
    return
  return [w, h, 'Custom', ''] as const
}
export function validFormat(value: unknown): value is Format {
  return typeof value === 'string' && (Object.hasOwn(formats, value) || !!dimensions(value))
}
export function formatInfo(format: Format): readonly [number, number, string, string] {
  if (Object.hasOwn(formats, format)) return formats[format as Preset]
  const size = dimensions(format)
  if (!size) throw Error('Invalid design size.')
  return size
}

// Match the composition to the aspect ratio without changing the output size.
export function layoutFormat(format: Format): Preset {
  if (Object.hasOwn(formats, format)) return format as Preset
  const [w, h] = formatInfo(format)
  const ratio = w / h
  if (ratio >= 2.75) return 'cover'
  if (ratio >= 1.25) return 'landscape'
  if (ratio >= 0.9) return 'square'
  if (ratio >= 0.73) return 'portrait'
  if (ratio >= 0.62) return 'pin'
  return 'story'
}
