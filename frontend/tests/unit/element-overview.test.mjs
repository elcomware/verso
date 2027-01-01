import test from 'node:test'
import assert from 'node:assert/strict'
import {elementOverview,filterElements} from '../../src/features/layers/elements/elements.ts'
import {elements} from '../../src/features/layers/elements/catalog.ts'

test('poster overview uses actual unique categorized editable catalogue assets',()=>{
 const overview=elementOverview(elements)
 assert.equal(overview.shapes.length,8)
 assert.equal(overview.illustrations.length,4)
 assert.equal(new Set([...overview.shapes,...overview.illustrations].map(a=>a.id)).size,12)
 assert.ok(overview.shapes.every(a=>elements.includes(a)&&a.category==='Geometry'))
 assert.ok(overview.illustrations.every(a=>elements.includes(a)&&a.category==='Illustrations'))
 assert.ok(filterElements(elements,'','Brackets').some(a=>a.id===2))
 const reduced=elementOverview(elements.filter(a=>a.id!==59))
 assert.ok(!reduced.shapes.some(a=>a.id===59))
})
