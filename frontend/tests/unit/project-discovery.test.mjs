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
