import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newArticle, readArticleFile, articleFile } from '../../src/features/articles/articlePlan.ts'
import { makeBlock } from '../../src/features/articles/articleText.ts'
import { bookStarters } from '../../src/features/articles/bookStarters.ts'
import { articleBundle, articleBook } from '../../src/features/articles/articleBook.ts'
import { defaultLayout } from '../../src/features/articles/bookDesign.ts'

test('The eight book editions keep all page and jacket settings through portable copies',()=>{
  for(const entry of bookStarters)for(const fr of [false,true]) {
    const a=entry.make(newArticle('UTC',fr?'fr':'en','book'),fr)
    const files=articleBundle(a,fr)
    const text=name=>new TextDecoder().decode(files[name])
    const restored=readArticleFile(text('article.json'))
    assert.deepEqual(restored.layout,a.layout)
    assert.equal(articleBook(restored,!fr),text('book.html'))
    assert.match(text('cover.html'),/@page/)
    assert.ok(text('book.html').includes('id="contents"'))
    assert.ok(text('book.html').includes('id="bookmarks"'))
    assert.ok(text('book.html').includes(fr?'Pages liminaires':'Front matter'))
    assert.ok(text('book.html').includes(fr?'Annexes':'Back matter'))
  }
})
test('Books permit a long manuscript without raising article limits',()=>{
  const a=newArticle('UTC','fr','book')
  a.layout={...defaultLayout,toc:false}
  a.blocks=Array.from({length:92},(_,i)=>[
    ...(i?[makeBlock('pagebreak')]:[]),
    {...makeBlock('h2'),text:'Page '+(i+1)},
    {...makeBlock('paragraph'),text:'Mon carnet.'},
  ]).flat()
  const original=articleFile(a)
  assert.equal(readArticleFile(original).blocks.length,275)
  const source=articleBook(a,true)
  assert.equal(source.includes('id="contents"'),false)
  assert.equal((source.match(/class="sheet"/g)||[]).length,91)
  assert.throws(()=>readArticleFile(JSON.stringify({...JSON.parse(original),layout:undefined,kind:'article'})))
})
test('Book values stay inside the design model and author text remains literal',()=>{
  const d=bookStarters[0].make(newArticle('UTC','en','book'),false)
  d.title=d.layout.author=d.layout.cover.blurb=d.blocks[0].print.bookmark='<img src=x>'
  const original=articleFile(d)
  const files=articleBundle(d,false)
  for(const key of ['cover.html','book.html'])assert.ok(!new TextDecoder().decode(files[key]).includes('<img src=x>'))
  for(const patch of [
    x=>x.layout.accent='pink',x=>x.layout.columns=4,x=>x.layout.paper='Custom',
    x=>x.layout.cover.spineMM=85,x=>x.layout.cover.graphic='invalid',
    x=>x.blocks[0].print.rule='invalid',x=>x.blocks[0].print.role='other',x=>x.blocks[0].print.columns=0,
    x=>x.kind='article'
  ]) {
    const next=JSON.parse(original)
    patch(next)
    assert.throws(()=>readArticleFile(JSON.stringify(next)))
  }
})
