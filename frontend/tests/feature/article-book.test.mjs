import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync, zipSync, strFromU8 } from 'fflate'
import { articleBook, articleBundle } from '../../src/features/articles/articleBook.ts'
import { newArticle, readArticleFile } from '../../src/features/articles/articlePlan.ts'
import { htmlBody } from '../../src/features/articles/articleText.ts'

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

test('Books retain chapter order, language and page breaks without acquiring a website or approval', () => {
  const book = newArticle('Africa/Lome', 'fr', 'book')
  assert.equal(book.cms, 'manual')
  assert.deepEqual(book.blocks.map(b => b.kind), ['h2', 'paragraph'])
  book.blocks[0].text = 'Lomé & <i>Accra</i>'
  book.blocks[1].text = 'Les ateliers'
  book.blocks.push(
    { id: 'page', kind: 'pagebreak', text: '' },
    { id: 'two', kind: 'h2', text: 'Les matières' },
    { id: 'end', kind: 'paragraph', text: 'Argile & cuivre' },
  )
  const files = articleBundle(book, false)
  const offline = strFromU8(files['book.html'])
  assert.match(offline, /<html lang="fr">/)
  assert.match(offline, /Sommaire/)
  assert.ok(offline.includes('<a href="#chapter-1">Lomé &amp; &lt;i&gt;Accra&lt;\/i&gt;</a>'))
  assert.ok(offline.includes('<a href="#chapter-2">Les matières</a>'))
  assert.match(offline, /<section id="chapter-1">[\s\S]*break-after:page[\s\S]*<section id="chapter-2">/)
  assert.doesNotMatch(strFromU8(files['README.txt']), /CMS|posting|publishing|site/)
  const reopened = readArticleFile(strFromU8(files['article.json']))
  assert.equal(reopened.kind, 'book')
  assert.equal(reopened.locale, 'fr')
  assert.equal(reopened.status, 'draft')
  assert.equal(articleBook(reopened, false), offline)
  assert.match(articleBook({ ...reopened, locale: 'en' }, true), /<html lang="en">/)
  const doc = JSON.parse(strFromU8(files['article.json']))
  for (const change of [{ kind: 'other' }, { locale: 'other' }, { site: 'https://example.org' },
    { cms: 'wordpress' }, { scheduledAt: '2030-01-01T03:00:00Z' }])
    assert.throws(() => readArticleFile(JSON.stringify({ ...doc, ...change })))
  delete doc.locale
  delete doc.kind
  const old = readArticleFile(JSON.stringify(doc))
  assert.equal(old.kind, 'article')
  assert.match(articleBook(old, true), /<html lang="fr">/)
  assert.doesNotMatch(articleBook(old, true), /<nav/)
})

test('local WAV stays playable offline, byte-exact in the bundle and out of site HTML', () => {
  const src = 'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='
  const clip = {id:'cue',kind:'audio',alt:'Cue',text:'',src}
  const a = {...chapter,blocks:[clip]}
  const files = articleBundle(a,false)
  assert.equal(Buffer.from(files['audio-cue.wav']).toString('base64'),src.split(',')[1])
  assert.ok(articleBook(a,false).includes(src))
  assert.ok(!htmlBody(a.blocks).includes(src))
  assert.equal(readArticleFile(strFromU8(files['article.json'])).blocks[0].src,src)
  for (const change of [{kind:'video'},{kind:'button'},{src:src.slice(0,-4)}])
    assert.throws(()=>articleBook({...a,blocks:[{...clip,...change}]},false))
})

test('Web package keeps the title escaped and uses relative local assets instead of private inline data', () => {
  const result = articleBook(chapter, false, 'package')
  assert.match(result, /<h1>Lomé &amp; &lt;\/title&gt;/)
  assert.match(result, /img-src 'self'; media-src 'self'/)
  assert.match(result, /src="featured-cover.jpg"/)
  assert.doesNotMatch(result, /<script>|data:image|<img src="https:\/\/example.org\/a"/)
})

test('Publication bylines are explicit, escaped output and never inferred from review metadata', () => {
  const a = {...chapter, by:'Private reviewer'}
  assert.doesNotMatch(articleBook(a,false),/Private reviewer|class="byline"/)
  const signature = 'Arts & Science <board> · 2026-05-17'
  const signed = articleBook(a,false,'package',undefined,signature)
  assert.match(signed, /<span class="byline">Arts &amp; Science &lt;board&gt; · 2026-05-17<\/span>/)
  assert.doesNotMatch(signed,/Private reviewer/)
})

test('Standalone article downloads retain safe local HTML media and usable Markdown without private binary data',async()=>{
  const {standaloneArticle}=await import('../../src/features/articles/standaloneArticle.ts')
  const html=await standaloneArticle(chapter,false,'html','A & B').text()
  assert.match(html,/default-src 'none'; img-src data:/)
  assert.ok(html.includes('src="'+data+'"'))
  assert.match(html,/A &amp; B/)
  assert.doesNotMatch(html,/<script|<img src="https:|article\.json/)
  const md=await standaloneArticle(chapter,false,'md','A & B').text()
  assert.match(md,/^# Lomé &amp;/)
  assert.match(md,/A &amp; B/)
  assert.match(md,/News/)
  assert.doesNotMatch(md,/data:image|\]\(featured-cover\.jpg\)|<script>/)
  assert.match(md,/Boats/)
})

test('Article editorial details survive editable copies but private notes and classification never enter publication output',async()=>{
  const {articleFile}=await import('../../src/features/articles/articlePlan.ts')
  const {standaloneArticle}=await import('../../src/features/articles/standaloneArticle.ts')
  const a={...chapter,editorial:{author:'Amara Koffi',category:'Architecture',date:'2026-05-17',tags:['Courtyard','Schools'],notes:'Private draft note <internal>\nDo not publish.'}}
  const reopened=readArticleFile(articleFile(a))
  assert.deepEqual(reopened.editorial,a.editorial)
  const html=await standaloneArticle(a,false,'html').text(),md=await standaloneArticle(a,false,'md').text()
  for(const value of [html,md,articleBook(a,false),strFromU8(articleBundle(a,false)['body.html'])])
    assert.doesNotMatch(value,/Private draft note|Amara Koffi|Architecture|Courtyard/)
  assert.match(await standaloneArticle(a,false,'html','Amara Koffi · 2026-05-17').text(),/Amara Koffi · 2026-05-17/)
  for(const editorial of [{date:'2026-02-30'},{author:'x'.repeat(161)},{notes:'bad\u0000'},{tags:Array.from({length:13},(_,n)=>'tag'+n)},{tags:['A','A']}]){
    assert.throws(()=>articleFile({...a,editorial}))
  }
})
