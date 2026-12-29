import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stageOptions, validStage } from '../../src/features/video/stage3d/validateStage.ts'
import { cast, setCast, visibleCast, cameraAvailable, performances, direct } from '../../src/features/video/stage3d/characterDirection.ts'

test('Each character can carry its own look through project JSON', () => {
  for (const role of ['pip','nori']) {
    for (const part of ['Model','Mood','Skin','Outfit']) {
      const key=role+part
      for (const value of stageOptions[key]) {
        const stage={setting:'studio',[key]:value}
        assert.ok(validStage(JSON.parse(JSON.stringify(stage))))
      }
      for (const value of ['unregistered',0,{},null,undefined]) assert.equal(validStage({[key]:value}),false)
    }
  }
  assert.equal(validStage({setting:'studio',model:'maya'}),false)
  assert.equal(validStage({pipSkin:'navy',noriOutfit:'light'}),false)
})

test('Lighthouse casts are unchanged, including characters hidden by action',()=>{
  assert.equal(cast({},'pip'),'robot')
  const old=Object.freeze({setting:'workshop',pip:'hide',nori:'point',speaker:'nori',speechCurve:'f30'})
  assert.deepEqual(visibleCast(old),['nori'])
  const switched=setCast(old,'pip','maya')
  assert.equal(cast(switched,'pip'),'maya')
  assert.equal(switched.pip,'idle')
  assert.equal(switched.speaker,'nori')
  assert.equal(switched.speechCurve,'f30')
  assert.deepEqual(visibleCast(switched),['pip','nori'])
  assert.deepEqual(visibleCast({...switched,setting:'coast'}),[])
  assert.equal(cameraAvailable({...switched,setting:'studio'},'gears'),false)
  assert.equal(cameraAvailable({...switched,setting:'studio'},'lantern'),false)
})

test('A hidden actor cannot keep a close-up or a speaking slot',()=>{
  const original=Object.freeze({setting:'studio',pipModel:'maya',noriModel:'leo',camera:'pip',speaker:'both',pip:'walk'})
  const solo=setCast(original,'pip','hidden')
  assert.equal(solo.camera,'pair')
  assert.equal(solo.speaker,'nori')
  assert.equal(cameraAvailable(solo,'pip'),false)
  assert.equal(cameraAvailable(solo,'nori'),true)
  assert.equal(setCast(solo,'pip','maya').pip,'walk')
  assert.equal(setCast(solo,'nori','hidden').speaker,'none')
})

test('One-click direction keeps the cast, wardrobe and existing voice envelope',()=>{
  const stage=Object.freeze({setting:'studio',pipModel:'hidden',noriModel:'maya',noriOutfit:'navy',
    noriSkin:'light',speechCurve:'035f0',talkFrom:0,talkUntil:3})
  for (const action of performances) {
    const directed=direct(stage,action)
    assert.ok(validStage(directed))
    assert.ok(directed.nori)
    assert.deepEqual(visibleCast(directed),['nori'])
    for (const key in stage) assert.equal(directed[key],stage[key])
  }
  assert.equal(direct(stage,'present').speaker,'nori')
  assert.equal(direct(stage,'greet').camera,'nori')
  assert.equal(direct(stage,'walk').nori,'walk')
  assert.equal(direct({...stage,pipModel:'leo'},'celebrate').nori,'cheer')
})
