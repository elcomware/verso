import {add,cos,cross,dot,len,mix,mul,norm,point,sin,sub,tau,type Frame,type V,type World} from './geometry.ts'

// The same closed grid bends around each elbow and knee. Build its
// connectivity and radial samples once, including the two end caps.
function grid(sides:number,rings:number){
  const end=1+sides*rings
  const indices=new Uint16Array(sides*rings*6)
  const circle:{x:number;y:number}[]=[]
  let k=0
  for(let i=0;i<sides;i++){
    const a=1+i,b=1+(i+1)%sides
    circle.push({x:cos(tau*i/sides),y:sin(tau*i/sides)})
    indices[k++]=0;indices[k++]=b;indices[k++]=a
    for(let j=0;j<rings-1;j++){
      const p=a+j*sides,q=b+j*sides
      indices[k++]=p;indices[k++]=q;indices[k++]=p+sides
      indices[k++]=q;indices[k++]=q+sides;indices[k++]=p+sides
    }
    indices[k++]=end;indices[k++]=a+(rings-1)*sides;indices[k++]=b+(rings-1)*sides
  }
  return {circle,indices,size:6*(end+1)}
}
// A round cap and two upper rings, one at every bend sample, three at the cuff.
const sleeve=(sides:number,cap:number,steps:number)=>({...grid(sides,cap+2+steps+1+3),cap,steps})
const preview=sleeve(10,3,3),full=sleeve(16,5,6)

export function garment(w:World,f:Frame,root:V,joint:V,tip:V,style:'leg'|'rolled'|'long',colour:number):Frame{
  const leg=style==='leg',rolled=style==='rolled'
  const upper=sub(joint,root),lower=sub(tip,joint),a=norm(upper),b=norm(lower)
  // A fixed bend plane follows both bones without changing the reference
  // axis when an arm points at the camera. The IK preserves slight flexion.
  const axis=norm(cross(a,b)),inward=cross(axis,a),outward=cross(axis,b)
  const angle=Math.atan2(dot(inward,b),dot(a,b)),half=Math.tan(angle*.5)
  const {circle,indices,size,cap,steps}=w.height<=320?preview:full
  const vertices=new Float32Array(size)
  let k=0
  function vertex(p:V,n:V){
    for(let j=0;j<3;j++)vertices[k++]=p[j]
    for(let j=0;j<3;j++)vertices[k++]=n[j]
  }
  // At a bend, inner fibres need to start turning earlier than outer
  // fibres. Otherwise rings cross inside a folded elbow. The varying
  // setback also lets the outside hug the joint instead of cutting across it.
  function ring(p:V,radial:V,r:number,tilt:V,offset?:V){
    const stretch=offset?half*dot(offset,radial):0
    for(const {x,y} of circle){
      const inside=offset&&x>0
      const along=inside?r*x*half:0
      const ny=inside?y*(1+stretch):y
      for(let j=0;j<3;j++){
        vertices[k++]=p[j]+r*(radial[j]*x+axis[j]*y)+(inside?offset[j]*along:0)
      }
      // Both renderers normalize normals after the world transform.
      for(let j=0;j<3;j++)vertices[k++]=radial[j]*x+axis[j]*ny+tilt[j]
    }
  }

  const top=leg?.117:.098,r=leg?.09:.079
  vertex(add(root,mul(a,-top)),mul(a,-1))
  for(let i=1;i<=cap;i++){
    const t=i*tau/(4*cap)
    ring(add(root,mul(a,-top*cos(t))),inward,top*sin(t),mul(a,-cos(t)/sin(t)))
  }
  ring(mix(root,joint,.25),inward,top*.989,mul(a,.054))
  ring(mix(root,joint,.54),inward,(top+r)*.5,mul(a,.105))
  for(let i=0;i<=steps;i++){
    const t=i/steps,theta=t*angle
    const radial=sub(mul(inward,cos(theta)),mul(a,sin(theta)))
    // Circular fillet, with the straight-segment limit at small angles.
    const offset=half>.00001?sub(mul(sub(inward,radial),1/half),a):mul(a,2*t-1)
    ring(add(joint,mul(offset,.039)),radial,r,[0,0,0],offset)
  }
  const end=add(joint,mul(lower,rolled?.55:leg?1:.93))
  const cuff=leg?.07:rolled?.073:.059
  ring(mix(joint,end,rolled?.89:.52),outward,r*.975,mul(b,.066))
  ring(mix(joint,end,rolled?.96:.86),outward,cuff,mul(b,.083))
  ring(end,outward,cuff*.93,mul(b,.42))
  vertex(add(end,mul(b,.017)),b)
  w.skin({vertices,indices},f,colour)

  // The stitched cuffs follow the same bend plane as the garment.
  const y=norm(sub(point(f,joint),point(f,tip))),x=sub(point(f,axis),f.p)
  return {p:point(f,mix(joint,tip,.5)),x,y,z:cross(x,y)}
}

// The wrist flows into a flattened palm. Its centre follows a quadratic
// from just inside the cuff to the base of the thumb. Projecting the palm
// width onto each tangent keeps the thumb on the same side throughout.
const handPreview=grid(8,7),handFull=grid(12,7)
export function palmSkin(w:World,f:Frame,fore:V,colour:number){
  const {circle,indices,size}=w.height<=320?handPreview:handFull
  const vertices=new Float32Array(size)
  const a:V=[dot(fore,f.x),dot(fore,f.y),dot(fore,f.z)]
  const up:V=[0,1,0]
  let k=0
  function ring(p:V,tangent:V,width:number,depth:number,slope:number){
    const z=norm(cross(tangent,[1,0,0])),x=cross(z,tangent)
    for(const u of circle){
      for(let j=0;j<3;j++)vertices[k++]=p[j]+width*u.x*x[j]+depth*u.y*z[j]
      for(let j=0;j<3;j++)vertices[k++]=u.x*x[j]+u.y*z[j]*width/depth+tangent[j]*slope
    }
  }
  const start=mul(a,-.052),end=mul(up,.052)
  for(let j=0;j<3;j++)vertices[k++]=start[j]
  for(let j=0;j<3;j++)vertices[k++]=-a[j]
  for(let i=0;i<=4;i++){
    const t=i/4,p=add(mul(start,(1-t)**2),mul(end,t*t))
    const pinch=4*t*(1-t)
    ring(p,norm(mix(a,up,t)),.043+.005*t-.009*pinch,.039-.009*t-.005*pinch,.23-.5*t)
  }
  ring([0,.088,0],up,.05,.025,.08)
  ring([0,.109,0],up,.041,.016,.89)
  vertices.set([0,.116,0,0,1,0],k)
  w.skin({vertices,indices},f,colour)
}
