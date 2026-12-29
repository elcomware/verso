import test from 'node:test'
import assert from 'node:assert/strict'
import {footwork,performanceAt} from '../../src/features/video/native/pose.ts'
import {bodyCamera} from '../../src/features/video/native/framing.ts'
import {dot,len,point,project,sub} from '../../src/features/video/stage3d/geometry.ts'

test('toe-off and heel strike pivot around a stationary floor contact, including through turns',()=>{
  for(const pipModel of ['maya','leo'])for(const [pip,duration,count] of [['walk',9,16],['walk',5,11],['turn',5,9]]){
    const stage={pip,pipModel}
    const depth=pipModel==='maya'?.92:1
    const start=pip==='walk'&&duration===9?1.395:.2
    const seconds=(pip==='turn'?4.325:duration===9?6.608:4.325)/count
    for(let step=0;step<count;step++){
      const shoe=f=>footwork(stage,start+(step+f)*seconds,duration).feet[step%2?0:1].shoe
      for(const [z,f,sign] of [[.185,0,-1],[-.061,1,1]]){
        const anchor=s=>point(s,[0,-.083,z*depth])
        const p=anchor(shoe(f))
        for(const offset of [.03,.06,.09,.11]){
          const s=shoe(f-sign*offset)
          assert.ok(len(sub(p,anchor(s)))<1e-8,`${pip} ${step} contact moved at ${offset}`)
          assert.ok(dot(s.x,shoe(f).x)>1-1e-8)
        }
        assert.ok(sign*shoe(f-sign*.11).z[1]>.001,'foot must roll during contact')
      }
    }
  }
})

test('the first supporting hip accepts weight before the other foot leaves the floor',()=>{
  for(const [pip,span,onset] of [['walk',9,1.395],['walk',5,.2],['turn',5,.2]]){
    const stage={pip}
    const {x,z,feet}=footwork(stage,onset,span)
    assert.ok(feet.every(f=>!f.lift))
    const {pelvis}=performanceAt(stage,onset,span).pose
    assert.ok(dot(sub(pelvis.p,[x,0,z]),pelvis.x)<-.015)
  }
})

test('a wide still keeps the stage fixed and the entire route visible, even across a cut',()=>{
  for(const pip of ['walk','turn'])for(const span of [5,9])for(const aspect of [16/9,1,9/16]){
    const stage={pip,camera:'wide',move:'still'}
    const at=t=>performanceAt(stage,t,span).pose
    const start=bodyCamera(stage,at(0),0,span,aspect)
    for(let i=0;i<=span*30;i++){
      const t=i/30,pose=at(t)
      const shot=bodyCamera(stage,pose,t,span,aspect)
      assert.deepEqual(shot,start)
      const points=[point(pose.head,[0,.18,0]),...pose.arms.map(a=>point(a.palm,[0,.17,0]))]
      for(const {shoe} of pose.legs)for(const z of [-.061,.185])points.push(point(shoe,[0,-.083,z]))
      for(const p of points){
        const {x,y}=project(shot.cam,aspect,1,p)
        assert.ok(x>0&&x<aspect&&y>0&&y<1,`${pip} ${aspect} at ${t}: ${x},${y}`)
      }
    }
    assert.deepEqual(bodyCamera({...stage,takeStart:3,takeDuration:span},at(4),1,span-3,aspect),start)
  }
})
