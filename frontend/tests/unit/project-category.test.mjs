import test from 'node:test'
import assert from 'node:assert/strict'
import { blankContent } from '../../src/features/creation/blankContent.ts'
import { importProject } from '../../src/features/projects/model.ts'
import { projectCategory } from '../../src/features/projects/category.ts'

test('blank content and portable copies keep their selected type, including a one-slide carousel', () => {
  for (const [mode, type] of Object.entries({
    create: 'poster', posters: 'poster', quick: 'carousel', info: 'infographic', diagrams: 'diagram', videos: 'video',
  })) {
    const draft = blankContent(mode, 'fr', 1)
    const copy = importProject(JSON.stringify({ ...draft, name: 'Renamed' }))
    assert.equal(copy.contentType, type)
    assert.equal(projectCategory(copy), type)
    assert.equal(projectCategory({ ...copy, videoProject: true }), 'video')
  }
  for (const type of ['book', 42, null, '']) {
    const bad = { ...blankContent('diagrams', 'en', 1), contentType: type }
    assert.throws(() => importProject(JSON.stringify(bad)))
  }
})

test('legacy drafts derive categories from the actual composition', () => {
  const classify = (...pages) => projectCategory({ name: 'Sample', pages })
  assert.equal(classify({}), 'poster')
  assert.equal(classify({}, {}), 'carousel')
  assert.equal(classify({}, {timing:{source:{asset:'clip'}}}), 'video')
  assert.equal(classify({edition:'motion-interview'}), 'video')
  assert.equal(classify({layers:[{id:'Category'},{id:'Header-rule'}]}), 'diagram')
  assert.equal(classify({layers:[{id:'Type'},{id:'Footer-rule'}]}), 'infographic')
  assert.equal(classify({layers:[{id:'Map-1'},{id:'Map-9',name:'Number',en:'01'}]}), 'infographic')
  assert.equal(classify({layers:[{id:'Map-1'},{id:'Map-9',name:'Number',en:'1'}]}), 'diagram')
})

test('Master gain is optional, preserves explicit zero and rejects invalid or non-video values',()=>{
  const doc=blankContent('videos','en',1)
  assert.equal(importProject(JSON.stringify(doc)).masterGain,undefined)
  for(const gain of [0,.5,1])assert.equal(importProject(JSON.stringify({...doc,masterGain:gain})).masterGain,gain)
  for(const gain of [-.1,1.1,null,'0.5',Infinity,NaN])assert.throws(()=>importProject(JSON.stringify({...doc,masterGain:gain})))
  assert.throws(()=>importProject(JSON.stringify({...blankContent('create','en',1),masterGain:.5})))
})

test('Optional master limiter retains true and false in actual video imports only',()=>{
  const doc=blankContent('videos','en',1)
  assert.equal(importProject(JSON.stringify(doc)).masterLimiter,undefined)
  for(const value of [true,false])assert.equal(importProject(JSON.stringify({...doc,masterLimiter:value})).masterLimiter,value)
  for(const value of [0,null,'true'])assert.throws(()=>importProject(JSON.stringify({...doc,masterLimiter:value})))
  assert.throws(()=>importProject(JSON.stringify({...blankContent('create','en',1),masterLimiter:true})))
})

test('True peak guard is explicit, only on enabled video limiter, and legacy remains sample mode',()=>{
 const doc=blankContent('videos','en',1)
 const load=value=>importProject(JSON.stringify(value))
 assert.equal(load({...doc,masterLimiter:true}).masterLimiterMode,undefined)
 assert.equal(load({...doc,masterLimiter:true,masterLimiterMode:'true-peak'}).masterLimiterMode,'true-peak')
 for(const mode of [null,'sample','unknown',false,1])assert.throws(()=>load({...doc,masterLimiter:true,masterLimiterMode:mode}))
 for(const enabled of [undefined,false])assert.throws(()=>load({...doc,masterLimiter:enabled,masterLimiterMode:'true-peak'}))
 assert.throws(()=>load({...blankContent('create','en',1),masterLimiter:true,masterLimiterMode:'true-peak'}))
})
