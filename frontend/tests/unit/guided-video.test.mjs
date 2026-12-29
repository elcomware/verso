import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { validStage } from '../../src/features/video/stage3d/validateStage.ts'
import { initialMode,studioStarters } from '../../src/features/video/modePolicy.ts'
import { getSceneAccess } from '../../src/features/animation/motionAccess.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { lessonGroup, example, lessonPage, phases, words } from '../../src/features/video/guide/lessonPlan.ts'
import { allows } from '../../src/features/plans/catalogue.ts'

test('2D mode permits only a visible illustrated cast with supported cameras and its own access decision',()=>{
  const stage={...studioStarters.presenter,setting:'illustrated'}
  assert.ok(validStage(stage))
  for(const patch of [{camera:'aerial'},{camera:'gears'},{camera:'nori'},{pipModel:'hidden'},{pipModel:'robot'},{pip:'hide'}]){
    assert.equal(validStage({...stage,...patch}),false)
  }
  const timing={...defaults,stage}
  assert.equal(initialMode({timing}),'animate')
  assert.deepEqual(getSceneAccess(timing),['video.cast2d'])
  assert.ok(allows('Free','video.cast2d'))
  assert.equal(allows('Free','video.stage'),false)
  assert.equal(allows('Free','video.cast2d',{free:{'video.animation':0}}),false)
  assert.deepEqual(getSceneAccess({...timing,stage:studioStarters.presenter}),['video.stage'])
})

test('updating a lesson keeps edits in both languages and never overwrites a detached scene',()=>{
  const p=createProject()
  p.pages=phases.map(step=>{
    const lesson=example('fractions',step)
    return lessonPage(lesson,'en',words(lesson,'en'),p.pages[0].brand,6)
  })
  const restored=importProject(JSON.stringify(p))
  const pages=lessonGroup(restored,1)
  assert.equal(pages.length,3)
  assert.equal(initialMode(pages[0]),'animate')
  const g=pages[2]
  g.fr.body='Mon exemple'
  g.layers[0].ink='#eef088'
  const changed=lessonPage({...g.timing.lesson,value:4},'en',{title:'A question',body:'Why?'},g.brand,6,g)
  assert.equal(changed.id,g.id)
  assert.equal(changed.fr.body,'Mon exemple')
  assert.equal(changed.en.body,'Why?')
  assert.equal(changed.layers[0].ink,'#eef088')
  restored.pages[2]=changed
  assert.deepEqual(lessonGroup(restored,1),[pages[1]])
})
