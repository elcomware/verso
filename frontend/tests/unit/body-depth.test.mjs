import test from 'node:test'
import assert from 'node:assert/strict'
import {performanceAt,footwork} from '../../src/features/video/native/pose.ts'
import {bodyCamera} from '../../src/features/video/native/framing.ts'
import {dot,len,point,project,sub} from '../../src/features/video/stage3d/geometry.ts'

test('depth walks cross two metres on the floor with no pan, zoom, skating or rescaling',()=>{
  for(const [pip,seconds] of [['approach',3.5],['depart',3.5],['roundTrip',8.5],['roundTrip',11]]){
    for(const pipModel of ['maya','leo']){
      const stage={pip,pipModel,camera:'wide',move:'still'}
      let first,last,min=Infinity,max=-Infinity,back=false,pixels=[],previous
      for(let i=0;i<=seconds*60;i++){
        const t=i/60
        const {pose}=performanceAt(stage,t,seconds)
        const {x,z,feet,yaw}=footwork(stage,t,seconds)
        const shot=bodyCamera(stage,pose,t,seconds,16/9)
        first??={shot,z}
        last=z
        min=Math.min(min,z)
        max=Math.max(max,z)
        assert.deepEqual(shot,first.shot)
        assert.equal(x,0)
        assert.ok(Math.abs(pose.pelvis.p[0])<.065)
        if(Math.cos(yaw)<-.98)back=true
        let pinned=false
        for(const [j,{hip,knee,shoe}] of pose.legs.entries()){
          assert.ok(Math.abs(len(sub(hip,knee))-.439)<1e-6)
          assert.ok(Math.abs(len(sub(knee,shoe.p))-.425)<1e-6)
          if(!feet[j].lift&&previous&&!previous[j].lift){
            assert.ok(len(sub(previous[j].shoe.p,shoe.p))<1e-9)
            assert.ok(dot(previous[j].shoe.z,shoe.z)>1-1e-8)
            pinned=true
          }
        }
        if(previous)assert.ok(pinned)
        previous=feet
        const ground=project(shot.cam,1920,1080,[x,0,z])
        const crown=project(shot.cam,1920,1080,[x,1.82,z])
        pixels.push(ground.y-crown.y)
        assert.ok(ground.y<1080&&crown.y>0)
        for(const {shoe} of pose.legs)for(const z of [-.061,.185])
          assert.ok(project(shot.cam,1920,1080,point(shoe,[0,-.083,z])).y<1080)
      }
      assert.ok(max-min>2.2)
      assert.ok(Math.max(...pixels)>Math.min(...pixels)*1.55)
      if(pip==='roundTrip')assert.ok(back&&Math.abs(first.z-last)<1e-7)
      else assert.ok(pip==='approach'?last>first.z:last<first.z)
    }
  }
})

test('a cut down the lane keeps the far shoes on the visible floor in tall and wide rooms',()=>{
  const stage={pip:'roundTrip',camera:'wide',move:'still'}
  for(const [w,h] of [[1080,1920],[1080,1080],[1920,1080],[2520,1080]]){
    for(const t of [0,3.3,5.4,8.2,10.8]){
      const full=performanceAt(stage,t,11).pose
      const take={...stage,takeStart:t,takeDuration:11}
      const cut=performanceAt(take,0,11-t).pose
      assert.deepEqual(cut,full)
      const shot=bodyCamera(take,cut,0,11-t,w/h)
      assert.deepEqual(shot,bodyCamera(stage,full,t,11,w/h))
      for(const {shoe} of cut.legs){
        for(const z of [-.061,.185]){
          const [x,,depth]=point(shoe,[0,-.083,z])
          const ground=project(shot.cam,w,h,[x,0,depth])
          // The office skirting ends at 71.5% of the depth view.
          assert.ok(ground.y/h>.735&&ground.y/h<1)
        }
      }
    }
  }
})
