import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {validObjectMotion} from '../../src/features/animation/objectMotion.ts'
import {validMotionPath} from '../../src/features/animation/motionPath.ts'
import {capabilities} from '../../src/features/layers/properties.ts'
import {validLayers} from '../../src/features/layers/layers.ts'
import {blankPage,createProject,importProject} from '../../src/features/projects/model.ts'

const samples=JSON.parse(readFileSync(new URL('../../../internal/domain/project/testdata/object-motion.json',import.meta.url)))
test('motion settings survive portable round trips for every layer kind',()=>{
  assert.deepEqual(new Set(samples.valid.map(l=>l.kind)),new Set(Object.keys(capabilities)))
  for(const sample of samples.valid){
    const page={...blankPage(),layers:[{id:'object',...sample}]}
    assert.ok(validLayers(page),JSON.stringify(sample))
    const saved=importProject(JSON.stringify({...createProject(),pages:[page]}))
    assert.deepEqual(saved.pages[0].layers[0].motion,sample.motion)
  }
})
test('reject unsupported motion values, invalid path grammar and bad indices on import',()=>{
  for(const motion of [...samples.invalid,[],null,{fillDelay:NaN},{strokeWidth:Infinity}]){
    assert.equal(validLayers({layers:[{id:'object',kind:'text',motion}]}),false,JSON.stringify(motion))
  }
  assert.ok(validObjectMotion({strokeOrder:undefined,reversePaths:[]},'line'))
})
test('path limits are cumulative and include custom reveal masks',()=>{
  assert.equal(validMotionPath('M0 0'+'L0 0'.repeat(512)),false)
  assert.equal(validMotionPath('M0 0'+' '.repeat(8192)),false)
  const paths=Array(256).fill('M10 20H0')
  assert.ok(validObjectMotion({paths},'brand'))
  assert.equal(validObjectMotion({paths,glyphPaths:['M10 10']},'text'),false)
  assert.equal(validObjectMotion({paths:paths.map(p=>p+' '.repeat(256))},'line'),false)
})
