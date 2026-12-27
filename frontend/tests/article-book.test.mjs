import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync, zipSync, strFromU8 } from 'fflate'
import { articleBook, articleBundle } from '../src/features/articles/articleBook.ts'
import { newArticle, readArticleFile } from '../src/features/articles/articlePlan.ts'
import { htmlBody } from '../src/features/articles/articleText.ts'

const data = 'data:image/jpeg;base64,/9j/2Q=='
const chapter = {
  ...newArticle('UTC'),
  title: 'Lomé & </title><script>alert(1)</script>',
  excerpt: 'An <img src="https://example.org/a"> excerpt',
  blocks: [
    { id: 'cover', kind: 'image', text: '', src: data, alt: 'A & B', featured: true },
    { id: 'details', kind: 'paragraph', rich: true, text: 'News', runs: [{ from: 0, to: 4, bold: true }] },
    { id: 'break', kind: 'pagebreak', text: '' },
    { id: 'trailer', kind: 'video', text: '', url: 'https://example.org/trailer.mp4', alt: 'Trailer' },
    { id: 'next', kind: 'image', text: '', src: data, alt: 'Boats', url: 'https://example.org/boats.jpg' },
  ],
}

test('Offline book works before a site is selected and never loads external media', () => {
  const result = articleBook({ ...chapter, site: 'unfinished' }, true)
  assert.match(result, /<html lang="fr">/)
  assert.match(result, /default-src 'none'; img-src data:/)
  assert.match(result, /@page \{ size: A4/)
  assert.match(result, /break-after:page/)
  assert.match(result, /<strong>News<\/strong>/)
  assert.ok(result.includes('Lomé &amp; &lt;/title&gt;'))
  assert.ok(result.includes('An &lt;img src='))
  assert.ok(result.includes('Trailer · https://example.org/trailer.mp4'))
  assert.ok(result.includes('src="' + data + '"'))
  assert.doesNotMatch(result, /<script|<video|<audio|<img src="https:|unfinished/)
})

test('ZIP contains portable book, editable draft and photos named by the HTML references', () => {
  const files = unzipSync(zipSync(articleBundle(chapter, false)))
  const body = strFromU8(files['body.html'])
  assert.equal(strFromU8(files['book.html']), articleBook(chapter, false))
  for (const name of ['featured-cover.jpg', 'image-next.jpg']) {
    assert.ok(body.includes('src="' + name + '"'))
    assert.ok(strFromU8(files['body.md']).includes('](' + name + ')'))
    assert.ok(strFromU8(files['body.txt']).includes(name))
    assert.deepEqual([...files[name]], [255, 216, 255, 217])
  }
  assert.doesNotMatch(body, /data:image|boats.jpg/)
  assert.doesNotMatch(htmlBody(chapter.blocks), /data:image/)
  const draft = readArticleFile(strFromU8(files['article.json']))
  assert.equal(draft.status, 'draft')
  assert.equal(draft.blocks[0].src, data)
  assert.throws(() => articleBundle({ ...chapter, blocks: [{ ...chapter.blocks[0], id: '../bad' }] }, false))
})
