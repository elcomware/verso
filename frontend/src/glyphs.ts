import { unsupported } from './fontCoverage.ts'
import type { Layer } from './layers'
import type { Item } from './scene'

type Face = NonNullable<Layer['face']>
export const fontNames: Record<Face, string> = {
  CormorantGaramond: 'Cormorant Garamond',
  Inter: 'Inter',
  Montserrat: 'Montserrat',
  LiberationSerif: 'Liberation Serif',
  Display: 'Bodoni Moda',
  DM: 'DM Sans',
  Narrow: 'Barlow Condensed',
}

// Canvas can paint a locally installed fallback even when the chosen font
// lacks a character. Check the actual bundled fonts so warnings travel across
// devices. Ignore layout controls and compare accents in their composed form.
function missing(item: Item, face: Face) {
  for (const row of item.rows) {
    for (const part of row.parts) {
      const key = face === 'CormorantGaramond' && part.italic ? 'CormorantGaramondItalic' : face
      const text = part.value.normalize('NFC').replace(/[\s\p{Default_Ignorable_Code_Point}]/gu, '')
      const match = text.match(unsupported[key])
      if (match) return match[0]
    }
  }
}

export function glyphWarning(item: Item) {
  if (item.l.kind !== 'text' || item.l.hidden || item.l.opacity === 0) return
  const face = item.face
  const character = missing(item, face)
  if (!character) return
  const code = 'U+' + character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')
  const candidates: Face[] = [
    'Inter',
    'Montserrat',
    'LiberationSerif',
    'DM',
    'CormorantGaramond',
    'Display',
    'Narrow',
  ]
  const alternative = candidates.find((f) => f !== face && !missing(item, f))
  return {
    id: item.l.id,
    message: 'Missing glyph in ' + fontNames[face] + ' · ' + character + ' (' + code + ')',
    alternative,
  }
}
