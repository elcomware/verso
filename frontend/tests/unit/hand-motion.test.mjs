import test from 'node:test'
import assert from 'node:assert/strict'
import { armAngle, handOffset } from '../../src/features/animation/handMotion.ts'

const degrees=(y,h)=>armAngle(y,h)*180/Math.PI

test('the wrist tilts continuously with screen height at every output size',()=>{
  for(const h of [304,608,1080,1920,3840]){
    assert.equal(Math.round(degrees(-1,h)),15)
    assert.equal(Math.round(degrees(.4*h,h)),30)
    assert.equal(Math.round(degrees(h/2,h)),39)
    assert.equal(Math.round(degrees(h+1,h)),63)
    for(let y=1;y<=h;y++){
      const turn=degrees(y,h)-degrees(y-1,h)
      assert.ok(turn>=0&&turn<.32)
    }
  }
})

test('automatic transit uses the nearest upper side and mirrors centred strokes',()=>{
  for(const side of ['left','right']){
    for(const [x,dx] of [[50,-50],[950,50],[500,side==='left'?-500:500]]){
      const delta=handOffset({x,y:30},1000,600,side)
      assert.equal(delta.x,dx)
      assert.ok(delta.y>=0&&delta.y<Math.abs(dx)*.01)
    }
    const lower=handOffset({x:500,y:550},1000,600,side)
    assert.deepEqual(lower,{x:side==='left'?-26:26,y:50})
  }
})

test('enter and leave overrides reach the selected edges from the actual contact point',()=>{
  const tip={x:150,y:100}
  const end=direction=>handOffset(tip,600,800,'left',direction)
  assert.deepEqual(end('left'),{x:-150,y:0})
  assert.deepEqual(end('right'),{x:450,y:0})
  assert.deepEqual(end('top'),{x:0,y:-100})
  assert.deepEqual(end('bottom'),{x:0,y:700})
  assert.deepEqual(end('bottom_left'),{x:-150,y:700})
  assert.deepEqual(end('bottom_right'),{x:450,y:700})
})

test('carrying a layer clears its entire projected bounds without a full canvas detour',()=>{
  const half={x:60,y:42}
  const route=(x,y)=>handOffset({x,y},1080,1920,'right',undefined,half)
  assert.equal(route(90,200).x,-150)
  assert.equal(route(1000,150).x,140)
  assert.equal(route(400,1750).y,212)
  assert.equal(route(-80,150).x,0)
})
