import test from 'node:test'
import assert from 'node:assert/strict'
import {validStage,stageOptions} from '../../src/features/video/stage3d/validateStage.ts'

test('Every 3D performance control survives JSON round trips',()=>{
  for(const [field,values] of Object.entries(stageOptions)){
    for(const value of values){
      const stage=field==='action'?{pip:value,nori:value}:{[field]:value}
      assert.ok(validStage(JSON.parse(JSON.stringify(stage))))
    }
  }
  assert.ok(validStage({speaker:'nori',talkFrom:0,talkUntil:0,seed:65535,wind:1}))
  assert.ok(validStage({gear:'fallen',setting:'workshop'}))
})
test('Malformed timing, out-of-range values and unrelated fields fail closed',()=>{
  for(const invalid of [false,0,null,[],{speaker:'third'},{pip:'jump'},{action:'idle'},
    {nori:1},{wind:-1},{wind:Infinity},{seed:.5},{seed:65536},{wind:1.01},
    {talkUntil:86401},{talkFrom:2,talkUntil:1},{speaker:['both']},{talkFrom:NaN},
    {camera:'unregistered'},{light:'on',source:'not a field'}])assert.equal(validStage(invalid),false)
})

test('A recorded performance keeps its remaining syllables when split',async()=>{
  const {defaults,splitTiming}=await import('../../src/features/animation/timing.ts')
  const {speechCurves}=await import('../../src/features/video/films/speechCurves.ts')
  assert.equal(speechCurves.length,24)
  for(const speechCurve of speechCurves)assert.ok(validStage({speaker:'pip',speechCurve}))
  for(const speechCurve of ['abcdX','f'.repeat(1025),false,1])assert.equal(validStage({speechCurve}),false)
  const stage={speaker:'pip',speechCurve:'012345678',talkFrom:1,talkUntil:5}
  const [a,b]=splitTiming({...defaults,stage},3,8)
  assert.deepEqual(a.timing.stage,stage)
  assert.deepEqual(b.timing.stage,{speaker:'pip',speechCurve:'45678',talkFrom:0,talkUntil:2})
})

test('Speech intensity is optional, finite, bounded and preserves an explicit zero',()=>{
  for(const intensity of [0,.7,1])assert.ok(validStage(JSON.parse(JSON.stringify({setting:'studio',speaker:'pip',speechIntensity:intensity}))))
  for(const intensity of [-.01,1.01,NaN,Infinity,null,'0.7'])assert.equal(validStage({speechIntensity:intensity}),false)
})

test('Per-actor action speed is portable, optional and strictly bounded',()=>{
  for(const n of [.75,1,1.5])assert.ok(validStage(JSON.parse(JSON.stringify({pipActionSpeed:n,noriActionSpeed:n}))))
  for(const key of ['pipActionSpeed','noriActionSpeed'])
    for(const value of [.74,1.51,NaN,Infinity,null,'1.25'])assert.equal(validStage({[key]:value}),false)
})
