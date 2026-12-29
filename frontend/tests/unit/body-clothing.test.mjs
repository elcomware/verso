import test from 'node:test'
import assert from 'node:assert/strict'
import {cover} from '../../src/features/video/native/limbs.ts'
import {performanceAt} from '../../src/features/video/native/pose.ts'
import {add,camera,cross,dot,len,sub,World} from '../../src/features/video/stage3d/geometry.ts'

const lens=camera([0,1,5],[0,1,0],2)
function garment(pip,pipModel,t,height){
  const world=new World(lens,16/9,height)
  const {pose}=performanceAt({pip,pipModel,speaker:'pip'},t,9)
  const {shoulder,elbow,wrist}=pose.arms[0]
  const {hip,knee,shoe}=pose.legs[0]
  const narrow=pipModel==='maya'
  if(pip==='walk')cover(world,hip,knee,shoe.p,pose.torso,narrow,0x333333,false,-1)
  else cover(world,shoulder,elbow,wrist,undefined,narrow,0x333333,false,-1,pose.torso)
  return world.draws().next().value[0]
}

test('a tight wave, talking gesture and bent knee keep the fabric facing out at every detail level',()=>{
  for(const pipModel of ['maya','leo'])for(const height of [300,400,1080]){
    for(const [pip,t] of [['wave',1.2],['wave',3.08],['idle',2.94],['walk',3.67]]){
      const {vertices,indices}=garment(pip,pipModel,t,height)
      const xyz=(i,k=0)=>vertices.subarray(i*6+k,i*6+k+3)
      // Folded rows reverse individual triangles even when the averaged
      // normals on either side still look smooth under studio lighting.
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2]
        const face=cross(sub(xyz(b),xyz(a)),sub(xyz(c),xyz(a)))
        const normal=add(add(xyz(a,3),xyz(b,3)),xyz(c,3))
        assert.ok(dot(face,normal)>0,`${pipModel} ${pip} at ${t}s, triangle ${i/3}`)
      }
    }
  }
})

test('the sleeve stays attached through the near-straight recovery from a point and reverse seek',()=>{
  for(const model of ['maya','leo']){
    const sample=i=>garment('point',model,i/60,1080).vertices
    const start=sample(450)
    let previous=start
    for(let i=451;i<=462;i++){
      const current=sample(i)
      for(let j=0;j<current.length;j+=6){
        const distance=len(sub(current.subarray(j,j+3),previous.subarray(j,j+3)))
        assert.ok(distance<.018,`${model} sleeve moved ${distance} m at frame ${i}`)
      }
      previous=current
    }
    assert.deepEqual(sample(450),start)
  }
})
