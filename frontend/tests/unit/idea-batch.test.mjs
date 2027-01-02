import assert from 'node:assert/strict'
import test from 'node:test'
import { distinctIdeaBatch } from '../../src/features/composition/ideaBatch.ts'
test('materialized layout batch is bounded, prefers readable variants, does not count fresh IDs as design difference',()=>{
  let calls=0
  const candidates=distinctIdeaBatch((slot,attempt)=>{
    calls++
    if(slot===3&&attempt===0)throw Error('Missing native asset')
    return {id:String(calls),visual:attempt===0?'repeated':slot+'-'+attempt,score:attempt===0?.5:1}
  },idea=>idea.visual,idea=>idea.score)
  assert.ok(calls<=12)
  assert.equal(candidates.length,4)
  assert.equal(new Set(candidates.map(c=>c.idea.visual)).size,4)
  assert.ok(candidates.every(c=>c.score===1))
})
test('insufficient genuinely distinct or review-ready results are explicit; never fabricate extra designs',()=>{
  let calls=0
  const batch=distinctIdeaBatch((slot,attempt)=>{calls++;return {id:calls,visual:'same',score:.4}},x=>x.visual,x=>x.score)
  assert.equal(calls,12)
  assert.equal(batch.length,1)
  assert.equal(batch[0].score,.4)
  assert.deepEqual(distinctIdeaBatch(()=>{throw Error('missing')},()=>'',()=>1),[])
})
test('quality retries retain the same curated family and slot order',()=>{
  const result=distinctIdeaBatch((slot,attempt)=>({name:attempt===1?'replacement':String(slot),signature:slot+'-'+attempt,score:attempt===1?1:.4}),x=>x.signature,x=>x.score,x=>x.name)
  assert.deepEqual(result.map(r=>r.idea.name),['0','1','2','3'])
  assert.ok(result.every(r=>r.score===.4))
})
