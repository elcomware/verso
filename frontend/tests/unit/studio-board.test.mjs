import {test} from 'node:test'
import assert from 'node:assert/strict'
import {boardGeometry,boardNext,boardZoom} from '../../src/features/canvas/studioBoard.ts'
test('fit layout is bounded and stable across zoom, with accurate aspect ratio',()=>{
 const small=boardGeometry(5,1080,1350,1200,780)
 assert.ok(small.columns>=2&&small.columns<=5)
 assert.ok(small.width>=116&&small.width<=360)
 assert.equal(small.height,small.width*1350/1080)
 const many=boardGeometry(20,1080,1350,1200,780)
 assert.ok(many.columns>small.columns)
 const phone=boardGeometry(5,1080,1350,320,500)
 assert.ok(phone.columns<=2)
 assert.ok(phone.width>=116)
 const wide=boardGeometry(5,1920,1080,1200,780)
 assert.equal(wide.height,wide.width*1080/1920)
})
test('keyboard and zoom respect bounds and canonical order',()=>{
 assert.equal(boardNext(3,5,3,'ArrowUp'),0)
 assert.equal(boardNext(0,5,3,'ArrowLeft'),0)
 assert.equal(boardNext(4,5,3,'ArrowDown'),4)
 assert.equal(boardNext(1,5,3,'End'),4)
 assert.equal(boardNext(1,5,3,'Space'),undefined)
 assert.equal(boardZoom(99),3)
 assert.equal(boardZoom(.1),.6)
 assert.equal(boardZoom(NaN),1)
})
