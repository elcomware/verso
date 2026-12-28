import test from 'node:test'
import assert from 'node:assert/strict'
import { validLayers } from '../../src/features/layers/layers.ts'
import { equalSides, radiusOf, shapePatch } from '../../src/features/layers/shape.ts'
import { drawShape } from '../../src/features/rendering/shape.ts'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { packNames, componentPacks } from '../../src/features/plans/buildAccess.ts'

const box = { kind: 'box', id: 'frame', ink: '#8833EE', angle: 17, opacity: .8 }
const valid = patch => validLayers({ layers: [{ ...box, ...patch }] })

test('reversible square and circle follow physical pixels and retain the centre on a portrait canvas', () => {
  const item = { x: 220, y: 330, w: 380, h: 180 }
  const round = equalSides(item, 1080, 1350, 50)
  assert.equal(round.w * 1080, round.h * 1350)
  assert.equal(round.x * 1080, 320)
  assert.equal(round.y * 1350, 330)
  const rect = equalSides(item, 1080, 1350, 0)
  assert.deepEqual(round, { ...rect, cornerRadius: 50 })
  assert.equal(radiusOf({kind: 'ellipse'}), 50)
  assert.equal(radiusOf({kind: 'ellipse', cornerRadius: 0}), 0)
  assert.equal(radiusOf(box), 0)
  assert.equal(valid(equalSides({...item, h: 1.35}, 1080, 1350, 50)), true)
})

test('hollow shape edits stay valid when border is removed, reset or restored', () => {
  const frame = { ...box, ...shapePatch(box, {outlineOnly:true}) }
  assert.equal(frame.strokeWidth, 2)
  for (const strokeWidth of [0, undefined]) {
    const fill = { ...frame, ...shapePatch(frame, {strokeWidth}) }
    assert.equal(valid(fill), true)
    assert.equal(fill.outlineOnly, undefined)
  }
  for (const malformed of [
    {kind:'text', strokeInk:'#000000'}, {kind:'line', strokeWidth:2},
    {kind:'brand',cornerRadius:0}, {cornerRadius:-1}, {cornerRadius:50.01}, {strokeInk:3},
    {strokeWidth:'1'}, {strokeWidth:Infinity}, {strokeWidth:-.1}, {strokeInk:'red'},
    {outlineOnly:true}, {outlineOnly:'true'}, {strokeWidth:0,outlineOnly:true},
    {libraryPack:'Unknown'}, {libraryPack:0}, {libraryPack:''},
  ]) assert.equal(valid(malformed), false, JSON.stringify(malformed))
})

test('portable projects preserve pack names, outline-only frames and independent layer properties', () => {
  const project = createProject()
  project.pages[0].layers = [...packNames, ...Object.keys(componentPacks)].map((libraryPack,i) => ({
    ...box, id: 'layer'+i, libraryPack, cornerRadius: 14, strokeWidth: 2.5, strokeInk: '#11aadd', outlineOnly: true,
  }))
  const copy = importProject(JSON.stringify(project))
  assert.deepEqual(copy.pages[0].layers, project.pages[0].layers)
})

test('unmodified corner defaults, proportional rounded corners and interior stroke at export scale', () => {
  const calls = []
  const c = { fillStyle: box.ink }
  for (const name of ['beginPath','fillRect','ellipse','moveTo','roundRect','rect','fill'])
    c[name] = (...args) => calls.push([name,...args])
  drawShape(c, box, 200, 100, box.ink)
  assert.deepEqual(calls, [['fillRect', 0, 0, 200, 100]])
  calls.length = 0
  drawShape(c, {...box, cornerRadius: 50}, 100, 100, box.ink)
  assert.deepEqual(calls.find(([name])=>name==='ellipse').slice(1,5), [50,50,50,50])
  calls.length = 0
  drawShape(c, {...box, cornerRadius:20, strokeWidth:5, strokeInk:'#FFFFFF', outlineOnly:true}, 400, 200, box.ink)
  assert.deepEqual(calls, [
    ['beginPath'], ['roundRect',10,10,380,180,{x:30,y:30}],
    ['roundRect',0,0,400,200,{x:40,y:40}], ['fill','evenodd'],
  ])
  assert.equal(c.fillStyle, '#FFFFFF')
})
