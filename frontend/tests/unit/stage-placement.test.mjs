import test from 'node:test'
import assert from 'node:assert/strict'
import { restorePlacement } from '../../src/features/editor/stagePlacement.ts'

test('Right-docked placement restores while old left/floating preferences remain valid',()=>{
  assert.equal(restorePlacement('"right"'),'right')
  assert.equal(restorePlacement('"top"'),'top')
  assert.equal(restorePlacement('"bottom"'),'bottom')
  for(const bad of ['','"free"','"left"','x'])assert.equal(restorePlacement(bad),'free')
})
