import test from 'node:test'
import assert from 'node:assert/strict'
import {footwork,performanceAt} from '../../src/features/video/native/pose.ts'
import {point,sub,len,dot} from '../../src/features/video/stage3d/geometry.ts'

test('shoes clear one another on the inside of a pivot and roll heel to toe on long strides',()=>{
  for(const [pip,duration] of [['walk',9],['walk',5],['walk',4.2],['turn',3.4],
    ['approach',3.5],['depart',3.5],['roundTrip',8.5],['roundTrip',11]]){
    let heelFirst=false,toeOff=false
    for(let i=0;i<=Math.round(duration*60);i++){
      const {feet}=footwork({pip},i/60,duration)
      const [left,right]=feet.map(({shoe})=>{
        heelFirst ||= shoe.z[1]>.073
        toeOff ||= shoe.z[1]<-.1
        assert.ok(shoe.p[1]-.083<(pip==='turn'?.043:.070))
        // Sample the centre lines of both shoes, including the forefoot.
        return Array.from({length:11},(_,j)=>point(shoe,[0,-.04,-.014+.015*j]))
      })
      for(const a of left)for(const b of right)assert.ok(len(sub(a,b))>.135)
    }
    if(pip!=='turn')assert.ok(heelFirst&&toeOff)
  }
})

test('the hips travel smoothly towards the supporting leg, including changes of direction',()=>{
  for(const [pip,duration] of [['walk',9],['turn',9],['approach',3.5],['depart',3.5],['roundTrip',8.5],['roundTrip',11]]){
    let previous,older
    for(let i=0;i<=60*duration;i++){
      const stage={pip},t=i/60
      const {pose:{pelvis,legs}}=performanceAt(stage,t,duration)
      const {x,z,feet,effort,step}=footwork(stage,t,duration)
      if(effort>.98&&Math.abs(step%1-.50)<.10){
        const support=feet.find(foot=>foot.lift===0)
        assert.ok(support.side*dot(sub(pelvis.p,[x,0,z]),pelvis.x)>.014)
      }
      const joints=[pelvis.p,...legs.map(leg=>leg.knee)]
      if(older)joints.forEach((now,j)=>{
        const acceleration=60**2*len(sub(sub(now,previous[j]),sub(previous[j],older[j])))
        assert.ok(acceleration<(j===0?12:56))
      })
      older=previous
      previous=joints
    }
  }
})

test('hand controls relax between gestures and body width follows the model without a preset',()=>{
  for(const [pipModel,width] of [['maya',.370],['leo',.426]]){
    const sample=(pip,t)=>performanceAt({pipModel,pip,speaker:'none'},t,9).pose.arms
    const [left,right]=sample('idle',0)
    assert.ok(Math.abs(len(sub(left.shoulder,right.shoulder))-width)<1e-6)
    for(const hand of [left,right])assert.ok(hand.fingerCurl>.19 && hand.fingerCurl<.27 && hand.spread<.15)
    const [wave]=sample('wave',4)
    assert.ok(wave.spread>.78&&wave.fingerCurl<.1)
    assert.ok(sample('point',4)[0].point>.98)
    assert.ok(sample('wave',9)[0].spread<.15)
  }
})
