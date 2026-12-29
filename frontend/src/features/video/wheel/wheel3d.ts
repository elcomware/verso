// The rim is a surface of revolution. Reuse the stage's cameras, depth test,
// materials and software renderer, even if WebGL goes away during export.
import {at,camera,cos,O,origin,PI,sin,smooth,tau,World,type Mesh,type V} from '../stage3d/geometry.ts'
import {renderMeshes} from '../stage3d/renderer.ts'

function torus(radius:number,tube:number,steps=14):Mesh{
  const verts:number[]=[],idx:number[]=[],n=144
  for(let i=0;i<n;i++){
    const x=cos(tau*i/n),y=sin(tau*i/n)
    for(let j=0;j<steps;j++){
      const a=cos(tau*j/steps),b=sin(tau*j/steps),r=radius+tube*a
      verts.push(r*x,r*y,tube*b,a*x,a*y,b)
      const p=i*steps,q=((i+1)%n)*steps,k=(j+1)%steps
      idx.push(p+j,q+j,p+k, p+k,q+j,q+k)
    }
  }
  return {vertices:new Float32Array(verts),indices:new Uint16Array(idx),fixed:true}
}
const tyre=torus(.933,.067,22),rim=torus(.858,.031),inlay=torus(.927,.006,6)
const inner=torus(.827,.008,8),tread=torus(.992,.006,6)
const steel=0x92b3c7,graphite=0x172f43,copper=0xac572d,white=0xffe7ac

export function wheelSculpture(ctx:CanvasRenderingContext2D,u:number,turns:number,accent:string){
  const yaw=-.83+1.82*smooth(u),pitch=.22-.29*smooth(u*.93)
  const eye:V=[5*cos(pitch)*sin(yaw),5*sin(pitch),5*cos(pitch)*cos(yaw)]
  const cam=camera(eye,O,1.77+.26*smooth(u)),world=new World(cam,1,800)
  const brass=parseInt(accent.slice(1),16)
  const frame=at(origin,O,0,0,-tau*turns*(.65*u+.35*smooth(u)))
  world.skin(tyre,frame,0x283d54)
  world.skin(rim,frame,brass)
  world.skin(inner,frame,white)
  for(const s of [-1,1]){
    world.skin(inlay,at(frame,[0,0,s*.066]),0xf0b669)
    world.skin(tread,at(frame,[0,0,s*.025]),graphite)
    world.disc(frame,[0,0,s*.105],.135,.04,copper)
    world.disc(frame,[0,0,s*.132],.126,.021,brass,.1)
    world.disc(frame,[0,0,s*.149],.089,.016,graphite)
    world.disc(frame,[0,0,s*.18],.053,.06,steel)
    world.disc(frame,[0,0,s*.217],.035,.015,brass)
    world.disc(frame,[0,0,s*.23],.016,.012,graphite)
    for(let i=0;i<8;i++){
      const f=at(frame,O,0,0,i*PI/4)
      world.rod(f,[s*.018,.072,s*.085],[0,.81,s*.006],.010,steel,.12)
      world.rod(f,[0,.76,s*.01],[0,.836,s*.006],.015,white,.23)
      world.disc(f,[0,.107,s*.144],.007,.01,white)
    }
  }
  for(let i=0;i<72;i++){
    const f=at(frame,O,0,0,i*tau/72)
    world.box(f,[0,.997,0],[.016,.009,.043],0x23364c)
  }
  world.disc(frame,O,.096,.23,graphite)
  for(const s of [-1,1])world.disc(frame,[0,-.933,s*.068],.058,.011,0x48f9c2,.98)
  // Rendering in a local square keeps the projected wheel circular, even on
  // portrait canvases, and bounds the depth-buffer cost on slower devices.
  const detail=Math.min(1.38,Math.max(.24,ctx.getTransform().a))
  ctx.save()
  ctx.translate(905,90)
  renderMeshes(ctx,800,800,cam,world,{
    sun:[1.15,1.04,.94],sky:[.67,.92,1.22],mist:[.1,.18,.3],
    lamp:[1,-.8,.8],power:.61,
  },detail)
  ctx.restore()
}
