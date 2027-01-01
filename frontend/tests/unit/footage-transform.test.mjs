import {test} from 'node:test'
import assert from 'node:assert/strict'
import {footageTransform} from '../../src/features/video/footageTransform.ts'
test('legacy cover crop returns exact historical fractional placement',()=>{
  for(const [w,h,sw,sh] of [[1080,1920,1920,1080],[1920,1080,1280,720],[960,540,1440,1080]]){
    const crop={x:.37,y:.82,zoom:1.61},k=Math.max(w/sw,h/sh)*crop.zoom
    const r=footageTransform(w,h,sw,sh,crop)
    assert.deepEqual([r.left,r.top,r.width,r.height],[(w-sw*k)*crop.x,(h-sh*k)*crop.y,sw*k,sh*k])
  }
})
test('rotated Fill covers every output corner at every allowed alignment',()=>{
  for(const [w,h,sw,sh] of [[1280,720,1920,1080],[1080,1920,1920,1080],[960,540,400,1000]])
  for(const rotation of [-180,-135,-90,-45,0,19,45,90,180])
  for(const x of [0,.5,1])for(const y of [0,.5,1])for(const zoom of [1,2]){
    const r=footageTransform(w,h,sw,sh,{x,y,zoom,rotation,fit:'fill'})
    const c=Math.cos(r.angle),s=Math.sin(r.angle)
    for(const px of [0,w])for(const py of [0,h]){
      const dx=px-r.cx,dy=py-r.cy
      assert.ok(Math.abs(dx*c+dy*s)<=r.width/2+1e-8)
      assert.ok(Math.abs(-dx*s+dy*c)<=r.height/2+1e-8)
    }
  }
})
test('Fit preserves the whole rotated source at 100% and real letterbox alignment',()=>{
  const w=960,h=540
  for(const rotation of [0,15,45,90,180,-30])for(const x of [0,.5,1])for(const y of [0,.5,1]){
    const r=footageTransform(w,h,1280,720,{x,y,zoom:1,rotation,fit:'contain'})
    const c=Math.cos(r.angle),s=Math.sin(r.angle)
    for(const dx of [-r.width/2,r.width/2])for(const dy of [-r.height/2,r.height/2]){
      const px=r.cx+c*dx-s*dy,py=r.cy+s*dx+c*dy
      assert.ok(px>=-1e-8&&px<=w+1e-8)
      assert.ok(py>=-1e-8&&py<=h+1e-8)
    }
  }
  const portrait=footageTransform(w,h,1280,720,{x:.5,y:.5,zoom:1,rotation:90,fit:'contain'})
  assert.equal(portrait.cx,480)
  assert.equal(portrait.cy,270)
  assert.ok(Math.abs(portrait.width-540)<1e-8&&Math.abs(portrait.height-303.75)<1e-8)
})
