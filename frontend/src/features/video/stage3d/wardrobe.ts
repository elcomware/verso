import {add,at,cos,cross,dot,len,mix,mul,norm,O,origin,point,sin,sub,tau,type Frame,type V,type World} from './geometry.ts'
import type {Look} from '../characters/parts.ts'

type Leg={hip:V;knee:V;shoe:Frame}
const cream=0xfff2dd

// All clothing follows the same hip, knee and shoe anchors as the skin.
// In particular a boot shaft moves with the shin while the toe can flex.
export function shorts(w:World,pelvis:Frame,hip:V,knee:V,cloth:number,trim:number){
  const y=norm(sub(hip,knee)),x=norm(cross(y,pelvis.z))
  const thigh={p:hip,x,y,z:cross(x,y)}
  const length=len(sub(hip,knee))*.63
  w.shape('drum',thigh,[0,-length*.45,0],[.244,length*1.1,.247],cloth,.105)
  w.cyl(thigh,[0,-length+.015,0],.126,.042,trim,.102)
  const side=Math.sign(dot(sub(hip,pelvis.p),pelvis.x))
  w.rod(thigh,[side*.108,-.068,.059],[side*.108,-length+.033,.059],.004,trim,.155)
}

export function footwear(w:World,style:Look['shoes'],shoe:Frame,shin:Frame,length:number,colour:number){
  if(style==='boots'){
    const leather=0x593532,sole=0x34242b
    w.shape('sole',shoe,[0,-.064,.057],[.203,.061,.349],sole,.095)
    w.ball(shoe,[0,-.021,.057],[.198,.151,.344],leather,.074)
    w.ball(shoe,[0,.023,-.008],[.186,.183,.196],leather,.069)
    w.cyl(shin,[0,-length*.29,0],.098,length*.43,leather,.088)
    w.cyl(shin,[0,-length*.095,0],.106,.051,sole,.09)
    w.cyl(shin,[0,-length*.364,0],.1,.033,sole,.095)
    w.disc(shin,[0,-length*.364,.1],.016,.01,cream,.164)
  }else{
    w.shape('sole',shoe,[0,-.077,.057],[.191,.035,.339],0x432732,.134)
    w.ball(shoe,[0,-.04,.055],[.187,.103,.337],colour,.086)
    w.ball(shoe,[0,-.025,-.004],[.162,.121,.185],colour,.15)
    for(const side of [-1,1]){
      w.ball(at(shoe,[side*.026,.011,.129],0,.21,side*.19),O,[.067,.029,.043],cream,.19)
    }
    w.joint(shoe,[0,.015,.129],.018,colour,.12)
  }
}

// Keep indices stable so the GPU can reuse the same two buffers on every
// frame, even when the wearer steps forward, kneels or turns.
function panels(n:number,rows:number){
  const indices=new Uint16Array(n*(rows-1)*6)
  for(let j=0,k=0;j<rows-1;j++)for(let i=0;i<n;i++){
    const a=j*n+i,b=j*n+(i+1)%n
    indices[k++]=a;indices[k++]=b;indices[k++]=a+n
    indices[k++]=b;indices[k++]=b+n;indices[k++]=a+n
  }
  return indices
}
const skirtGrid=(n:number)=>({
  cloth:panels(n,7),hem:panels(n,2),
  circle:Array.from({length:n},(_,i)=>[cos(tau*i/n),sin(tau*i/n),cos(6*tau*i/n)] as const)
})
const full=skirtGrid(32),light=skirtGrid(16)

export function skirt(w:World,torso:Frame,pelvis:Frame,legs:Leg[],colour:number,trim:number){
  const {circle,cloth,hem}=w.height<=320?light:full
  const n=circle.length,rows:V[][]=[]
  for(const [y,x,z] of [[.095,.192,.152],[.046,.228,.195]]){
    rows.push(circle.map(([u,v])=>point(torso,[u*x,y,v*z])))
  }
  // Blend the two thigh paths around the skirt instead of moving it as
  // a rigid cone. Each side follows its own knee, the front bridges both.
  // The first hip ring sits below the lowest edge of the belt, even
  // when the torso leans over the legs while fixing or reaching.
  for(const t of [.12,.29,.56,.81,.90,.96]){
    const left=mix(legs[0].hip,legs[0].knee,t),right=mix(legs[1].hip,legs[1].knee,t)
    const span=sub(right,left),centre=mix(left,right,.5)
    rows.push(circle.map(([x,z,fold])=>{
      const radial=add(mul(pelvis.x,x),mul(pelvis.z,z))
      const side=Math.tanh(dot(radial,span)*9)
      const flare=t*(.074+.012*fold)
      const p=add(centre,mul(span,.5*side))
      return add(p,add(mul(pelvis.x,x*(.139+flare)),mul(pelvis.z,z*(.205+flare))))
    }))
  }
  const vertices=new Float32Array(n*rows.length*6)
  let k=0
  for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++){
    const around=sub(rows[j][(i+1)%n],rows[j][(i+n-1)%n])
    const down=sub(rows[Math.min(j+1,rows.length-1)][i],rows[Math.max(0,j-1)][i])
    const normal=norm(cross(around,down))
    vertices.set(rows[j][i],k);vertices.set(normal,k+3);k+=6
  }
  // Share the border ring, including its normals, with the contrast hem.
  w.skin({vertices:vertices.subarray(0,7*n*6),indices:cloth},origin,colour)
  w.skin({vertices:vertices.subarray(6*n*6),indices:hem},origin,trim)
}
