import test from 'node:test'
import assert from 'node:assert/strict'
import {actorModel, humanPose, humanActor} from '../../src/features/video/stage3d/human.ts'
import {World, camera, len, sub, dot} from '../../src/features/video/stage3d/geometry.ts'
import {stageOptions} from '../../src/features/video/stage3d/validateStage.ts'

const pair={setting:'studio',pipModel:'maya',noriModel:'leo',pip:'walk',nori:'wave'}
const distance=(a,b)=>len(sub(a,b))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7, `${a} != ${b}`)

test('human rig keeps its bone lengths, shoes on or above the floor, and planted feet still',()=>{
  for(const [model,leg,arm,fore] of [['maya',.493,.36,.313],['leo',.526,.384,.333]]){
    for(const act of stageOptions.action.filter(a=>a!=='hide')){
      let previous
      const stage={...pair,pipModel:model,pip:act,speaker:'pip'}
      for(let i=0;i<=120;i++){
        const pose=humanPose(stage,'pip',i/30,4)
        for(const [k,{hip,knee,shoe,lift}] of pose.legs.entries()){
          near(distance(hip,knee),leg)
          near(distance(knee,shoe.p),leg)
          const sole=shoe.p[1]-.0945*shoe.y[1]+.057*shoe.z[1]-.175*Math.abs(shoe.z[1])
          assert.ok(sole>=0)
          if(previous && previous.legs[k].lift<1e-9 && lift<1e-9)
            near(distance(previous.legs[k].shoe.p,shoe.p),0)
        }
        for(const {shoulder,elbow,wrist} of pose.arms){
          near(distance(shoulder,elbow),arm)
          near(distance(elbow,wrist),fore)
        }
        previous=pose
      }
    }
  }
})

test('stride counter-swings, solo framing and original character defaults',()=>{
  const pose=humanPose(pair,'pip',2.85/5,4)
  const feet=dot(sub(pose.legs[1].shoe.p,pose.legs[0].shoe.p),pose.base.z)
  const hands=pose.arms[1].wrist[2]-pose.arms[0].wrist[2]
  assert.ok(feet*hands<0)
  near(humanPose({...pair,noriModel:'hidden'},'pip',3,4).base.p[0],0)
  assert.equal(actorModel({},'pip'),'robot')
  assert.equal(actorModel({...pair,pip:'hide'},'pip'),'hidden')
})

test('speech follows recorded levels, does not bleed past a cue and is deterministic after seeking',()=>{
  const stage={...pair,speaker:'pip',talkFrom:1,talkUntil:3,speechCurve:'0f0'}
  const sample=t=>humanPose(stage,'pip',t,4)
  const before=sample(2)
  near(sample(.8).jaw,0)
  near(sample(1.5).jaw,.5)
  near(sample(2).jaw,1)
  near(sample(3.1).jaw,0)
  near(humanPose(stage,'nori',2,4).jaw,0)
  assert.deepEqual(sample(2),before)
})

test('3D cast emits finite geometry without leaking skin materials to other actors',()=>{
  const world=new World(camera([0,1.2,5],[0,1.2,0],1.2),16/9,720)
  for(const id of ['pip','nori'])humanActor(world,pair,id,1.5,4)
  assert.equal(world.matte,false)
  assert.equal(world.batches.get('face').length,32)
  for(const batch of world.batches.values())assert.ok(batch.every(Number.isFinite))
})
