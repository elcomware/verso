import { test } from 'node:test'
import assert from 'node:assert/strict'
import { logoRisks, contrastFix, visibleArtwork } from '../../src/features/brand/checks.ts'
import { contrast } from '../../src/features/brand/brand.ts'

const mark = (w = 160, x = 180, y = 140) => ({ l: { id: 'brand', kind: 'brand' }, x, y, w, h: 40 })
const box = (x, y = 140) => ({ l: { id: 'neighbour', kind: 'box' }, x, y, w: 10, h: 20 })
const risks = (items, variant = 'full', width = 1080, art) =>
  logoRisks({ w: 1080, h: 1080, items }, variant, width, art)

test('minimum widths are measured in export pixels and allow equality', () => {
  for (const [kind, width] of [
    ['mark', 16],
    ['full', 140],
  ]) {
    assert.deepEqual(risks([mark(width)], kind), [])
    assert.equal(risks([mark(width - 0.01)], kind)[0].minimum, width)
    assert.deepEqual(risks([mark(width / 2)], kind, 2160), [])
    assert.equal(risks([mark(width)], kind, 540)[0].size, width / 2)
  }
  assert.deepEqual(risks([mark(8)], 'none'), [])
  const hidden = mark(8)
  hidden.l.hidden = true
  assert.deepEqual(risks([hidden]), [])
})

test('clear space uses the visible mark height and the actual PNG fit', () => {
  const pixels = new Uint8ClampedArray(4 * 20 * 10)
  assert.equal(visibleArtwork(20, 10, pixels).visible, null)
  pixels[(3 * 20 + 4) * 4 + 3] = 255
  pixels[(6 * 20 + 15) * 4 + 3] = 255
  const art = visibleArtwork(20, 10, pixels)
  assert.deepEqual(art.visible, { x: 4, y: 3, w: 12, h: 4 })
  const [risk] = risks([mark()], 'full', 1080, art)
  assert.equal(risk.size, 48)
  assert.equal(risk.clearance, 4)
  assert.deepEqual(risks([mark(), box(248)], 'mark', 1080, art), [])
  assert.equal(risks([mark(), box(247)], 'mark', 1080, art)[0].neighbour.id, 'neighbour')
})

test('quarter-height buffer respects edges, rotated neighbours and backdrops', () => {
  assert.equal(risks([mark(160, 9.99)])[0].edge, true)
  assert.deepEqual(risks([mark(160, 10)]), [])
  assert.deepEqual(risks([mark(), box(350)]), [])
  assert.equal(risks([mark(), box(349.9)])[0].neighbour.id, 'neighbour')
  const rotated = box(352)
  rotated.l.angle = 90
  assert.ok(risks([mark(), rotated]).length)
  rotated.l.opacity = 0
  assert.deepEqual(risks([mark(), rotated]), [])
  const vert = mark(160, 60, 60)
  vert.l.angle = 90
  assert.equal(risks([vert])[0].edge, true)
  const backdrop = { ...box(0, 0), w: 1080, h: 1080 }
  assert.deepEqual(risks([backdrop, mark()]), [])
  assert.equal(risks([mark(), backdrop])[0].neighbour.id, 'neighbour')
  const title = {
    ...box(180),
    w: 600,
    l: { id: 'title', kind: 'text' },
    rows: [{ width: 30, parts: [{ value: 'Hello' }] }],
    leading: 1.2,
    size: 22,
    align: 'right',
  }
  assert.deepEqual(risks([mark(), title]), [])
  title.align = 'left'
  assert.equal(risks([mark(), title])[0].neighbour.id, 'title')
})

test('correction preserves rich emphasis and refuses locked layers', () => {
  const item = {
    ink: '#ffffff',
    l: {
      kind: 'text',
      opacity: 0.3,
      runs: { en: [{ from: 0, to: 2, bold: true }], fr: [{ from: 0, to: 2, italic: true }] },
    },
  }
  const palette = ['#efefef', '#151c1e']
  const patch = contrastFix(item, palette, 4.5)
  assert.deepEqual(patch, { textBackground: '#151c1e', opacity: 1 })
  assert.ok(contrast(item.ink, patch.textBackground) >= 4.5)
  item.l.runs.fr[0].ink = '#000000'
  const mixed = contrastFix(item, palette, 4.5)
  assert.equal(mixed.runs.fr[0].italic, true)
  assert.equal(mixed.runs.en[0].bold, true)
  assert.ok(contrast(mixed.ink, mixed.textBackground) >= 4.5)
  assert.equal(item.l.runs.fr[0].ink, '#000000')
  item.l.locked = true
  assert.equal(contrastFix(item, palette, 4.5), undefined)
})
