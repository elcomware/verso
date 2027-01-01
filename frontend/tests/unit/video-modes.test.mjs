import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {firstTab,firstSceneTab,initialMode,modeAccess,studioStarters} from '../../src/features/video/modePolicy.ts'
import {validStage} from '../../src/features/video/stage3d/validateStage.ts'
import {stageLabel} from '../../src/features/video/stage3d/characterDirection.ts'

test('mode suggestions leave the source intact and prioritise the visual base over overlays',()=>{
  const layer=Object.freeze({motion:{interactionType:'pop'}})
  const layers=Object.freeze([layer])
  assert.equal(initialMode({}),'edit')
  assert.equal(initialMode({layers}),'animate')
  assert.equal(initialMode({layers,timing:{source:{asset:'demo'}}}),'edit')
  assert.equal(initialMode({layers,timing:{stage:studioStarters.pair}}),'3d')
  assert.equal(initialMode({layers:[{motion:{interactionType:'hand_place'}},layer]}),'doodle')
  assert.equal(initialMode({layers:[{motion:{interactionType:'draw_trace'},hidden:true},layer]}),'animate')
  assert.deepEqual(Object.keys(modeAccess).map(firstTab),['Video','Animate','Animate','Stage'])
  assert.equal(firstSceneTab('animate',true,true),'Cast')
  assert.equal(firstSceneTab('animate',false,true),'Animate')
  assert.equal(firstSceneTab('animate',true,false),'Animate')
  assert.equal(firstSceneTab('doodle',true,true),'Animate')
  assert.equal(firstSceneTab('3d',true,true),'Stage')
})

test('studio starters are portable scenes with useful fallback titles',()=>{
  assert.deepEqual(Object.values(studioStarters).map(x=>stageLabel(x,false)),['Maya','Maya & Leo','Pip & Nori'])
  assert.equal(stageLabel({setting:'coast'},true),'Scène 3D')
  for(const sample of Object.values(studioStarters))assert.ok(validStage(JSON.parse(JSON.stringify(sample))))
})

test('each mode refers to its own plan catalogue entry',()=>{
  const entries=JSON.parse(readFileSync(new URL('../../../internal/domain/plans/catalogue.json',import.meta.url)))
  const rows=Array.isArray(entries)?entries:entries.features
  const registered=Object.values(modeAccess).map(key=>rows.find(item=>item.key===key)?.minimum)
  assert.deepEqual(registered,['Free','Ultimate','Free','Ultimate'])
})
