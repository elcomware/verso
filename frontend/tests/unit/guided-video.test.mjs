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

test('preview draws are serial, skip missed display frames and stop cleanly',async t=>{
  const {livePreview}=await import('../../src/features/video/guide/livePreview.ts')
  const frames=new Map()
  let n=0,now=0,done
  const original={requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame}
  t.after(()=>{for(const [k,v] of Object.entries(original))if(v===undefined)delete globalThis[k];else globalThis[k]=v})
  t.mock.method(performance,'now',()=>now)
  globalThis.requestAnimationFrame=f=>{frames.set(++n,f);return n}
  globalThis.cancelAnimationFrame=k=>frames.delete(k)
  const calls=[]
  const stop=livePreview(true,1920,1080,async elapsed=>{
    calls.push(elapsed)
    if(elapsed===0)await new Promise(resolve=>{done=resolve})
  },()=>assert.fail('unexpected preview error'))
  assert.equal(frames.size,0)
  done()
  await new Promise(resolve=>setImmediate(resolve))
  async function tick(ms){
    now=ms
    const [key,f]=frames.entries().next().value
    frames.delete(key)
    await f()
  }
  await tick(8)
  await tick(17)
  await tick(40)
  await tick(300)
  assert.deepEqual(calls,[0,.04,.3])
  stop()
  assert.equal(frames.size,0)
})
