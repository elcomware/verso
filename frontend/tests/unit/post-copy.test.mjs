import test from 'node:test'
import assert from 'node:assert/strict'
import { addCredit, copyForSize } from '../../src/features/projects/copyVariants.ts'
import { createProject, importProject, clonePage } from '../../src/features/projects/model.ts'
import { channels, validApprovedCopy, writeChannel, writingCount } from '../../src/features/publishing/copy.ts'

const terms = [
  { kind: 'hashtag', value: '#Lomé' },
  { kind: 'mention', value: '@team@studio.example' },
  { kind: 'cta', value: 'Venez demain' },
  { kind: 'link', value: 'https://studio.example/été?q=a#b' },
]
test('Channel captions survive portable copies, cloning and stock credits alongside linked sizes', () => {
  const project = createProject()
  const first = project.pages[0]
  first.fr.caption = 'Page'
  first.copyOverrides = { square: { fr: { caption: { value: 'Carré' } } } }
  first.channelCaptions = { en: { x: '' }, fr: { linkedin: 'Lomé', x: 'Brève' } }
  project.approvedCopy = terms
  const second = clonePage(first)
  project.pages.push({ ...second, ...writeChannel(second, 'fr', 'linkedin', 'Nouvelle') })
  const restored = importProject(JSON.stringify(project))
  assert.deepEqual(restored.approvedCopy, terms)
  assert.equal(restored.pages[1].channelCaptions.fr.linkedin, 'Nouvelle')
  assert.equal(restored.pages[0].channelCaptions.fr.linkedin, 'Lomé')
  const updated = addCredit(restored.pages[0], (t) => t + ' © Studio')
  assert.deepEqual(updated.channelCaptions, {
    en: { x: ' © Studio' },
    fr: { linkedin: 'Lomé © Studio', x: 'Brève © Studio' },
  })
  assert.equal(copyForSize(updated, 'square', 'fr').caption, 'Carré © Studio')
  assert.equal(updated.fr.caption, 'Page © Studio')
  assert.equal(restored.pages[0].channelCaptions.en.x, '')
  assert.deepEqual(writeChannel(first, 'fr', 'linkedin').channelCaptions, {
    en: { x: '' },
    fr: { x: 'Brève' },
  })
  assert.equal(
    writeChannel({ channelCaptions: { fr: { x: 'Brève' } } }, 'fr', 'x').channelCaptions,
    undefined,
  )
})

test('Only well formed language and channel keys, explicit strings and approved terms import', () => {
  const doc = createProject()
  const fails = () => assert.throws(() => importProject(JSON.stringify(doc)))
  for (const fields of [
    null,
    [],
    {},
    { fr: {} },
    { es: { x: 'x' } },
    { fr: { x: null } },
    { fr: { LinkedIn: 'x' } },
    { en: { other: '?' } },
    { fr: { x: '👋'.repeat(2001) } },
  ]) {
    doc.pages[0].channelCaptions = fields
    fails()
  }
  delete doc.pages[0].channelCaptions
  for (const [kind, value] of [
    ['hashtag', '@name'],
    ['mention', '@bad handle'],
    ['cta', ''],
    ['cta', 'two\nlines'],
    ['link', 'http://example.org'],
    ['link', 'https://user@example.org'],
    ['link', 'https://example.org/a b'],
    ['other', 'valid'],
  ]) {
    doc.approvedCopy = [{ kind, value }]
    fails()
  }
  for (const value of [
    [],
    [null],
    null,
    [...terms, terms[0]],
    Array.from({ length: 51 }, (_, i) => ({ kind: 'cta', value: 'Item ' + i })),
  ])
    assert.equal(validApprovedCopy(value), false)
  doc.approvedCopy = terms
  doc.schema = 1
  fails()
})

test('Studio writing advice counts Unicode code points independently of storage units', () => {
  assert.equal(writingCount('👋 Lomé', 'linkedin').count, 6)
  for (const { id, name, target } of channels) {
    assert.deepEqual(writingCount('é'.repeat(target), id), { count: target, target, over: false })
    assert.equal(writingCount('a'.repeat(target + 1), name).over, true)
  }
})
