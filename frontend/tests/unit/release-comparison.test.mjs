import test from 'node:test'
import assert from 'node:assert/strict'
import {compareStableRelease} from '../../src/features/workspace/releaseComparison.ts'

test('stable release comparison uses actual semantic version, including prereleases',()=>{
  assert.equal(compareStableRelease('1.0.0-alpha.12','1.0.0'),'available')
  assert.equal(compareStableRelease('1.0.0+test.sha','1.0.0'),'current')
  assert.equal(compareStableRelease('1.0.0','v1.0.1'),'available')
  assert.equal(compareStableRelease('2.0.0-beta.1','1.9.9'),'current')
  assert.equal(compareStableRelease('3.2.1','3.2.1'),'current')
  assert.equal(compareStableRelease('abcdef1','3.2.1'),'unknown')
})
test('noncanonical stable versions or invalid installed semver cannot imply a valid comparison',()=>{
  for(const value of ['1.0.0-alpha','01.0.0','1.0','1.0.0+unstable',' 1.0.0']){
    assert.throws(()=>compareStableRelease('1.0.0',value))
  }
  for(const value of ['01.0.0','1.0.0-001','1.0.0-','1.0.0-alpha..12','1.0.0+']){
    assert.equal(compareStableRelease(value,'1.1.0'),'unknown')
  }
})
