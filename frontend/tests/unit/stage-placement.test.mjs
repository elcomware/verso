import assert from 'node:assert/strict'
import test from 'node:test'
import {humanPose} from '../../src/features/video/stage3d/human.ts'
import {placedActorPosition} from '../../src/features/video/stage3d/rig.ts'
import {validStage,actorPlacement} from '../../src/features/video/stage3d/validateStage.ts'
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+' != '+expected)
const base={setting:'studio',pipModel:'maya',noriModel:'leo',pip:'walk',nori:'idle',camera:'wide'}
test('Grounded 3D placement shifts the whole rig and its walking feet, not another actor',()=>{
 const stage={...base,pipX:.6,pipZ:-.7,noriX:-.3,noriZ:.4}
 assert.ok(validStage(stage))
 for(const t of [0,.2,1.1,2.3,4]){
  for(const [id,x,z] of [['pip',.6,-.7],['nori',-.3,.4]]){
   const a=humanPose(base,id,t,4),b=humanPose(stage,id,t,4)
   for(const [p,q] of [[a.base.p,b.base.p],...a.legs.map((leg,i)=>[leg.shoe.p,b.legs[i].shoe.p])]){
    near(q[0]-p[0],x);near(q[1]-p[1],0);near(q[2]-p[2],z)
   }
  }
 }
 assert.deepEqual(humanPose({...base,pipX:1,pipZ:1},'nori',1,4),humanPose(base,'nori',1,4))
})
test('Robot positions and valid saved offsets share the real world dimensions',()=>{
 const robot={...base,pipModel:'robot',noriModel:'robot'}
 for(const t of [0,1,4]){
  const a=placedActorPosition(robot,'pip',t,4),b=placedActorPosition({...robot,pipX:1,pipZ:-.5},'pip',t,4)
  near(b.x-a.x,1);near(b.z-a.z,-.5);near(b.step,a.step);near(b.stride,a.stride)
 }
 for(const v of [null,NaN,Infinity,-1.26,1.26,'1'])assert.equal(validStage({...base,pipZ:v}),false)
 assert.deepEqual(actorPlacement({...base,setting:'illustrated',pipX:1,pipZ:1},'pip'),{x:0,z:0})
 assert.deepEqual(actorPlacement({...base,setting:'coast',pipX:1,pipZ:1},'pip'),{x:0,z:0})
})
