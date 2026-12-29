import test from 'node:test'
import assert from 'node:assert/strict'
import {camera,dot,len,norm,point,sub,World} from '../../src/features/video/stage3d/geometry.ts'
import {handScale,notebook,notebookCentre} from '../../src/features/video/native/grip.ts'
import {hand} from '../../src/features/video/native/limbs.ts'
import {performanceAt} from '../../src/features/video/native/pose.ts'

const lens=camera([0,1,5],[0,1,0],2)
function draw(arm,narrow,height){
  const w=new World(lens,16/9,height)
  hand(w,arm.palm,norm(sub(arm.wrist,arm.elbow)),arm.side,0x784433,narrow,
    arm.point,arm.fingerCurl,arm.spread,arm.grip)
  return [...w.draws()].filter(([mesh])=>typeof mesh!=='string')
}

test('four fingertips support the notebook and the thumb presses against its opposite face',()=>{
  const {left,right,bottom,top,page,back}=notebook
  for(const narrow of [false,true])for(const height of [320,1080]){
    const stage={pipModel:narrow?'maya':'leo',pip:'look',speaker:'pip'}
    for(const t of [0,1.45,3.15,7.9,9,.8]){
      const {pose}=performanceAt(stage,t,9)
      const [free,arm]=pose.arms
      assert.equal(free.grip,undefined)
      assert.equal(arm.grip,'notebook')
      const meshes=draw(arm,narrow,height)
      const handMeshes=meshes.filter(([mesh])=>!mesh.fixed)
      assert.equal(handMeshes.length,6)
      for(const [i,[mesh]] of handMeshes.entries()){
        const v=mesh.vertices
        assert.ok(v.every(Number.isFinite))
        let contact=false
        for(let k=0;k<v.length;k+=6){
          const [x,y,z]=v.subarray(k,k+3)
          if(x<left||x>right||y<bottom||y>top)continue
          assert.ok(z<=back+.00001||z>=page-.00001,'skin penetrated the page stack')
          if(Math.abs(z-(i===5?page:back))<.0001)contact=true
        }
        if(i>0)assert.ok(contact,`digit ${i} lost contact`)
      }
      // The world-space cover transform must match the gaze target even
      // after lowering the hand and seeking back through the same take.
      const [[cover,batch]]=meshes.filter(([mesh])=>mesh.fixed)
      const centre=point(arm.palm,notebookCentre(narrow))
      assert.ok(len(sub(centre,[batch[3],batch[7],batch[11]]))<1e-7)
      assert.ok(Math.abs(dot([batch[2],batch[6],batch[10]],arm.palm.z)-handScale(narrow))<1e-7)
      assert.ok(cover.vertices.every(Number.isFinite))
    }
  }
})

test('the notebook and paper surfaces close across the binding and the bottom edge',()=>{
  const {pose}=performanceAt({pip:'look',pipModel:'maya'},2,9)
  const sheets=draw(pose.arms[1],true,1080).filter(([mesh])=>mesh.fixed).slice(0,2)
  assert.equal(sheets.length,2)
  for(const [{vertices,indices}] of sheets){
    // Total area projected onto the paper plane, back and front combined.
    let area=0
    for(let i=0;i<indices.length;i+=3){
      const a=6*indices[i],b=6*indices[i+1],c=6*indices[i+2]
      area+=Math.abs((vertices[b]-vertices[a])*(vertices[c+1]-vertices[a+1])-
        (vertices[c]-vertices[a])*(vertices[b+1]-vertices[a+1]))/2
    }
    const full=2*(notebook.right-notebook.left)*(notebook.top-notebook.bottom)
    assert.ok(area>.95*full&&area<=full)
  }
})
