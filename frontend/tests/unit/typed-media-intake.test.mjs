import assert from 'node:assert/strict'
import test from 'node:test'
import { intakeDestinations } from '../../src/features/media/intakeDestinations.ts'

const policy = (overrides={})=>({
  fullWorkspace:true, canRead:true, canWriteAssets:true, canWriteProjects:true,
  videoScenes:20, enabled:()=>true, ...overrides,
})
test('Full workspace reveals only genuine native destinations; an image picker cannot start other projects',()=>{
  assert.deepEqual(intakeDestinations(policy()),[
    {kind:'images'}, {kind:'fonts'}, {kind:'models'}, {kind:'video',clips:true,audio:true},
  ])
  assert.deepEqual(intakeDestinations(policy({fullWorkspace:false})),[{kind:'images'}])
  assert.deepEqual(intakeDestinations(policy({canRead:false})),[])
})
test('Asset and project write roles stay independent and project-scoped intake never implies a library import',()=>{
  assert.deepEqual(intakeDestinations(policy({canWriteAssets:false})),[
    {kind:'models'},{kind:'video',clips:true,audio:true},
  ])
  assert.deepEqual(intakeDestinations(policy({canWriteProjects:false})),[{kind:'images'},{kind:'fonts'}])
  assert.deepEqual(intakeDestinations(policy({canWriteAssets:false,canWriteProjects:false})),[])
  assert.deepEqual(intakeDestinations(policy({videoScenes:0})),[{kind:'images'},{kind:'fonts'}])
})
test('Each typed destination uses actual source-specific editor gates, including audio add and font import',()=>{
  const denied=(...keys)=>policy({enabled:k=>!keys.includes(k)})
  assert.deepEqual(intakeDestinations(denied('tool.fontImport','video.stage','audio.import')),[
    {kind:'images'},{kind:'video',clips:true,audio:false},
  ])
  assert.deepEqual(intakeDestinations(denied('video.import','video.stage')),[
    {kind:'images'},{kind:'fonts'},{kind:'video',clips:false,audio:true},
  ])
  assert.deepEqual(intakeDestinations(denied('video.import','audio.add','video.stage')),[
    {kind:'images'},{kind:'fonts'},
  ])
  assert.deepEqual(intakeDestinations(denied('video')), [{kind:'images'},{kind:'fonts'}])
})
