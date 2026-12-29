import assert from 'node:assert/strict'
import test from 'node:test'
import { validLesson } from '../../src/features/video/guide/lesson.ts'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { defaults, splitTiming, trim, validTiming } from '../../src/features/animation/timing.ts'
import { getSceneAccess } from '../../src/features/animation/motionAccess.ts'
import { allows } from '../../src/features/plans/catalogue.ts'

const topics = [
  ['fractions', 1, 10, 10],
  ['pendulum', 20, 180, 0],
  ['market', 1, 9, 10],
  ['tissue', 3, 8, 0],
]

test('all lesson steps and both limits round-trip through project import, split and trim', () => {
  const doc = createProject()
  doc.videoProject = true
  for (const [topic, min, max, total] of topics) {
    for (const step of ['ask', 'show', 'check']) {
      for (const value of [min, max]) {
        const lesson = {topic, step, value, total}
        const timing = {...defaults, lesson}
        doc.pages[0].timing = timing
        const imported = importProject(JSON.stringify(doc)).pages[0].timing
        assert.deepEqual(imported, timing)
        for (const part of [...splitTiming(imported, 2, 5), trim(imported, 5, {duration: 4})]) {
          assert.deepEqual(part.timing.lesson, lesson)
          assert.ok(validTiming(part.timing, part.duration))
        }
      }
    }
  }
})

test('a lesson has exactly four bounded properties and cannot hide a second source', () => {
  const doc = createProject()
  const example = {topic:'fractions', step:'show', value:2, total:2}
  const check = timing => {
    assert.equal(validTiming(timing, 5), false)
    doc.pages[0].timing = timing
    assert.throws(() => importProject(JSON.stringify(doc)))
  }
  assert.ok(validLesson(example))
  for (const [topic, min, max, total] of topics) {
    for (const value of [min-1, max+1, min+.5, '5', null]) {
      check({...defaults, lesson:{topic, step:'ask', value, total}})
    }
  }
  for (const patch of [{topic:'other'}, {step:'other'}, {total:1}, {total:11}, {total:3.1}, {total:'2'},
    {topic:'tissue', value:4}, {topic:'market', value:5}, {topic:'pendulum', value:90},
    {topic:'tissue', value:4, total:undefined}, {topic:'tissue', value:4, total:null}, {extra:true}]) {
    check({...defaults, lesson:{...example,...patch}})
  }
  for (const lesson of [null, [], {}, 'fractions']) check({...defaults, lesson})
  check({...defaults, lesson:example, stage:{setting:'studio'}})
  check({...defaults, lesson:example, source:{asset:'video', seconds:5}})
})

test('each lesson topic obeys its own decision and the inherited lesson and animation decisions', () => {
  for (const [topic, value, , total] of topics) {
    const keys = getSceneAccess({...defaults, lesson:{topic, step:'show', value, total}})
    const key = 'video.lesson.'+topic
    assert.deepEqual(keys, [key])
    assert.ok(allows('Free', key))
    for (const gate of [key,'video.lesson','video.animation']) {
      assert.equal(allows('Ultimate',key,{ultimate:{[key]:1,[gate]:0}}),false)
    }
  }
})
