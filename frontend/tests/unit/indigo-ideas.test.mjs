import test from 'node:test'
import assert from 'node:assert/strict'
import { ideaPalette, interpret, topics, usesIndigoWave } from '../../src/features/creative/ideaTopics.ts'
import { neutral } from '../../src/features/brand/brand.ts'
import { catalogue } from '../../src/features/creative/catalogue.ts'

test('language prompts resolve a bilingual English lesson with three illustrated exercises',()=>{
  for (const prompt of ['How to learn English carousel','Carrousel pour apprendre l’anglais']) {
    assert.deepEqual(interpret(prompt),{topic:'english',kind:'carousel'})
  }
  assert.equal(topics.english.steps.length,3)
  for (const step of [...topics.english.steps,topics.english.closing]) {
    assert.ok(catalogue.some(entry=>entry.key==='vector/'+step.symbol))
    assert.notEqual(step.label[0],step.label[1])
    assert.notEqual(step.note[0],step.note[1])
  }
})

test('education ideas rotate one proposal with Indigo Wave and respect a selected palette',()=>{
  for (const topic of ['english','Learning together','Campus life']) {
    for (const kind of ['carousel','poster','video']) {
      const brief={topic,kind,style:'editorial'}
      assert.deepEqual([0,1,2,3].map(i=>usesIndigoWave(brief,i,0)),[false,true,false,false])
      assert.equal(usesIndigoWave(brief,1,1),false)
      assert.equal(usesIndigoWave(brief,1,2),true)
      assert.equal(ideaPalette(brief,1,0).ink,'#393984')
      assert.deepEqual(ideaPalette(brief,1,0,neutral),neutral)
    }
  }
  for (const kind of ['article','book','diagram','infographic'])
    assert.equal(usesIndigoWave({topic:'english',kind},1,0),false)
  assert.equal(usesIndigoWave({topic:'studio',kind:'carousel'},1,0),false)
})
