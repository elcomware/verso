import test from 'node:test'
import assert from 'node:assert/strict'
import { compactPosterChrome, stageIcons } from '../../src/features/editor/posterChrome.ts'

test('Compact shortcut grouping is specific to the desktop Poster Maker',()=>{
  assert.equal(compactPosterChrome('poster',false,true),true)
  assert.equal(compactPosterChrome('poster',false,false),false)
  assert.equal(compactPosterChrome('poster',true,true),false)
  for(const kind of [undefined,'video','carousel','mockup','diagram','infographic'])
    assert.equal(compactPosterChrome(kind,false,true),false)
})
test('An explicit toolbar label preference overrides compact default without changing other workspaces',()=>{
  assert.equal(stageIcons(null,true),true)
  assert.equal(stageIcons(null,false),false)
  assert.equal(stageIcons('visible',true),false)
  assert.equal(stageIcons('hidden',false),true)
  assert.equal(stageIcons('bad-value',false),false)
})
