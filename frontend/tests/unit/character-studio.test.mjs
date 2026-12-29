import assert from 'node:assert/strict'
import { test } from 'node:test'
import { characterStudio } from '../../src/features/creative/characterStudio.ts'
import { fitPageTemplate, pageTemplateTiming } from '../../src/features/catalog/pageTemplate.ts'
import { getSceneAccess } from '../../src/features/animation/motionAccess.ts'
import { motionIssues } from '../../src/features/animation/fitMotion.ts'
import { importProject } from '../../src/features/projects/model.ts'
import { allows, catalogue } from '../../src/features/plans/catalogue.ts'

test('Character Studio preserves independent actors and nine editable shots without voice data',()=>{
  const seen=new Set()
  for(const locale of ['en','fr']){
    const doc=importProject(JSON.stringify(characterStudio(locale)))
    const {pages}=doc
    assert.equal(doc.locale,locale)
    assert.equal(doc.contentType,'video')
    assert.equal(doc.characters[0].look.name,'Tari')
    assert.deepEqual(pages.map(p=>p.duration),[9,9,3,6,3,6,4,4,11])
    const cast=pages.map(p=>p.timing.stage)
    assert.deepEqual(cast.map(s=>s.pip),['walk','walk','idle','point','idle','point','look','look','roundTrip'])
    assert.deepEqual(cast.map(s=>s.pipLook.name),['Ada','Eli','Tari','Tari','Tari','Tari','Eli','Tari','Eli'])
    assert.ok(cast.every(s=>s.speaker==='none'&&!Object.keys(s).some(key=>/^(talk|speech|voice)/.test(key))))
    assert.equal(cast[3].pipLook.finish,'ink')
    assert.equal(cast[5].pipLook.finish,'portrait')
    assert.equal(cast[8].camera,'wide')
    assert.equal(cast[8].move,'still')
    assert.deepEqual(motionIssues(doc),[])
    assert.ok(pages.every(p=>p[locale].alt&&!p.picture&&!p.timing.source))
    for(const pg of pages){
      const layers=pg.layers??[]
      if(pg.timing.stage.pip==='point'){
        assert.equal(layers.length,9)
        assert.equal(new Set(layers.map(l=>l.folderId)).size,1)
      }
      const ids=[pg.id,...layers.map(l=>l.id),...new Set(layers.map(l=>l.folderId))]
      for(const id of ids){assert.ok(id&&!seen.has(id));seen.add(id)}
    }
    const original=characterStudio(locale)
    original.pages[3].timing.stage.pipLook.name='Guest'
    assert.equal(original.characters[0].look.name,'Tari')
    assert.equal(original.pages[2].timing.stage.pipLook.name,'Tari')
  }
})

test('a timeline replacement keeps its slot, carries the new subject and protects recorded footage',()=>{
  const doc=characterStudio('en'),old=doc.pages[0]
  old.timing.fps=24
  old.timing.dissolve=.25
  const point=fitPageTemplate(doc.pages[5],'landscape','landscape',old.duration)
  const timing=pageTemplateTiming(old,point)
  assert.equal(timing.stage.pip,'point')
  assert.equal(timing.fps,24)
  assert.equal(timing.dissolve,.25)
  assert.deepEqual(getSceneAccess(timing),['video.stage','video.dissolve','video.fps.24'])
  assert.equal(point.layers[2].entranceDelay,Math.round(doc.pages[5].layers[2].entranceDelay*1.5))
  const wheel={...point,timing:{...point.timing,stage:undefined,wheel:{view:'orbit',radius:34,turns:1}}}
  const lesson=pageTemplateTiming(old,wheel)
  assert.equal(lesson.wheel.radius,34)
  assert.equal(lesson.stage,undefined)
  assert.ok(getSceneAccess(lesson).includes('video.lesson'))
  assert.equal(pageTemplateTiming(old,{}),old.timing)
  old.timing.source={asset:'film',seconds:25}
  assert.equal(pageTemplateTiming(old,point),null)
  assert.equal(pageTemplateTiming(old,wheel),null)
  for(const key of ['template.characters','template.wheel']){
    assert.ok(catalogue.has(key))
    assert.equal(allows('Ultimate',key),true)
    assert.equal(allows('Ultimate',key,{ultimate:{'tool.templates':0,[key]:1}}),false)
  }
})
