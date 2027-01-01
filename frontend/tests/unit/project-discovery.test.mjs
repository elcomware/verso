import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesMetadata, compareSavedDates } from '../../src/features/workspace/projectDiscovery.ts'

const book=['Le jardin des idées','Sam Rivera','Campaigns / Éducation','book','Books','Livres','fr']
const poster=['Portrait of the coast',undefined,'Launches / Summer','poster','Posters','Affiches',undefined]

test('saved-project metadata search finds actual title, author, folder and category across content types',()=>{
  for(const query of ['jardin','SAM RIVERA','education','campAIGNS education','sam livre','JARDIN fr'])
    assert.equal(matchesMetadata(query,book),true,query)
  for(const query of ['portrait','summer affiche','launches poster'])
    assert.equal(matchesMetadata(query,poster),true,query)
  for(const query of ['sam coast','unrecorded author','summit','draft','campaigns portrait'])
    assert.equal(matchesMetadata(query,poster),false,query)
  assert.equal(matchesMetadata('',book),true)
})

test('recorded dates sort consistently and missing/damaged dates remain last in both directions',()=>{
  const earlier='2025-01-01T00:00:00Z',later='2026-01-01T00:00:00Z'
  assert.ok(compareSavedDates(earlier,later,false)>0)
  assert.ok(compareSavedDates(earlier,later,true)<0)
  for(const invalid of ['', 'broken-date'])for(const oldest of [true,false]){
    assert.equal(compareSavedDates(invalid,later,oldest),1)
    assert.equal(compareSavedDates(later,invalid,oldest),-1)
    assert.equal(compareSavedDates('',invalid,oldest),0)
  }
})

test('empty search groups stay contiguous without losing rank order inside groups',async()=>{
  const {groupContiguously}=await import('../../src/features/workspace/projectDiscovery.ts')
  const options=[{group:'Favourites',title:'Book'},{group:'Tools',title:'New'},{group:'Image sources',title:'Find free images'},{group:'Tools',title:'Settings'}]
  assert.deepEqual(groupContiguously(options).map(v=>v.title),['Book','New','Settings','Find free images'])
})

test('saved-text excerpts mark actual accented characters and preserve source text',async()=>{
  const {matchedExcerpt}=await import('../../src/features/workspace/projectDiscovery.ts')
  assert.deepEqual(matchedExcerpt('A quiet walk to the café after work.','cafe after'),{before:'A quiet walk to the ',match:'café after',after:' work.'})
  assert.equal(matchedExcerpt('x'.repeat(200)+' café after work','cafe after').match,'café after')
  assert.equal(matchedExcerpt('Other topic','cafe after'),undefined)
  assert.equal(matchedExcerpt('Cafe\u0301 after','cafe after').match,'Cafe\u0301 after')
})
