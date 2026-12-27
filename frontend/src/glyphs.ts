import { unsupported } from './fontCoverage.ts'
import { builtInFace, builtInFaces, fontNames, type BuiltIn } from './fonts/faces.ts'
import { fontAvailable, fontLabel } from './fonts/localFonts.ts'
import type { Item } from './scene'
export { fontNames }

// Canvas may silently substitute another font. Check the actual files that
// ship with Studio. Avoid assuming glyph coverage for a user's private font.
function missing(item: Item, fallback?: BuiltIn) {
  for (const row of item.rows) {
    for (const part of row.parts) {
      const face = part.typeface ?? fallback ?? item.face
      if (!builtInFace(face)) {
        if (!fontAvailable(face)) return { face, character: '', styled: !!part.typeface }
        continue
      }
      const key = face === 'CormorantGaramond' && part.italic ? 'CormorantGaramondItalic' : face
      const text = part.value.normalize('NFC').replace(/[\s\p{Default_Ignorable_Code_Point}]/gu, '')
      const match = text.match(unsupported[key])
      if (match) return { face, character: match[0], styled: !!part.typeface }
    }
  }
}

export function glyphWarning(item: Item, fr = false) {
  if (item.l.kind !== 'text' || item.l.hidden || item.l.opacity === 0) return
  const problem = missing(item)
  if (!problem) return
  const { face, character, styled } = problem
  const alternative = styled ? undefined : builtInFaces.find(f => f !== face && !missing(item, f))
  if (!builtInFace(face)) return {
    id: item.l.id,
    missingFace: face,
    message: fontLabel(face, fr) + (fr
      ? '. Inter est utilisé. Importez la police d’origine.'
      : '. Using Inter. Import the original font.'),
    alternative,
  }
  const code = 'U+' + character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')
  return {
    id: item.l.id,
    message: (fr ? 'Glyphe absent de ' : 'Missing glyph in ') + fontNames[face] + ' · ' + character + ' (' + code + ')',
    alternative,
  }
}
