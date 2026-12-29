import assert from 'node:assert/strict'
import test from 'node:test'
import { analyse, compose, headings, wordCount } from '../../src/verso-agent/index.ts'
import { topics } from '../../src/verso-agent/lexicon.ts'
import { formats } from '../../src/verso-agent/index.ts'

const school = {
  topic:'School admissions, parents, duplicate document requests',
  goal:'guide', audience:'', tone:'direct', lang:'en', facts:[], action:'',
}
const req = {
  brief:school, kind:'carousel', count:4, maxWords:70, seed:0,
  title:'How to stop asking parents for the same document twice',
}

test('Subject and format suggestions match complete words in either language, independently of case or accents', () => {
  const a = analyse(school)
  assert.equal(a.subject,'School admissions')
  assert.match(a.audience,/admissions/)
  assert.deepEqual(a.kinds,['post','carousel','infographic'])
  assert.ok(a.keywords.includes('parents'))
  assert.equal(analyse({...school,topic:'School admissions and paperwork'}).subject,a.subject)
  assert.equal(analyse({...school,topic:'CONCEPTION DE SITES WEB POUR LES ECOLES',lang:'fr'}).subject,'Site web de l’école')
  assert.equal(analyse({...school,topic:'IDENTITE VISUELLE',lang:'fr'}).subject,'Identité visuelle')
  assert.equal(analyse({...school,topic:'Logosynthesis and brandishing'}).recognised,false)
  assert.equal(analyse({...school,topic:''}).recognised,false)
})

test('Headline ranking, required phrases, exclusion and deterministic alternatives never change the source', () => {
  const originals = headings(school)
  assert.equal(new Set(originals.map(h=>h.angle)).size,6)
  assert.equal(originals.find(h=>h.angle==='benefit').title,req.title)
  const ranked=headings(school,{weights:{question:2, steps:-3}})
  assert.equal(ranked[0].angle,'question')
  assert.equal(ranked.at(-1).angle,'steps')
  const alternate = headings(school,{seed:1,exclude:originals.map(h=>h.title)})
  assert.equal(alternate.length,6)
  assert.ok(alternate.every(a=>originals.every(b=>b.title!==a.title)))
  const keep = 'école 🌊'
  const forced = headings(school,{keep})
  assert.ok(forced.length && forced.every(h=>h.title.includes(keep)))
  assert.deepEqual(headings(school,{keep:'x'.repeat(107)}),[])
  assert.deepEqual(headings(school),originals)
})

test('A school campaign fits four sections plus cover, with a separate caption and complete sentence alternatives', () => {
  const first=compose(req)
  assert.deepEqual(first.issues,[])
  assert.equal(first.copy.sections.length,4)
  assert.equal(first.copy.title,req.title)
  assert.equal(first.words,wordCount([first.copy.title,...first.copy.sections.flatMap(p=>[p.title,p.body])].join('\n')))
  assert.ok(first.words<=70)
  const locks={0:first.copy.sections[0],2:first.copy.sections[2],3:first.copy.sections[3]}
  const revised=compose({...req,locks,seed:1})
  assert.deepEqual(revised.issues,[])
  assert.notEqual(revised.copy.sections[1].body,first.copy.sections[1].body)
  for(const [i,s] of Object.entries(locks))assert.deepEqual(revised.copy.sections[i],s)
  assert.deepEqual(compose(req),first)
  const tight=compose({...req,maxWords:first.words-3})
  assert.deepEqual(tight.issues,[])
  assert.ok(tight.words<=first.words-3)
  assert.ok(tight.copy.sections.every(s=>/[.?]$/.test(s.body)))
})

test('Infeasible requests are reported, including removed locks and budgets that cannot hold the approved words', () => {
  const frozen=Object.freeze({title:'Keep this',body:'An approved passage with an emoji 🌳',locked:true})
  const result=compose({...req,maxWords:3,locks:{1:frozen}})
  assert.match(result.issues[0],/at least/)
  assert.deepEqual(result.copy.sections[1],frozen)
  assert.match(compose({...req,locks:{4:frozen}}).issues[0],/Unlock/)
  assert.match(compose({...req,brief:{...school,lang:'fr'},maxWords:1}).issues[0],/au moins/)
  for(const count of [0,1,2.3,9,NaN,Infinity])assert.ok(compose({...req,count}).issues.length)
  for(const maxWords of [0,-1,1.5,5001,Infinity,NaN])assert.ok(compose({...req,maxWords}).issues.length)
  assert.ok(compose({...req,kind:'post',count:2}).issues.length)
})

test('Audience changes the angle and practical advice, without guessing the reader from an incidental keyword', () => {
  const brief = {...school,audience:'Parents'}
  const titles = headings(brief)
  assert.ok(titles.some(h=>h.title.includes('Parents')))
  const next = compose({...req,brief,title:titles[0].title})
  assert.deepEqual(next.issues,[])
  assert.match(next.copy.sections[0].body,/your child/)
  assert.doesNotMatch(compose(req).copy.sections[0].body,/your child/)
  assert.match(compose({...req,brief:{...school,audience:'Directors'}}).copy.caption,/Directors/)
})

test('Unknown topics wait for source material. Each point stays verbatim, including those beyond the section count', () => {
  const unknown = {...school,topic:'Town pottery circle'}
  assert.match(compose({...req,brief:unknown}).issues[0],/fact/)
  const facts = ['Registration is free.','Saturday at 10 am.','Bring a towel.','Venue details by email.']
  const brief={...unknown,facts,action:'Reserve a place.'}
  for (const kind of formats) {
    const r={...req,brief,title:'Pottery at the weekend',count:kind==='post'?1:2,kind}
    const result=compose(r)
    assert.deepEqual(result.issues,[])
    const {sections,caption}=result.copy
    assert.ok(sections[0].body.includes(facts[0]))
    assert.ok(sections.at(-1).body.includes(brief.action))
    assert.equal(caption.split(brief.action).length,2)
    for (const fact of facts) {
      assert.equal(caption.split(fact).length,2)
      if(kind==='article'||kind==='book')assert.ok(sections[0].body.includes(fact))
    }
  }
})

test('All editorial topics have bilingual openings, finite alternatives and usable copy across all seven formats', () => {
  for (const topic of topics) for (const lang of ['en','fr']) {
    const brief = {...school,topic:topic.cues[0],lang}
    const voice = topic[lang]
    assert.equal(analyse(brief).subject,voice.subject)
    const original=headings(brief)
    assert.deepEqual(new Set(original.map(h=>h.title)),new Set(Object.values(voice.titles)))
    for(const kind of formats) for(const seed of [0,1]) {
      const count=kind==='post'?1:8
      const r={...req,brief,title:original[0].title,count,kind,maxWords:500,seed}
      const {copy,issues}=compose(r)
      assert.deepEqual(issues,[])
      assert.equal(copy.sections.length,count)
      assert.ok(copy.sections.every(s=>s.title.trim()&&s.body.trim()))
      assert.equal(new Set(copy.sections.map(s=>s.body)).size,count)
      assert.ok(copy.caption.includes(copy.title))
    }
  }
})

test('Headline refinements keep complete phrases, use distinct registers and explain exhaustion through an empty result', () => {
  for (const lang of ['en','fr']) {
    const input={...school,lang}
    const before=headings(input).find(h=>h.angle==='question').title
    const args={keep:'parents',before}
    const shorter=headings(input,{...args,style:'shorter'})
    assert.ok(shorter.length)
    assert.ok(shorter.every(h=>h.title.includes('parents')&&h.title.length<before.length))
    assert.deepEqual(headings(input,{...args,style:'shorter',before:'parents'}),[])
    const direct=headings(input,{...args,style:'direct'})
    const formal=headings(input,{...args,style:'formal'})
    assert.ok(direct.length&&formal.length)
    assert.ok([...direct,...formal].every(h=>h.title.includes('parents')&&h.title!==before))
    assert.ok(formal.every(f=>direct.every(d=>f.title!==d.title)))
    assert.deepEqual(headings(input,{...args,style:'formal',exclude:[...formal,...headings(input,{...args,style:'formal',seed:1})].map(h=>h.title)}),[])
  }
})
