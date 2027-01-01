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

test('Rights evidence distinguishes source obligations from notes and absent evidence', async () => {
  const { rightsEvidence } = await import('../../src/features/media/mediaFiles.ts')
  assert.equal(rightsEvidence(legacy), 'missing')
  assert.equal(rightsEvidence({...legacy,rights:'   '}), 'missing')
  assert.equal(rightsEvidence({...legacy,rights:'Internal only'}), 'user-note')
  assert.equal(rightsEvidence({...legacy,source:'Online stock',rights:'CC BY'}), 'provider-review')
  assert.equal(rightsEvidence({...legacy,source:'Installed pack',packRef:{pack:{license:'CC BY'}}}), 'pack-terms')
  assert.equal(rightsEvidence({...legacy,source:'Installed pack',rights:'CC BY'}), 'source-note')
  assert.equal(rightsEvidence({...legacy,source:'Generated',rights:'Local engine terms'}), 'source-note')
  assert.equal(rightsEvidence({...legacy,source:'Included on device'}), 'missing')
})
test('Provider duplicate detection preserves distinct source records despite identical pixels and licence', () => {
  const a = {...legacy,source:'Online stock',digest:'same',provider:{source:'Provider A',sourceUrl:'https://example.org/one',author:'Anne',licenseUrl:'https://example.org/licence',license:'CC BY',commercialUse:'verify',redistribution:'verify'}}
  assert.ok(sameImage(a,{...a,src:'new preview'}))
  assert.equal(sameImage(a,{...a,provider:{...a.provider,sourceUrl:'https://example.org/two'}}),false)
  assert.equal(sameImage(a,{...a,provider:{...a.provider,source:'Provider B'}}),false)
})
