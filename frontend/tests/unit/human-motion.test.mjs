import test from 'node:test'
import assert from 'node:assert/strict'
import {actorModel, humanPose, humanActor} from '../../src/features/video/stage3d/human.ts'
import {World, camera, len, sub, dot, cross, norm} from '../../src/features/video/stage3d/geometry.ts'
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

test('hands turn continuously through raised gestures, pointing and speech at subframe times',()=>{
  for(const [id,model] of [['pip','maya'],['nori','leo'],['pip','leo'],['nori','maya']]){
    for(const act of ['cheer','wave','point','reach','worry','fix','walk']){
      const stage={...pair,[id+'Model']:model,[id]:act,speaker:id,talkFrom:.6,talkUntil:2.8}
      let previous
      for(let i=0;i<=4*240;i++){
        const {arms}=humanPose(stage,id,i/240,4)
        for(const [k,{shoulder,elbow,wrist,palm}] of arms.entries()){
          // A folded arm should never double back through the upper sleeve.
          assert.ok(dot(norm(sub(elbow,shoulder)),norm(sub(wrist,elbow)))>-.4)
          near(dot(cross(palm.x,palm.y),palm.z),1)
          if(!previous)continue
          assert.ok(distance(previous[k].elbow,elbow)<.012)
          for(const axis of ['x','y','z'])assert.ok(dot(previous[k].palm[axis],palm[axis])>.998)
        }
        previous=arms
      }
    }
  }
})

test('skin grids are closed, face outwards and reuse topology across both actors and render paths',()=>{
  const grids=new Set()
  for(const h of [216,720])for(const act of ['cheer','wave','point','walk','worry','fix']){
    for(const t of [.35,.82,1.37,3.69]){
      const world=new World(camera([0,1.2,5],[0,1.2,0],1.2),16/9,h)
      for(const id of ['pip','nori'])humanActor(world,{...pair,[id]:act},id,t,4)
      const surfaces=[...world.draws()].filter(([kind])=>typeof kind!=='string')
      assert.equal(surfaces.length,12) // two sleeves, trouser legs and palms per actor
      for(const [{vertices:v,indices},material] of surfaces){
        assert.ok(material.every(Number.isFinite))
        const edges=grids.has(indices)?null:new Map()
        for(let i=0;i<indices.length;i+=3){
          const a=indices[i]*6,b=indices[i+1]*6,c=indices[i+2]*6
          const edge=j=>[v[j]-v[a],v[j+1]-v[a+1],v[j+2]-v[a+2]]
          const n=j=>v[a+j]+v[b+j]+v[c+j]
          assert.ok(dot(cross(edge(b),edge(c)),[n(3),n(4),n(5)])>0)
          if(edges)for(const [u,w] of [[a,b],[b,c],[c,a]]){
            const key=Math.min(u,w)*v.length+Math.max(u,w)
            edges.set(key,(edges.get(key)??0)+1)
          }
        }
        if(edges)for(const count of edges.values())assert.equal(count,2)
        grids.add(indices)
      }
    }
  }
  assert.equal(grids.size,4) // one garment grid and one palm grid per resolution
})

test('Speech intensity is a validated visual-only amplitude on the same actor clock',()=>{
  const stage={...pair,speaker:'pip',talkFrom:1,talkUntil:3,speechCurve:'0f0'}
  const legacy=humanPose(stage,'pip',2,4)
  assert.ok(legacy.jaw>.99)
  const reduced=humanPose({...stage,speechIntensity:.7},'pip',2,4)
  near(reduced.jaw,legacy.jaw*.7)
  near(humanPose({...stage,speechIntensity:0},'pip',2,4).jaw,0)
  assert.deepEqual(reduced.legs,legacy.legs)
  assert.deepEqual(reduced.arms,legacy.arms)
  assert.deepEqual(humanPose(stage,'nori',2,4),humanPose({...stage,speechIntensity:0},'nori',2,4))
})

test('Actor action speed retimes one actual rig rather than the scene, matched speech or the other actor',async()=>{
  const {actorActionTime}=await import('../../src/features/video/stage3d/validateStage.ts')
  const stage={...pair,pip:'walk',nori:'wave',speaker:'pip',talkFrom:0,talkUntil:4,speechCurve:'ffff'}
  const initial=humanPose(stage,'pip',1,4),fast=humanPose({...stage,pipActionSpeed:1.5},'pip',1,4)
  assert.equal(actorActionTime({...stage,pipActionSpeed:1.5},'pip',1,4),1.5)
  assert.equal(actorActionTime({...stage,pipActionSpeed:1.5},'pip',3,4),4)
  assert.deepEqual(fast.base,humanPose(stage,'pip',1.5,4).base)
  assert.notDeepEqual(initial.base,fast.base)
  assert.equal(initial.jaw,fast.jaw);assert.equal(initial.blink,fast.blink)
  assert.deepEqual(humanPose(stage,'nori',1,4),humanPose({...stage,pipActionSpeed:1.5},'nori',1,4))
  const wave={...stage,pip:'wave'}
  const slower=humanPose({...wave,pipActionSpeed:.75},'pip',.5,4)
  assert.ok(slower.gesture<humanPose(wave,'pip',.5,4).gesture)
  assert.equal(slower.gesture,humanPose(wave,'pip',.375,4).gesture)
})

test('Classic robot uses a genuinely different rendered action while its partner is unchanged',async()=>{
  const {actor}=await import('../../src/features/video/stage3d/rig.ts')
  const base={setting:'workshop',pipModel:'robot',noriModel:'robot',pip:'walk',nori:'wave',speaker:'none'}
  const render=(stage,id)=>{
    const world=new World(camera([0,1.2,5],[0,1.2,0],1.2),16/9,720)
    actor(world,stage,id,1,4)
    const values=[...world.batches.values()].flat()
    assert.ok(values.length>0&&values.every(Number.isFinite))
    return values
  }
  assert.notDeepEqual(render(base,'pip'),render({...base,pipActionSpeed:1.5},'pip'))
  assert.deepEqual(render(base,'nori'),render({...base,pipActionSpeed:1.5},'nori'))
})

test('Recorded acoustic mouth contacts and vowel widths drive the actual 3D speaker, not their listening partner',()=>{
 const stage={...pair,pip:'idle',nori:'idle',speaker:'nori',talkFrom:0,talkUntil:2,speechCurve:'f'.repeat(61),speechShape:'7'.repeat(61)}
 const voice=code=>({...stage,speechArticulation:code.repeat(61)})
 const closed=humanPose(voice('1'),'nori',1,2),open=humanPose(voice('5'),'nori',1,2)
 assert.ok(closed.articulation?.seal>.95)
 assert.ok(open.jaw>closed.jaw)
 const round=humanPose(voice('3'),'nori',1,2),wide=humanPose(voice('4'),'nori',1,2)
 assert.ok(round.articulation.round>wide.articulation.round)
 assert.ok(wide.articulation.wide>round.articulation.wide)
 assert.deepEqual(humanPose(voice('1'),'pip',1,2),humanPose(voice('5'),'pip',1,2))
 const mesh=cue=>{const w=new World(camera([0,2,6],[0,1,0],1),1,512);humanActor(w,cue,'nori',1,2);return Array.from(w.batches.values())}
 assert.notDeepEqual(mesh(voice('1')),mesh(voice('5')))
})

test('Classic robotic speakers also use recorded closures and vowel geometry, independently of the listener',async()=>{
 const {actor}=await import('../../src/features/video/stage3d/rig.ts')
 const stage={setting:'studio',pip:'idle',nori:'idle',speaker:'pip',talkFrom:0,talkUntil:2,speechCurve:'f'.repeat(61),speechShape:'7'.repeat(61)}
 const mesh=(id,code)=>{const w=new World(camera([0,2,6],[0,1,0],1),1,512);actor(w,{...stage,speechArticulation:code.repeat(61)},id,1,2);return Array.from(w.batches.values())}
 assert.notDeepEqual(mesh('pip','1'),mesh('pip','5'))
 assert.notDeepEqual(mesh('pip','3'),mesh('pip','4'))
 assert.deepEqual(mesh('nori','1'),mesh('nori','5'))
})
