import test from 'node:test'
import assert from 'node:assert/strict'
import {angle, period, quantity, wedge} from '../../src/features/video/guide/diagrams/math.ts'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-11, a+' differs from '+b)

test('sharing a pizza preserves every equal sector and highlighted portion',()=>{
  for(let total=2;total<=10;total++){
    const first=wedge(0,total).start
    let edge=first
    for(let n=1;n<=total;n++){
      const {start,end}=wedge(n-1,total)
      near(start,edge)
      near(end-start,2*Math.PI/total)
      near((end-first)/(2*Math.PI),n/total)
      edge=end
    }
    near(edge-first,2*Math.PI)
  }
})

test('pendulum keeps the physical period and a ten-degree amplitude when scrubbing',()=>{
  near(period(100),2*Math.PI/Math.sqrt(9.81))
  near(period(120),2*period(30))
  for(let cm=20;cm<=180;cm++){
    const cycle=period(cm)
    near(angle(cm,cycle*.5),-Math.PI/18)
    near(angle(cm,cycle*.25),0)
    near(angle(cm,cycle),Math.PI/18)
    near(angle(cm,0),Math.PI/18)
    near(angle(cm,3.71),angle(cm,3.71+cycle))
  }
})

test('the example demand curve agrees with the number of oranges',()=>{
  assert.deepEqual(Array.from({length:9},(_,i)=>quantity(i+1,10)),[9,8,7,6,5,4,3,2,1])
})
