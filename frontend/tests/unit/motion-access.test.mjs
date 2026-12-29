import assert from 'node:assert/strict'
import test from 'node:test'
import { getMotionAccess, getSceneAccess, optionKey } from '../../src/features/animation/motionAccess.ts'
import { allows, catalogue } from '../../src/features/plans/catalogue.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { startDrawing } from '../../src/features/animation/fitMotion.ts'
import { drawGroup } from '../../src/features/animation/groupDrawing.ts'
import { blankPage } from '../../src/features/projects/model.ts'

const can=(layer,tier,matrix)=>getMotionAccess(layer).every(key=>{
  assert.ok(catalogue.has(key),key+' is registered')
  return allows(tier,key,matrix)
})

test('The default drawing, hand and writing controls inherit Ultimate, including a group created from plain layers',()=>{
  const page=blankPage()
  const layers=[{id:'text',kind:'text',en:'Hello',folderId:'intro'},{id:'photo',kind:'image',folderId:'intro'}]
  const group=drawGroup({...page,layers},'intro','en')
  assert.equal(group.length,2)
  for(const item of [...group,...layers.map(l=>({...l,motion:startDrawing(l,page)}))]){
    for(const tier of ['Free','Mini','Max'])assert.equal(can(item,tier),false)
    assert.equal(can(item,'Ultimate'),true)
  }
  for(const interactionType of ['draw_trace','scribble_reveal','hand_slide_in','hand_place']){
    const item={kind:'text',motion:{interactionType}}
    assert.equal(can(item,'Max'),false)
    assert.equal(can(item,'Ultimate'),true)
  }
  assert.equal(can({kind:'text',motion:{interactionType:'rise',exitEffect:'hand_erase'}},'Max'),false)
})

test('Ordinary animations remain available, dormant hand settings never trigger a paid effect',()=>{
  for(const interactionType of ['fade','rise','slide','pop','show']){
    const item={kind:'text',motion:{interactionType,presenterEnabled:true,handAssetId:'stylus',exitEffect:'fade_out'}}
    assert.equal(can(item,'Free'),true)
  }
  assert.equal(can({kind:'text',entrance:'pop'},'Free'),true)
  assert.deepEqual(getMotionAccess({kind:'text'}),[])
})

test('Individual doodle tools and animation choices obey owner overrides and category locks',()=>{
  const stylus={kind:'text',motion:{interactionType:'draw_trace',handAssetId:'stylus',presenterEnabled:true}}
  const edited={ultimate:{'motion.tool.stylus':0}}
  assert.equal(can(stylus,'Ultimate',edited),false)
  assert.equal(can({...stylus,motion:{...stylus.motion,handAssetId:'chalk'}},'Ultimate',edited),true)
  assert.equal(can(stylus,'Ultimate',{ultimate:{'motion.tool.stylus':1,'video.doodle':0}}),false)
  assert.equal(can(stylus,'Mini',{mini:{'video.doodle':1}}),true)
  assert.equal(can({kind:'text',motion:{interactionType:'rise',easingCurve:'easeInOutQuad'}},'Free',
    {free:{'motion.easing.easeinoutquad':0}}),false)
  assert.ok(catalogue.has(optionKey('motion.scene','Title fade')))
})

test('A template introducing scene effects checks their own keys and has no side effects for stills',()=>{
  assert.deepEqual(getSceneAccess(),[])
  assert.deepEqual(getSceneAccess(defaults),[])
  const keys=getSceneAccess({...defaults,effect:'Line reveal',fps:60,dissolve:0.2})
  assert.deepEqual(keys,['motion.scene.line_reveal','motion.phase.in','motion.curve.ease_in_out','video.dissolve','video.fps.60'])
  assert.ok(keys.every(k=>catalogue.has(k)))
})
