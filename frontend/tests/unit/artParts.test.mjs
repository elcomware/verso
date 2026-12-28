import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changePart, clearStyle, examples, originalPart, pieces, validParts } from '../../src/features/rendering/artParts.ts'
import { treatment, toggleSize, tune, validArtwork } from '../../src/features/rendering/artwork.ts'

test('all six paired studies have bilingual components and an editable masked example', () => {
  assert.deepEqual(Object.keys(examples), Object.keys(pieces))
  assert.deepEqual(
    Object.values(pieces).map((names) => names.length),
    [4, 32, 8, 3, 6, 5, 4, 19, 4, 5, 7, 34],
  )
  for (const [style, names] of Object.entries(pieces)) {
    for (const name of names) assert.ok(name[0].trim() && name[1].trim())
    const [index, recipe] = examples[style]
    assert.notEqual(recipe.mask, 'none')
    assert.ok(validParts({ [style + '/' + index]: recipe }))
    assert.ok(!validParts({ [style + '/' + names.length]: recipe }))
  }
})

test('shape and composition resets are sparse, independent and limited to the selected size', () => {
  let parts = changePart(undefined, '6/3', examples[6][1])
  parts = changePart(parts, '6/0', examples[6][1])
  parts = changePart(parts, '14/0', examples[14][1])
  const page = { style: 6, zoom: 100, shade: 0 }
  Object.assign(page, tune(page, 'square', { parts }))
  Object.assign(page, toggleSize(page, 'custom-810x540'))
  Object.assign(page, tune(page, 'custom-810x540', { parts: clearStyle(parts, 6) }))
  const local = treatment(page, 'custom-810x540').parts
  assert.ok(validArtwork(page.artwork))
  assert.deepEqual(Object.keys(local), ['14/0'])
  assert.deepEqual(Object.keys(treatment(page, 'portrait').parts), ['6/3', '6/0', '14/0'])
  assert.equal(changePart(local, '14/0', originalPart), undefined)
  assert.equal(clearStyle(local, 14), undefined)
  assert.deepEqual(Object.keys(changePart(parts, '6/3')), ['6/0', '14/0'])
})

test('invalid shape IDs, masks and values fail project validation, including local overrides', () => {
  const page = { style: 17, zoom: 100, shade: 0 }
  const base = treatment(page)
  const bad = [null, [], 12, { '17/09': originalPart }, { '17/2': null }, { '0/0': originalPart }]
  for (const patch of [
    { x: -76 },
    { y: 76 },
    { x: null },
    { angle: 181 },
    { scale: 24 },
    { scale: 201 },
    { opacity: 101 },
    { opacity: 0.5 },
    { mask: 'toString' },
    { mask: 'frame' },
  ])
    bad.push({ '17/3': { ...originalPart, ...patch } })
  for (const parts of bad) {
    assert.equal(validArtwork({ base: { ...base, parts } }), false)
    assert.equal(validArtwork({ base, sizes: { square: { ...base, parts } } }), false)
  }
})
