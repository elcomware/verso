import {test} from 'node:test'
import assert from 'node:assert/strict'
import {neutral,validBrand,brandSwatches,brandWithPalette,sameBrand} from '../../src/features/brand/brand.ts'

test('extra swatches are optional, bounded and unique case-insensitively including roles',()=>{
  const extras=['#ABCDEF','#123456']
  const brand={...neutral,extraSwatches:extras}
  assert.ok(validBrand(neutral))
  assert.ok(validBrand(brand))
  assert.deepEqual(brandSwatches(brand),[neutral.ink,neutral.accent,neutral.paper,...extras])
  for(const value of [['#123'],['#abcdef','#ABCDEF'],[neutral.ink.toLowerCase()],['url(https://example.test)'],
    Array.from({length:14},(_,n)=>'#0000'+n.toString(16).padStart(2,'0')),42,{}])
    assert.equal(validBrand({...neutral,extraSwatches:value}),false)
  assert.ok(sameBrand(brand,JSON.parse(JSON.stringify(brand))))
  assert.ok(!sameBrand(brand,{...brand,extraSwatches:['#123456','#ABCDEF']}))
  assert.ok(sameBrand(neutral,{...neutral,extraSwatches:[]}))
})

test('a named profile uses only actual authored colours and leaves semantic roles unchanged',()=>{
  const profile=[{role:'ink',hex:neutral.ink},{role:'accent',hex:neutral.accent},{role:'paper',hex:neutral.paper},
    {hex:'#aBcDeF'}, {hex:'#ABCDEF'}, {hex:neutral.paper}]
  const next=brandWithPalette(neutral,profile)
  assert.deepEqual(next.extraSwatches,['#aBcDeF'])
  assert.equal(next.accent,neutral.accent)
  assert.equal(next.ink,neutral.ink)
  assert.equal(next.paper,neutral.paper)
  assert.equal(brandWithPalette(next,profile.slice(0,3)).extraSwatches,undefined)
})
