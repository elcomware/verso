import { test } from 'node:test'
import assert from 'node:assert/strict'
import { glyphWarning, fontNames } from '../../src/features/typography/glyphs.ts'

function text(face, value, italic = false) {
  return {
    l: { id: 'title', kind: 'text' },
    face,
    rows: [{ parts: [{ value, italic }] }],
  }
}

test('English, French and canonically equivalent accents fit every bundled editor family', () => {
  for (const font of Object.keys(fontNames)) {
    for (const italic of [true, false]) {
      assert.equal(
        glyphWarning(text(font, 'Hello! L’été à Lome\u0301 · cœur, Noël, ça va ?\u200d\ufe0f', italic)),
        undefined,
        font,
      )
    }
  }
})

test('a replacement covers the entire layer, including accented words in other lines', () => {
  const item = text('Display', 'Ɛʋegbe')
  assert.deepEqual(glyphWarning(item), {
    id: 'title',
    message: 'Missing glyph in Bodoni Moda · Ɛ (U+0190)',
    alternative: 'Inter',
  })
  item.rows.push({ parts: [{ value: '世' }] })
  assert.equal(glyphWarning(item).alternative, undefined)
  item.l.hidden = true
  assert.equal(glyphWarning(item), undefined)
  item.l.hidden = false
  item.l.opacity = 0
  assert.equal(glyphWarning(item), undefined)
})

test('regular and italic mappings, styled runs, and supplementary code points are distinct', () => {
  const item = text('CormorantGaramond', '―')
  assert.equal(glyphWarning(item), undefined)
  item.rows[0].parts.push({ value: '―', italic: true })
  assert.match(glyphWarning(item).message, /U\+2015/)
  assert.match(glyphWarning(text('Inter', 'Post 🌻')).message, /🌻 \(U\+1F33B\)/)
})
