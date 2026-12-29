import test from 'node:test'
import assert from 'node:assert/strict'
import { packDocument } from '../../src/features/packs/editorial/index.ts'
import { articleBundle } from '../../src/features/articles/articleBook.ts'
import { articleFile, readArticleFile } from '../../src/features/articles/articlePlan.ts'
import { articleIssue } from '../../src/features/articles/articleText.ts'
import { bookCoverSVG } from '../../src/features/articles/bookCover.ts'
import { bookStructure } from '../../src/features/articles/bookDesign.ts'

const names = [
  'Hotel essentials', 'Studio collection', 'Campus life', 'Field to table', 'The ritual',
  'Inside the studio', 'Field report', 'Learning together', 'Open house', 'Summit series',
  'Trail journal', 'Design practice', 'Product pulse', 'Sunday fellowship', 'Business briefing',
]
const decode = bytes => new TextDecoder().decode(bytes)

test('All public editorial editions export and reopen as distinct, editable drafts', async () => {
  const titles = new Set()
  for (const name of names) for (const locale of ['en','fr']) for (const kind of ['book','article']) {
    const label = [name,locale,kind].join(' / ')
    const doc = await packDocument(name,kind,locale)
    const fr = locale === 'fr'
    assert.equal(articleIssue(doc.blocks,fr,kind === 'book'),'',label)
    assert.ok(doc.title && !titles.has(doc.title),label)
    titles.add(doc.title)
    const bundle = articleBundle(doc,fr)
    assert.equal(decode(bundle['article.json']),articleFile(doc),label)
    const draft = readArticleFile(decode(bundle['article.json']))
    assert.notEqual(draft.id,doc.id,label)
    assert.equal(draft.title,doc.title,label)
    assert.equal(draft.kind,kind,label)
    assert.equal(draft.locale,locale,label)
    assert.equal(draft.status,'draft',label)
    assert.equal(draft.site,'',label)
    assert.deepEqual(draft.layout,doc.layout,label)
    assert.deepEqual(draft.blocks.map(b=>b.text),doc.blocks.map(b=>b.text),label)
    assert.equal(Boolean(bundle['cover.html']),kind === 'book',label)
    if (kind !== 'book') continue
    const rows = bookStructure(draft.blocks,fr,draft.layout).filter((_,i)=>draft.blocks[i].kind === 'h2')
    assert.deepEqual(rows.map(r=>r.part),['front','body','body','body','back'],label)
    assert.deepEqual(rows.map(r=>r.folio),['i','1','2','3','4'],label)
    assert.deepEqual(rows.map(r=>r.chapter),[0,1,2,3,0],label)
    assert.match(decode(bundle['book.html']),/id="contents"/,label)
    const {cover,author,paper} = draft.layout
    assert.ok(cover.elements.length >= 3,label)
    for (const face of ['front','back','spine','spread']) {
      const svg = bookCoverSVG(cover,draft.title,author,paper,face)
      assert.match(svg,/<svg /,label)
      assert.doesNotMatch(svg,/NaN|undefined|Infinity/,label)
    }
  }
})

test('One copy can be edited without changing the source for future customers', async () => {
  const first = await packDocument('Campus life','book','fr')
  first.layout.cover.elements[0].x = 77
  first.blocks[0].text = 'Edited'
  const next = await packDocument('Campus life','book','fr')
  assert.notEqual(next.layout.cover.elements[0].x,77)
  assert.equal(next.blocks[0].text,'Préface')
  assert.notEqual(next.blocks[0].id,first.blocks[0].id)
})

test('Unknown packs, formats and languages are rejected', async () => {
  await assert.rejects(packDocument('__proto__','book','en'),/Unknown/)
  await assert.rejects(packDocument('Open house','poster','fr'),/Unknown/)
  await assert.rejects(packDocument('Open house','article','x'),/Unknown/)
})
