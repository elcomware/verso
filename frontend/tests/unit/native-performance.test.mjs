import test from 'node:test'
import assert from 'node:assert/strict'
import {wear,presenters} from '../../src/features/video/characters/wardrobe.ts'
import {footwork,performanceAt} from '../../src/features/video/native/pose.ts'
import {cover} from '../../src/features/video/native/limbs.ts'
import {dot,len,sub,point,norm,World,camera} from '../../src/features/video/stage3d/geometry.ts'
import {bodyActions,validStage} from '../../src/features/video/stage3d/validateStage.ts'

const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,a+' should be near '+b)
const distance=(a,b)=>len(sub(a,b))
const scene=actor=>wear({setting:'studio',talkFrom:1,talkUntil:5,speechCurve:'0ff00',speechShape:'0f900'},'pip',actor)

test('changing clothing, camera or playback rate never retimes a presenter or changes body proportions',()=>{
  for(const actor of presenters){
    const shot=scene(actor)
    const variant=wear({...shot,move:'pull'},'pip',{...actor,outfit:'navy',
      look:{...actor.look,top:'hoodie',bottom:'jeans',shoes:'boots'}})
    assert.ok(validStage(variant))
    assert.equal(variant.pipOutfit,'navy')
    assert.equal(shot.pipOutfit,'teal')
    for(let i=270;i>=0;i-=3){
      assert.deepEqual(performanceAt(variant,2*i/60,9),performanceAt(shot,i/30,9))
    }
    assert.equal(performanceAt(shot,.5,9).expression.jaw,0)
    assert.ok(performanceAt(shot,2,9).expression.round>.9)
    assert.equal(performanceAt(shot,5,9).expression.jaw,0)
    assert.equal(performanceAt({...shot,speaker:'none'},2,9).expression.jaw,0)
  }
})

test('the walk and stationary turn cover all views and keep a planted foot throughout',()=>{
  for(const pip of ['walk','turn']){
    const stage={...scene(presenters[0]),pip}
    let previous,back=false
    for(let i=0;i<=540;i++){
      const {yaw,feet}=footwork(stage,i/60,9)
      if(i===0)near(yaw,0)
      if(i===540)near(yaw,Math.PI*2)
      if(Math.abs(yaw-Math.PI)<.02)back=true
      assert.ok(feet.some(f=>f.lift===0))
      feet.forEach(({shoe,lift},j)=>{
        if(lift===0){
          near(shoe.p[1],.083)
          if(previous?.[j].lift===0){
            near(distance(previous[j].shoe.p,shoe.p),0)
            near(dot(previous[j].shoe.z,shoe.z),1)
          }
        }
        // Use the same physical endpoints as the narrow and broad soles.
        const depth=stage.pipModel==='maya'?.92:1
        for(const z of [-.061,.185])assert.ok(point(shoe,[0,-.083,z*depth])[1]>=-1e-6)
      })
      previous=feet
    }
    assert.ok(back)
  }
})

test('limbs stay connected, palms stay oriented and joints do not jump between samples',()=>{
  for(const actor of presenters)for(const pip of bodyActions){
    const stage={...scene(actor),pip}
    let previous
    for(let i=0;i<=540;i++){
      const {pose}=performanceAt(stage,i/60,9)
      pose.legs.forEach(({hip,knee,shoe},j)=>{
        near(distance(hip,knee),.439)
        near(distance(knee,shoe.p),.425)
        if(previous)assert.ok(distance(knee,previous.legs[j].knee)<.065)
      })
      pose.arms.forEach(({shoulder,elbow,wrist,palm},j)=>{
        near(distance(shoulder,elbow),.31)
        near(distance(elbow,wrist),.268)
        near(len(palm.z),1)
        if(previous){
          assert.ok(distance(elbow,previous.arms[j].elbow)<.05)
          assert.ok(dot(palm.x,previous.arms[j].palm.x)>.98)
        }
      })
      previous=pose
    }
  }
})

test('a short scene takes fewer steps and never accelerates a turn past the cadence limit',()=>{
  for(const [pip,duration,steps] of [['walk',9,16],['walk',5,11],['walk',4.2,11],['turn',3.4,9],['walk',1,0]]){
    const shot={...scene(presenters[0]),pip}
    let last=0
    for(let i=0;i<=Math.round(duration*60);i++){
      const p=footwork(shot,i/60,duration)
      assert.ok(p.step>=last&&p.step-last<=1/(60*.36)+1e-8)
      last=p.step
    }
    if(steps){
      near(last,steps)
      near(footwork(shot,duration,duration).yaw,Math.PI*2)
    }else assert.ok(last>0&&last<3)
  }
})

test('boot cuffs cover the trouser hem at the ankle, including during knee bends',()=>{
  for(const actor of presenters)for(const t of [0,1.7,2.47,3.02,4.53,7.33]){
    const shot=scene(actor)
    const {pose}=performanceAt(shot,t,9)
    for(const {hip,knee,shoe} of pose.legs){
      const w=new World(camera([0,1,5],[0,1,0],1),1,940)
      cover(w,hip,knee,shoe.p,pose.torso,actor.look.edition==='ada',0x304961,true)
      const {vertices}=w.draws().next().value[0]
      const axis=norm(sub(knee,shoe.p))
      let lowest=Infinity
      for(let i=0;i<vertices.length;i+=6){
        const p=sub(vertices.subarray(i,i+3),shoe.p)
        lowest=Math.min(lowest,dot(p,axis))
      }
      assert.ok(lowest>.08&&lowest<.105)
    }
  }
})

test('Native body action speed changes the real gait while keeping speech and original take clock after cuts',()=>{
  const original={...scene(presenters[0]),pip:'walk',talkFrom:0,talkUntil:6,speechCurve:'fffff'}
  const fast={...original,pipActionSpeed:1.5}
  const one=footwork(original,1,6),two=footwork(fast,1,6)
  assert.notEqual(two.step,one.step)
  assert.deepEqual(two,footwork(original,1.5,6))
  const source=performanceAt(fast,1,6)
  assert.equal(source.expression.jaw,performanceAt(original,1,6).expression.jaw)
  assert.equal(source.expression.blink,performanceAt(original,1,6).expression.blink)
  const tail={...fast,takeStart:.7,takeDuration:6,voiceStart:.7}
  assert.deepEqual(footwork(tail,.3,5.3),two)
  assert.deepEqual(performanceAt(tail,.3,5.3),source)
})
