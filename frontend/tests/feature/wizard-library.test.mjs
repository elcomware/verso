import test from 'node:test'
import assert from 'node:assert/strict'
import {
  start, formats, validState, advance, build, categories, libraryPoints, versoAgent,
  searchPoints, unavailablePoints, maxPoints,
} from '../../src/verso-agent/index.ts'
import { read, storageKey, storeDraft } from '../../src/features/wizard/storage.ts'

const { suggestions, selectPoint, replacePoints } = versoAgent
const limits={available:formats,pages:8,language:'en'}
const point=(text,values={})=>({text,lang:'en',status:'approved',category:'fact',...values})
const draft=s=>build(s,'article',4,320,8,false)
function state(rows=[]) {
  const s=start('en')
  s.title='School admissions'
  s.brief.topic='School admissions'
  s.prefs.facts=rows
  return s
}
const ref='Private-reference XYZ'
const material='School offices reopen on Monday.'
const legacy={lang:'en',text:material,source:ref}

test('CW-02 accepts the exact R6 point shape, migrates on write and rejects malformed approvals', t=>{
  let stored=JSON.stringify(state([legacy]))
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>key===storageKey('client')?stored:null,
    setItem:(key,text)=>{assert.equal(key,storageKey('client'));stored=text},
  }})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  const old=read('client','fr')
  assert.equal(stored,old.text)
  assert.equal(old.failed,false)
  assert.deepEqual(old.state.prefs.facts,[legacy])
  const normal=libraryPoints(old.state.prefs.facts)
  assert.deepEqual(normal,[point(material,{source:ref})])
  const saved=storeDraft('client',replacePoints(old.state,normal),old.text)
  assert.equal(saved.text,stored)
  assert.deepEqual(read('client','en').state.prefs.facts,normal)
  assert.equal(storeDraft('client',old.state,old.text).error,'conflict')
  assert.deepEqual(read('other','en').state.prefs.facts,[])
  for(const f of [null,{...legacy,approved:false},{...legacy,status:'approved'},{...legacy,category:'fact'},
    point(material,{status:'draft'}),point(material,{status:1}),point(material,{category:'custom'}),
    point('  '),point('x'.repeat(221)),point(material,{source:'s'.repeat(161)}),point(material,{lang:'other'})]){
    const broken=state([f])
    assert.equal(validState(broken),false)
    assert.deepEqual(suggestions(broken),[])
    stored=JSON.stringify(broken)
    const result=read('client','en')
    assert.equal(result.failed,true)
    assert.equal(storeDraft('client',result.state,result.text).error,'conflict')
    assert.equal(stored,JSON.stringify(broken))
  }
  assert.equal(validState(state(Array(maxPoints+1).fill(legacy))),false)
  assert.equal(validState({...state(),selectedPoints:[legacy]}),false)
})

test('CW-02 searches all six categories and private sources while ranking only approved topic matches',()=>{
  const rows=categories.map(category=>point('Example '+category,{category,source:'École d’été'}))
  const s=state([...rows,point('Schoolwork'),point('School staff'),point('School admissions are open.'),
    point('School admissions 2027',{status:'pending'}),point('School admissions 2028',{status:'revoked'}),
    point('École du cœur',{lang:'fr'}),point('Unrelated material',{source:'School admissions'})])
  for(const category of categories)assert.deepEqual(searchPoints(rows,"ETE ecole",category),rows.filter(f=>f.category===category))
  const before=structuredClone(s)
  const results=suggestions(s)
  assert.deepEqual(results.slice(0,2).map(m=>m.matches),[2,1])
  assert.ok(results.slice(2).every(m=>m.matches===0))
  assert.deepEqual(results.map(m=>m.point.text).slice(0,2),['School admissions are open.','School staff'])
  assert.equal(suggestions(s,'202').length,0)
  assert.equal(suggestions(s,"d'ete",'publication').length,1)
  assert.equal(suggestions(s,'school admissions').length,2)
  assert.deepEqual(s,before)
  assert.equal(selectPoint(s,'École du cœur'),undefined)
  const fr={...s,brief:{...s.brief,lang:'fr',topic:'École'}}
  assert.deepEqual(suggestions(fr,'ecole coeur').map(m=>m.matches),[1])
  assert.equal(suggestions(fr).length,1)
})

test('CW-02 rechecks authority on explicit selection, stage changes, generation and reuse',()=>{
  const s=state([legacy,point('Never chosen')])
  assert.doesNotMatch(JSON.stringify(draft(s)),/reopen|Never chosen|Private-reference/)
  const selected=selectPoint(s,material)
  assert.equal(validState(selected),true)
  assert.deepEqual(s.brief.facts,[])
  assert.deepEqual(selected.brief.facts,[material])
  assert.equal(selectPoint(selected,material),undefined)
  const result=draft(selected)
  assert.ok(result.ok)
  assert.match(JSON.stringify(result.draft),/reopen/)
  assert.doesNotMatch(JSON.stringify(result.draft),/Never chosen|Private-reference/)
  selected.variants.article=result.draft
  const before=structuredClone(selected)
  for(const rows of [[],[point('Replacement')],[point(material,{status:'revoked'})],[point(material,{status:'pending'})],
    [legacy,point(' SCHOOL offices reopen on Monday. ',{status:'revoked'})]]){
    const next=replacePoints(selected,rows)
    assert.equal(selectPoint(state(rows),material),undefined)
    assert.deepEqual(unavailablePoints(next),[material])
    assert.equal(draft(next).ok,false)
    for(let stage=0;stage<5;stage++)assert.equal(advance({...next,stage},limits).code,'approval-required')
    assert.deepEqual(next.variants,before.variants)
    assert.equal(draft(replacePoints(next,[point(material)])).ok,true)
  }
  assert.deepEqual(selected,before)
  const switched={...selected,brief:{...selected.brief,lang:'fr'}}
  assert.equal(draft(switched).ok,false)
  assert.match(advance(switched,{...limits,language:'fr'}).message,/approuvé/)
  const raw=state([point(material,{status:'revoked'})])
  raw.brief.facts=[material.toUpperCase()]
  assert.equal(draft(raw).ok,false)
  const old=state([legacy])
  old.brief.facts=[material]
  assert.equal(draft(replacePoints(old,[])).ok,false)
  const full=state([legacy])
  full.brief.facts=Array(8).fill('One more')
  assert.equal(selectPoint(full,material),undefined)
})

test('CW-02 a withdrawn selection cannot sneak back through a locked paragraph or caption',()=>{
  const s=selectPoint(state([legacy]),material)
  s.active='article'
  s.stage=3
  s.variants.article=draft(s).draft
  const before=structuredClone(s)
  for(const removal of [[],[point(material,{status:'pending'})],[point(material,{status:'revoked'})]]){
    const next=replacePoints(structuredClone(s),removal)
    next.brief.facts=[]
    next.selectedPoints=[]
    const v=next.variants.article
    assert.equal(validState(next),true)
    v.copy.sections[0].locked=true
    assert.match(draft(next).error,/Unlock/)
    assert.equal(advance(next,limits).code,'approval-required')
    v.copy.sections[0].locked=false
    v.captionLocked=true
    v.copy.caption='Read more. '+material
    assert.match(draft(next).error,/Unlock/)
    v.copy.caption='Manually revised caption.'
    const result=draft(next)
    assert.equal(result.ok,true)
    assert.equal(result.draft.copy.caption,v.copy.caption)
    assert.doesNotMatch(JSON.stringify(result.draft),/reopen|Private-reference/)
    assert.ok(JSON.stringify(v).includes(material))
  }
  assert.deepEqual(s,before)
})
