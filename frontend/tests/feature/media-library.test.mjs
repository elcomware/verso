import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesSearch, prepareImage, sameImage, staticSVG } from '../../src/features/media/mediaFiles.ts'

const legacy = {
  name: 'Cove',
  src: 'legacy-preview',
  source: 'My uploads',
  collection: 'My uploads',
  tags: 'water, summer',
}
test('Search spans source, format, credit, tags and rights, including unverified legacy uploads', () => {
  const record = {
    ...legacy,
    origin: 'Atelier Clément',
    format: 'PNG',
    rights: 'Campaign only',
    credit: 'Reef studio',
  }
  assert.ok(matchesSearch(record, '  CLÉMENT \t only    SUMMER  png reef '))
  assert.ok(!matchesSearch(record, 'summer unverified'))
  assert.ok(matchesSearch(legacy, 'unverified water'))
  assert.ok(matchesSearch(legacy, 'À vérifier'))
})
test('Duplicate detection respects distinct original files, legacy previews and provider obligations', () => {
  const file = { ...legacy, digest: 'one' }
  assert.ok(sameImage(file, legacy))
  assert.ok(sameImage(file, { ...file, name: 'New copy', src: 're-encoded-preview' }))
  assert.ok(!sameImage(file, { ...file, digest: 'two' }))
  const stock = { ...legacy, source: 'Online stock', credit: 'Reef', rights: 'Business' }
  assert.ok(!sameImage(stock, file))
  assert.ok(sameImage(stock, { ...stock }))
  assert.ok(!sameImage(stock, { ...stock, credit: 'Second studio' }))
  assert.ok(!sameImage(stock, { ...stock, rights: 'Editorial' }))
  assert.ok(!sameImage(stock, { ...stock, origin: 'Another source' }))
})
test('Import rejects empty or unsupported files and bounds vector inputs before decoding', async () => {
  await assert.rejects(prepareImage(new File([], 'empty.png')), /non-empty/)
  await assert.rejects(
    prepareImage(new File(['plain text'], 'image.png', { type: 'image/png' })),
    /JPEG/,
  )
  await assert.rejects(prepareImage(new File([new Uint8Array(1024 * 1024 + 1)], 'shape.svg')), /1 MB/)
  assert.throws(() => staticSVG('<!DOCTYPE svg><svg/>'), /static SVG/)
})

test('same pixels with different provider terms or authors remain independent', () => {
  const a = { ...legacy, source: 'Online stock', provider: {author:'Anne',licenseUrl:'https://example.org/v1'} }
  for (const change of [{author:'Jim'}, {licenseUrl:'https://example.org/v2'}])
    assert.equal(sameImage(a, {...a,provider:{...a.provider,...change}}), false)
  assert.ok(matchesSearch(a,'Anne'))
})
