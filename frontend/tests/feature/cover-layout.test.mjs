import { test } from 'node:test'
import assert from 'node:assert/strict'
import { articleFile, readArticleFile, newArticle } from '../../src/features/articles/articlePlan.ts'
import { bookStarters } from '../../src/features/articles/bookStarters.ts'
import { bookCoverHTML, bookCoverSVG, isBookCover, makeBookCover } from '../../src/features/articles/bookCover.ts'
import { isbnBars, isbnDigits, validISBN, coverLayout } from '../../src/features/articles/coverLayout.ts'

test('ISBN-13 uses checked Bookland numbers only and includes the EAN-13 guards',()=>{
  const code='9780306406157'
  assert.equal(isbnDigits('ISBN-13 978-0-306-40615-7'),code)
  assert.equal(isbnDigits('978 0 306 40615 7'),code)
  assert.ok(validISBN('9791090636071'))
  for(const bad of [null,code+'\n',code.slice(0,12),'9780306406150','9790000000001','97800000000AA','1234567890128']) {
    assert.equal(validISBN(bad),false)
    assert.throws(()=>isbnBars(bad))
  }
  const encoded=isbnBars(code)
  assert.equal(encoded.length,95)
  // Independent EAN digit patterns for 9 | 780306 | 406157.
  assert.equal(encoded,[
    '101','0111011','0001001','0100111','0111101','0100111','0101111',
    '01010','1011100','1110010','1010000','1100110','1001110','1000100','101'
  ].join(''))
})

test('Cover overrides remain scoped to the correct faces in the editor, offline copy and print',()=>{
  const a=bookStarters[0].make(newArticle('UTC','en','book'),false)
  const c=a.layout.cover
  c.isbn='9780306406157'
  c.positions={title:{x:7,y:6,w:70,h:30},isbn:{x:60,y:80,w:28,h:16}}
  for(const paper of ['A4','A5','Letter']){
    const front=bookCoverSVG(c,'Guide','Editor',paper,'front')
    const back=bookCoverSVG(c,'Guide','Editor',paper,'back')
    const spine=bookCoverSVG(c,'Guide','Editor',paper,'spine')
    assert.doesNotMatch(front,/9780306406157/)
    assert.doesNotMatch(spine,/9780306406157/)
    assert.match(back,/ISBN 9780306406157/)
    assert.match(front,/data-piece="title"/)
    assert.equal((bookCoverHTML(c,'Guide','Editor',paper).match(/ISBN 9780306406157/g)||[]).length,1)
  }
  const copy=readArticleFile(articleFile(a))
  assert.deepEqual(copy.layout.cover,c)
  assert.deepEqual(coverLayout(copy.layout.cover,'Editor').title,c.positions.title)
  assert.equal(isBookCover({...c,isbn:'9780306406150'}),false)
  for(const positions of [null,[],{extra:c.positions.title},{isbn:c.positions.title},
    {blurb:{x:4,y:10,w:100,h:20}},{title:{x:1,y:1,w:30,h:4.5}},{graphic:{x:1,y:2,w:3,h:4,z:1}}]){
    assert.equal(isBookCover({...makeBookCover(),positions}),false)
  }
})

test('genuine full-bleed front background sits below editable text and rejects remote images',()=>{
  const src='data:image/jpeg;base64,/9j/2Q=='
  const cover={...makeBookCover(),frontPhoto:src,frontPhotoShade:32}
  assert.equal(isBookCover(cover),true)
  assert.equal(isBookCover({...cover,frontPhoto:'https://invalid.test/photo.jpg'}),false)
  assert.equal(isBookCover({...cover,frontPhotoShade:71}),false)
  assert.equal(isBookCover({...makeBookCover(),frontPhotoShade:30}),false)
  const svg=bookCoverSVG(cover,'Guide','Author','A5','front')
  assert.ok(svg.includes('data-cover-background="true"')&&svg.includes('preserveAspectRatio="xMidYMid slice"')&&svg.includes('opacity="0.32"'))
  assert.ok(svg.indexOf('data-cover-background')<svg.indexOf('data-piece="title"'))
  assert.ok(!bookCoverSVG(cover,'Guide','Author','A5','back').includes('data-cover-background'))
})
