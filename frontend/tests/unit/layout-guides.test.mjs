import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutGuides } from '../../src/features/canvas/layoutGuides.ts'
import { snapPosition } from '../../src/features/canvas/snapPosition.ts'

test('a hidden layout paints and attracts no margin or column lines', () => {
  const layout = layoutGuides({columns: 4},1080,1350)
  assert.deepEqual(layout.vertical, [])
  assert.deepEqual(layout.horizontal, [])
  const point = snapPosition({x:59,y:61,w:50,h:70},[],1080,1350,1,{layout,vertical:[],horizontal:[]})
  assert.deepEqual(point, {x:{position:59},y:{position:61}})
})

test('layout columns divide the space inside equal pixel margins at any zoom', () => {
  const layout = layoutGuides({layout:true,columns:4},1080,1350)
  assert.deepEqual(layout.vertical.map(x=>Math.round(x*1080)), [60,300,540,780,1020])
  assert.deepEqual(layout.horizontal.map(y=>Math.round(y*1350)), [60,1290])
  for (const scale of [.25,1,2]) {
    const next = snapPosition({x:301,y:59,w:50,h:70},[],1080,1350,scale,{layout,vertical:[],horizontal:[]})
    assert.equal(Math.round(next.x.position),300)
    assert.equal(Math.round(next.y.position),60)
  }
})

test('changing format constrains the overlay and corrupt preferences are bounded', () => {
  const prefs={layout:true,columns:99,margin:430}
  const compact=layoutGuides(prefs,128,220)
  assert.equal(compact.columns,12)
  assert.equal(compact.margin,58)
  assert.equal(layoutGuides(prefs,1080,1350).margin,430)
  const broken=layoutGuides({columns:NaN,margin:-10},1080,1350)
  assert.equal(broken.columns,1)
  assert.equal(broken.margin,0)
})
