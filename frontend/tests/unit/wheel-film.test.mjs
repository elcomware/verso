import assert from 'node:assert/strict'
import test from 'node:test'
import { importProject } from '../../src/features/projects/model.ts'
import { validTrack } from '../../src/features/animation/captions.ts'
import { wheelFilm } from '../../src/features/video/wheel/film.ts'
import { wheelLabel } from '../../src/features/video/wheel/labels.ts'
import { wheelViews, withWheelRadius } from '../../src/features/video/wheel/model.ts'

test('both editions carry two editable timed cues per scene and all twelve diagrams',()=>{
  for(const locale of ['en','fr']){
    const film=wheelFilm(locale)
    const doc=importProject(JSON.stringify(film))
    assert.equal(doc.locale,locale)
    assert.equal(doc.pages.length,27)
    assert.equal(new Set(doc.pages.map(pg=>pg.id)).size,27)
    assert.equal(doc.pages.filter(pg=>pg.timing.stage).length,3)
    assert.deepEqual(new Set(doc.pages.flatMap(pg=>pg.timing.wheel?[pg.timing.wheel.view]:[])),new Set(Object.keys(wheelViews)))
    for(const track of [doc.captions,doc.captionsFr]){
      assert.ok(validTrack(track))
      assert.equal(track.cues.length,54)
      let start=0
      for(const [i,page] of doc.pages.entries()){
        assert.ok(page.layers.some(l=>l.kind==='text'&&l.en&&l.fr))
        assert.ok(track.cues[2*i].start>=start)
        start+=page.duration*1000
        assert.ok(track.cues[2*i+1].end<=start)
      }
      assert.equal(start,300000)
    }
  }
})

test('the two hallway solutions agree and a radius edit recalculates the measured text without changing its source',()=>{
  const {pages}=wheelFilm('en')
  const text=(pg,locale)=>wheelLabel(pg.layers.at(-1)[locale],pg.timing.wheel,locale)
  assert.equal(text(pages[24],'en'),'2.5 × π × 60 ≈ 471.2 cm')
  assert.equal(text(pages[25],'fr'),'5 × π × 30 ≈ 471,2 cm')
  const next=withWheelRadius(pages,20)
  assert.equal(text(next[24],'fr'),'2,5 × π × 40 ≈ 314,2 cm')
  assert.equal(next[24].layers.at(-1).en,'{{n}} × π × {{d}} ≈ {{s}} cm')
  assert.equal(wheelLabel('{{unknown}}',pages[24].timing.wheel,'en'),'{{unknown}}')
})
