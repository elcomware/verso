import test from 'node:test'
import assert from 'node:assert/strict'
import {performanceAt} from '../../src/features/video/native/pose.ts'
import {bodyCamera} from '../../src/features/video/native/framing.ts'
import {dot,sub,len,point,project,norm} from '../../src/features/video/stage3d/geometry.ts'

test('the reading hand maintains wrist alignment and the presenter looks down at a legible page',()=>{
  for(const pipModel of ['maya','leo']){
    const stage={pip:'look',pipModel,speaker:'pip',camera:'pip',move:'still'}
    const at=t=>performanceAt(stage,t,6)
    for(const t of [0,.3,1.8,2.3,3.9,5,6]){
      const {pose}=at(t)
      const [free,arm]=pose.arms
      assert.equal(free.grip,undefined)
      assert.equal(arm.grip,'notebook')
      const {palm,elbow,wrist}=arm
      assert.ok(dot(norm(sub(wrist,elbow)),palm.y)>.70)
      const centre=point(palm,[.042,.155,.027])
      assert.ok(dot(norm(sub(pose.head.p,centre)),palm.z)>.8)
      for(const aspect of [16/9,1,9/16]){
        const {cam}=bodyCamera(stage,pose,t,6,aspect)
        for(const x of [-.041,.125])for(const y of [.046,.264]){
          const q=project(cam,aspect,1,point(palm,[x,y,.027]))
          assert.ok(q.x>0&&q.x<aspect&&q.y>0&&q.y<1,JSON.stringify({pipModel,t,aspect,q}))
        }
      }
    }
    assert.ok(at(1.8).pose.head.z[1]<-.23)
    assert.ok(at(1.8).expression.gazeY>2)
    assert.ok(at(3.9).pose.head.z[1]>-.16)
    assert.ok(len(sub(at(0).pose.arms[1].wrist,at(1.8).pose.arms[1].wrist))>.12)
    assert.deepEqual(at(3.5),performanceAt({...stage,takeDuration:6,takeStart:2,voiceStart:2},1.5,4))
  }
})

test('gaze leads the pointing hand and returns to the listener before the arm drops',()=>{
  const stage={pip:'point',camera:'pair'}
  const sample=t=>performanceAt(stage,t,6)
  assert.ok(sample(.4).expression.gazeX<-2)
  assert.ok(sample(.4).pose.arms[0].point<.05)
  assert.ok(sample(4).expression.gazeX>-1&&sample(4).pose.arms[0].point>.98)
})
