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

test('The editable index follows real page starts, escapes custom labels and excludes front matter',()=>{
  const a=newArticle('UTC','en','book')
  const contents={title:'Reference <&>',include:'pages',front:false,numbers:true,links:true,list:'numbered',font:'sans',leader:'dots'}
  a.layout={...defaultLayout,contents}
  a.blocks=[
    {...makeBlock('h2'),text:'Before',print:{part:'front'}},
    {...makeBlock('h2'),text:'Opening & shade',print:{part:'body'}},
    {...makeBlock('pagebreak')},
    {...makeBlock('paragraph'),text:'The page body',print:{pageTitle:'Reading room'}},
    {...makeBlock('h3'),text:'A short section'},
  ]
  const restored=readArticleFile(articleFile(a))
  assert.deepEqual(restored.layout.contents,contents)
  const navigation=articleBook(restored,false).match(/<nav aria-labelledby="contents"[^]*?<\/nav>/)[0]
  assert.match(navigation,/Reference &lt;&amp;&gt;/)
  assert.match(navigation,/Opening &amp; shade<\/a><i><\/i><b>1<\/b>/)
  assert.match(navigation,/Reading room<\/a><i><\/i><b>2<\/b>/)
  assert.doesNotMatch(navigation,/Before|A short section/)
  a.layout.contents={...contents,links:false,numbers:false,include:'sections'}
  const plain=articleBook(a,false).match(/<nav aria-labelledby="contents"[^]*?<\/nav>/)[0]
  assert.match(plain,/<strong>A short section<\/strong>/)
  assert.doesNotMatch(plain,/<a |<b>/)
  a.layout.contents={...contents,leader:'unknown'}
  assert.throws(()=>articleBook(a,false))
})

test('Offline digital book is a standalone publication with explicit cover, linked contents and local recording options',async()=>{
  const {offlineDigitalBook}=await import('../../src/features/articles/offlineDigitalBook.ts')
  const {unzipSync,strFromU8}=await import('fflate')
  const a=bookStarters[0].make(newArticle('UTC','en','book'),false)
  const src='data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='
  a.blocks.push({...makeBlock('audio'),src,alt:'Reading cue',caption:'Authored caption <&>'})
  const snapshot=JSON.stringify(a)
  const full=unzipSync(new Uint8Array(await offlineDigitalBook(a,false,{cover:true,contents:true,embedRecordings:true}).arrayBuffer()))
  assert.deepEqual(Object.keys(full).sort(),['README.txt','index.html'])
  const html=strFromU8(full['index.html'])
  assert.match(html,/class="digital-cover"/)
  assert.match(html,/img-src data:; media-src data:/)
  assert.match(html,/id="contents"/)
  assert.match(html,/<audio controls/)
  assert.ok(html.includes(src))
  assert.match(html,/Authored caption &lt;&amp;&gt;/)
  const stripped=strFromU8(unzipSync(new Uint8Array(await offlineDigitalBook(a,false,{cover:false,contents:false,embedRecordings:false}).arrayBuffer()))['index.html'])
  assert.doesNotMatch(stripped,/class="digital-cover"|id="contents"|<audio controls|data:audio\/wav/)
  assert.match(stripped,/Reading cue/)
  assert.match(stripped,/Authored caption &lt;&amp;&gt;/)
  assert.equal(JSON.stringify(a),snapshot)
})

test('Media transcripts are authored text, round-trip independently of captions and respect offline export choices',async()=>{
  const {offlineDigitalBook}=await import('../../src/features/articles/offlineDigitalBook.ts')
  const {unzipSync,strFromU8}=await import('fflate')
  const a=bookStarters[0].make(newArticle('UTC','en','book'),false)
  const reading='Words spoken \n <script>alert(1)</script>'
  const local={...makeBlock('audio'),src:'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==',alt:'Recording',caption:'Short caption',transcript:reading}
  a.blocks.push(local)
  const reopened=readArticleFile(articleFile(a))
  assert.equal(reopened.blocks.at(-1).transcript,reading)
  const options={cover:false,contents:false,embedRecordings:false,includeTranscripts:true}
  const unpack=async options=>strFromU8(unzipSync(new Uint8Array(await offlineDigitalBook(a,false,options).arrayBuffer()))['index.html'])
  const full=await unpack(options)
  assert.match(full,/Short caption/)
  assert.match(full,/Words spoken/)
  assert.match(full,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(full,/<script>|data:audio\/wav/)
  const omitted=await unpack({...options,includeTranscripts:false})
  assert.match(omitted,/Short caption/)
  assert.doesNotMatch(omitted,/Words spoken/)
  for(const transcript of ['x'.repeat(16001),'invalid\u0000control']){
    assert.throws(()=>readArticleFile(articleFile({...a,blocks:[...a.blocks.slice(0,-1),{...local,transcript}]})))
  }
  assert.throws(()=>readArticleFile(articleFile({...a,blocks:[...a.blocks.slice(0,-1),{...makeBlock('paragraph'),text:'Caption',transcript:reading}]})))
})

test('Named matter groups stay private unless explicitly included in real contents; continuation links are never duplicated',async()=>{
  const a=newArticle('UTC','en','book')
  const block=(text,print,kind='paragraph')=>({...makeBlock(kind),text,print})
  const pb=()=>makeBlock('pagebreak')
  a.blocks=[
    block('Opening prose',{part:'front',matterGroup:'Preface collection',pageTitle:'Opening'}),
    pb(),block('Preface continued',{part:'front',matterGroup:'Preface collection',pageTitle:'Continuation'}),
    pb(),block('Chapter one',{part:'body'},'h2'),block('Main story'),
    pb(),block('Bibliography prose',{part:'back',matterGroup:'Bibliography collection',pageTitle:'Bibliography'}),
    pb(),block('Evidence prose',{part:'back',matterGroup:'Appendix A',pageTitle:'Evidence'}),
    pb(),block('Evidence continued',{part:'back',matterGroup:'Appendix A',pageTitle:'Evidence continuation'}),
  ]
  a.title='A grouped book'
  a.layout={...defaultLayout,toc:true,contents:{title:'Index',include:'chapters',front:true,numbers:true,links:true,list:'numbered',font:'serif',leader:'dots'}}
  const index=source=>source.match(/<nav aria-labelledby="contents"[^]*?<\/nav>/)?.[0]||''
  const privateIndex=index(articleBook(a,false))
  assert.doesNotMatch(privateIndex,/Preface collection|Appendix A|Bibliography collection/)
  a.layout.contents.matterGroups=true
  const reopened=readArticleFile(articleFile(a))
  assert.equal(reopened.layout.contents.matterGroups,true)
  const source=articleBook(reopened,false)
  const contents=index(source)
  assert.match(contents,/Preface collection<\/a><i><\/i><b>i<\/b>/)
  assert.match(contents,/Bibliography collection<\/a><i><\/i><b>2<\/b>/)
  assert.match(contents,/Appendix A<\/a><i><\/i><b>3<\/b>/)
  assert.equal((contents.match(/Appendix A/g)||[]).length,1)
  for(const match of contents.matchAll(/href="#([^"]+)"/g))assert.ok(source.includes('id="'+match[1]+'"'))
  reopened.layout.contents.front=false
  assert.doesNotMatch(index(articleBook(reopened,false)),/Preface collection/)
  assert.match(index(articleBook(reopened,false)),/Appendix A/)
  const {arrange,pageInfo,sheetsOf}=await import('../../src/features/articles/documentPages.ts')
  const {bookStructure}=await import('../../src/features/articles/bookDesign.ts')
  const pages=pageInfo(sheetsOf(reopened.blocks,bookStructure(reopened.blocks,false,reopened.layout)),bookStructure(reopened.blocks,false,reopened.layout))
  const shifted=arrange(pages,4,{kind:'position',part:'back',division:'',matterGroup:'Appendix A',title:'Evidence',to:3,wholePart:true},true)
  reopened.blocks=shifted.blocks
  const movedIndex=index(articleBook(reopened,false))
  assert.match(movedIndex,/Appendix A<\/a><i><\/i><b>2<\/b>/)
  assert.match(movedIndex,/Bibliography collection<\/a><i><\/i><b>4<\/b>/)
  assert.ok(movedIndex.indexOf('Appendix A')<movedIndex.indexOf('Bibliography collection'))
})

test('Reader chapter summary counts only actual main-text chapter headings, not matter or subheadings',async()=>{
  const {bookStructure, mainChapterCount}=await import('../../src/features/articles/bookDesign.ts')
  const block=(kind,text,print)=>({...makeBlock(kind),text,print})
  const front=[block('h2','Preface',{part:'front'}),block('h2','Acknowledgements')]
  const body=[block('h2','Chapter 1',{part:'body'}),block('h3','Subheading'),block('paragraph','Body')]
  const second=[block('pagebreak',''),block('h2','Chapter 2'),block('paragraph','Body')]
  const back=[block('h2','Appendix',{part:'back'}),block('h2','Glossary')]
  assert.equal(mainChapterCount(bookStructure([...front,...body,...second,...back],false)),2)
  assert.equal(mainChapterCount(bookStructure([...front,...body,...back],true)),1)
  assert.equal(mainChapterCount(bookStructure([...front,...back],false)),0)
  assert.equal(mainChapterCount(bookStructure([],false)),0)
  assert.equal(mainChapterCount(bookStructure([block('h2','Implicit body')],false)),1)
})
