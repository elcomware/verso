import assert from 'node:assert/strict'
import test from 'node:test'
import { writingDraft, writingStarters } from '../../src/features/articles/writingStarters.ts'
import { articleFile, readArticleFile } from '../../src/features/articles/articlePlan.ts'
import { articleBook } from '../../src/features/articles/articleBook.ts'
import { articleIssue } from '../../src/features/articles/articleText.ts'
import { bookCoverSVG } from '../../src/features/articles/bookCover.ts'

for (const kind of ['article', 'book']) {
  test(kind + ' starters render an independent, editable copy in either language', () => {
    for (const locale of ['en', 'fr']) {
      const fr = locale === 'fr'
      assert.equal(writingDraft(kind, 'UTC', locale).title, '')
      for (const [index, starter] of writingStarters[kind].entries()) {
        const preview = writingDraft(kind, 'UTC', locale, index + 1)
        const edit = writingDraft(kind, 'Africa/Lome', locale, index + 1)
        assert.equal(edit.kind, kind)
        assert.equal(edit.locale, locale)
        assert.equal(edit.zone, 'Africa/Lome')
        assert.notEqual(edit.id, preview.id)
        assert.equal(edit.title, preview.title)
        assert.ok(edit.title && starter.name[fr ? 1 : 0])
        assert.ok(!articleIssue(edit.blocks, fr, true), edit.title)
        assert.deepEqual(edit.blocks.map(b => b.text), preview.blocks.map(b => b.text))
        assert.ok(edit.blocks.every(b => !preview.blocks.some(p => p.id === b.id)))
        const reopened = readArticleFile(articleFile(edit))
        assert.equal(reopened.title, edit.title)
        assert.ok(articleBook(preview, fr).includes('<h1'))
        if (kind === 'book') {
          const {cover, author, paper} = preview.layout
          assert.notEqual(cover, edit.layout.cover)
          if (cover.elements) {
            assert.notEqual(cover.elements[0], edit.layout.cover.elements[0])
            assert.deepEqual(reopened.layout.cover.elements, cover.elements)
          }
          assert.match(bookCoverSVG(cover, preview.title, author, paper, 'front'), /<svg/)
        }
      }
    }
  })
}
