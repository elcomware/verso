import test from 'node:test'
import assert from 'node:assert/strict'
import { families } from '../../src/features/projects/model.ts'
import { patternGroups, overviewPatterns, matchingPhotos, colourSearch } from '../../src/features/backgrounds/backgroundShelf.ts'

test('Overview lists real procedural style IDs and searches every existing texture family',()=>{
  const full=patternGroups.flatMap(group=>group.choices)
  assert.equal(full.length,25)
  assert.equal(new Set(full).size,25)
  const featured=overviewPatterns('')
  assert.equal(featured.length,4)
  assert.ok(featured.every(style=>full.includes(style)&&style!==12))
  assert.deepEqual(overviewPatterns('Prism'),[families.indexOf('Prism')])
  assert.equal(overviewPatterns('Textures').length,24)
  assert.deepEqual(overviewPatterns('nonsense'),[])
  assert.deepEqual(overviewPatterns('Détaillé'),[6,7,8,9,10,11])
})
test('Only actual supplied photography is featured and searchable in both languages',()=>{
  const assets=[['Courtyard','a'],['Furniture','b'],['Mountains','c']]
  assert.deepEqual(matchingPhotos(assets,'').map(row=>row[0]),['Courtyard','Furniture'])
  assert.deepEqual(matchingPhotos(assets,'Montagnes'),[['Mountains','c']])
  assert.deepEqual(matchingPhotos(assets,'Cour'),[['Courtyard','a']])
  assert.deepEqual(matchingPhotos(assets,'photo'),assets)
  assert.deepEqual(matchingPhotos([['Mountains','c']],'courtyard'),[])
  assert.deepEqual(matchingPhotos([],''),[])
})
test('Color tools stay reachable for colour and hex searches, not unrelated photo/texture names',()=>{
  assert.equal(colourSearch(''),true)
  assert.equal(colourSearch('COULEUR'),true)
  assert.equal(colourSearch('#AABBCC'),true)
  assert.equal(colourSearch('Furniture'),false)
})
