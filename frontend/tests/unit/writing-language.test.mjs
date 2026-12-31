import assert from 'node:assert/strict'
import test from 'node:test'
import { newArticle } from '../../src/features/articles/articlePlan.ts'
import { makeBlock } from '../../src/features/articles/articleText.ts'
import { segments, translatedDraft } from '../../src/features/articles/translation.ts'
test('Translated copies preserve layout, tables and media but never inherit approval or publication data', () => {
  const doc = {
    ...newArticle('UTC', 'en', 'book'),
    title: 'Trees',
    by: 'Editor',
    site: 'https://example.org',
    receipt: 'sent',
    status: 'confirmed',
    scheduledAt: '2035-08-08',
    revision: 4,
    blocks: [
      { ...makeBlock('h2'), text: 'Shade' },
      { ...makeBlock('table'), cells: [['Tree', '']] },
      { ...makeBlock('image'), url: 'https://example.org/photo.jpg', alt: 'Leaf', caption: 'Photo' },
    ],
  }
  const original = structuredClone(doc)
  const values = ['Arbres', 'Ombre', 'Arbre', 'Feuille', 'Photo']
  const approved = Object.fromEntries(
    segments(doc).map(({ key, source }, i) => [key, { source, value: values[i] }]),
  )
  const copy = translatedDraft(doc, 'fr', approved)
  assert.deepEqual(
    segments(copy).map((s) => s.source),
    values,
  )
  assert.deepEqual(doc, original)
  assert.equal(copy.blocks[2].url, doc.blocks[2].url)
  assert.equal(copy.locale, 'fr')
  assert.notEqual(copy.id, doc.id)
  assert.equal(copy.status, 'draft')
  assert.equal(copy.revision, 0)
  for (const field of ['by', 'receipt', 'site', 'scheduledAt']) assert.ok(!copy[field])
  doc.blocks[0].text = 'New heading'
  assert.throws(() => translatedDraft(doc, 'fr', approved))
})
