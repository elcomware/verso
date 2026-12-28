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
