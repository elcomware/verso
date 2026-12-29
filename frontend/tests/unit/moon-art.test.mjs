import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogue, materialise } from '../../src/features/creative/catalogue.ts'
import { elements } from '../../src/features/layers/elements/catalog.ts'
import { filterElements } from '../../src/features/layers/elements/elements.ts'
import { moonArt, moonIds } from '../../src/features/layers/elements/moonArt.ts'
import { contour, pigment, pigments, recolour } from '../../src/features/layers/elements/elementPalette.ts'
import { countPaths } from '../../src/features/animation/strokeGeometry.ts'
import { validLayers } from '../../src/features/layers/layers.ts'
import { selectionPaints, replaceGroupPaint, samePaint } from '../../src/features/layers/selectionPaint.ts'
import { blankPage } from '../../src/features/projects/model.ts'

test('the same thirteen editable drawings serve both square posts and widescreen video',()=>{
  assert.equal(moonArt.length,13)
  assert.equal(new Set(Object.values(moonIds)).size,13)
  for(const asset of moonArt) {
    const entry=catalogue.find(e=>e.key==='vector/'+asset.id)
    assert.equal(entry.asset,asset)
    assert.ok(elements.includes(asset))
    const colours=new Set(asset.paths.flatMap(p=>[p.fillPaint,p.linePaint].filter(c=>c && c!==contour)))
    assert.deepEqual(colours,new Set(pigments[asset.id]),asset.en)
    for(const format of ['square','landscape']) {
      const layers=materialise(entry,format,blankPage(),false)
      assert.equal(layers.length,1)
      const [l]=layers
      assert.equal(l.ink,contour)
      assert.equal(l.elementId,asset.id)
      assert.equal(countPaths(l),asset.paths.length)
      assert.ok(asset.drawReady && countPaths(l)>1 && countPaths(l)<=256)
      assert.ok(validLayers({layers}))
      assert.equal(l.paths,undefined)
      assert.equal(l.elementPalette,undefined)
      assert.ok(JSON.stringify(l).length<512)
    }
  }
})

test('drawings are searchable by subject in both languages and inside People',()=>{
  const matches=(group,words)=>filterElements(elements,group,words).map(e=>e.id)
  assert.ok(matches('People','teacher').includes(moonIds.teacher))
  assert.ok(matches('People','eleve').includes(moonIds.girl))
  assert.deepEqual(matches('Drawable','crater moon'),[moonIds.moon])
  assert.ok(matches('','doodle school').includes(moonIds.school))
  assert.ok(matches('','dessin cable').includes(moonIds.cable))
  assert.ok(matches('Drawable','').every(id=>elements.find(e=>e.id===id).drawReady))
})

test('single and group selections preserve each source swatch and only persist changed colours',()=>{
  const a={id:'moon',kind:'element',elementId:moonIds.moon,ink:contour}
  const b={...a,id:'girl',elementId:moonIds.girl}
  const items=[a,b].map(l=>({l,ink:l.ink}))
  const source='#FFBE49'
  const entries=selectionPaints([items[0]],false)
  const target=entries.find(s=>s.hex===source)
  assert.ok(target)
  assert.equal(entries.filter(e=>samePaint(target,e)).length,1)
  const single=replaceGroupPaint([a,b],[items[0]],target,'#2244ee')
  assert.equal(single[1],b)
  assert.deepEqual(single[0].elementPalette,{[source]:'#2244ee'})
  assert.equal(pigment(source,contour,single[0].elementPalette),'#2244ee')
  assert.equal(recolour(single[0].elementPalette,source),undefined)
  const both=selectionPaints(items,true).find(s=>s.hex===source)
  assert.equal(both.targets.length,2)
  const changed=replaceGroupPaint([a,b],items,both,'#1122EE')
  assert.ok(validLayers({layers:JSON.parse(JSON.stringify(changed))}))
  assert.ok(changed.every(l=>l.elementPalette[source]==='#1122EE'))
  assert.equal(a.elementPalette,undefined)
  assert.equal(b.elementPalette,undefined)
  for(const invalid of [
    {elementPalette:{[source]:'red'}},{elementPalette:{[contour]:'#222222'}},
    {elementPalette:{'#ffbe49':'#223344'}},{elementPalette:[]},{elementId:231}
  ])assert.equal(validLayers({layers:[{...single[0],...invalid}]}),false)
})
