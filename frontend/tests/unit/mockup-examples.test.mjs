import test from 'node:test'
import assert from 'node:assert/strict'
import { createMockupExample, mockupExamples } from '../../src/features/mockup/examples.ts'
import { validPrototype, mockupPresets } from '../../src/features/mockup/model.ts'
import { importProject, formatInfo } from '../../src/features/projects/model.ts'
import { validLayers } from '../../src/features/layers/layers.ts'

for(const {kind,title,fr} of mockupExamples){
  test(kind+' example has two editable, internally linked pages in both languages and independent copies',()=>{
    const en=createMockupExample(kind,'en')
    const french=createMockupExample(kind,'fr')
    const repeated=createMockupExample(kind,'en')
    for(const doc of [en,french,repeated]){
      assert.equal(doc.contentType,'mockup')
      assert.equal(doc.mockup.preset,kind)
      assert.equal(doc.format,mockupPresets[kind][0])
      assert.equal(doc.pages.length,2)
      assert.equal(doc.mockup.start,doc.pages[0].id)
      assert.equal(doc.revision,0)
      assert.ok(validPrototype(doc))
      assert.deepEqual(importProject(JSON.stringify(doc)).pages,doc.pages)
      assert.ok(formatInfo(doc.format).slice(0,2).every(n=>n>0))
      for(const page of doc.pages){
        assert.ok(validLayers(page))
        assert.ok(page.layers.length>=6)
        const linked=page.layers.filter(l=>l.interaction?.target)
        assert.ok(linked.length>=1)
        assert.ok(linked.every(l=>l.kind==='text'&&l.en&&l.fr&&l.interaction.target===doc.pages.find(other=>other.id!==page.id).id))
        assert.ok(page.layers.every(l=>['text','box','ellipse'].includes(l.kind)&&!l.locked&&!l.libraryPack&&!l.photo))
        assert.ok(page.layers.every(l=>l.x+l.w<=1.00001&&l.y+l.h<=1.00001))
      }
    }
    assert.equal(en.name,title)
    assert.equal(french.name,fr)
    assert.notEqual(en.id,repeated.id)
    assert.ok(en.pages.every(p=>!repeated.pages.some(other=>other.id===p.id)))
    if(kind==='website')assert.equal(en.pages[1].frame.layout,'stack')
  })
}
