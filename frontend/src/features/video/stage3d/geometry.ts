// Right-handed scene. The lighthouse floor is at y=0 and actors face +Z.
export type V=[number,number,number]
export type Frame={x:V;y:V;z:V;p:V}
export const X:V=[1,0,0],Y:V=[0,1,0],Z:V=[0,0,1],O:V=[0,0,0]
export const origin:Frame={x:X,y:Y,z:Z,p:O}
export const {sin,cos,PI,abs}=Math
export const tau=PI*2
export const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul=(a:V,n:number):V=>[a[0]*n,a[1]*n,a[2]*n]
export const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const len=(a:V)=>Math.sqrt(dot(a,a))
export const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const norm=(a:V)=>mul(a,1/(len(a)||1))
export const mix=(a:V,b:V,t:number)=>add(mul(a,1-t),mul(b,t))
export const bound=(n:number)=>Math.min(1,Math.max(0,n))
export const smooth=(v:number)=>{const x=bound(v);return x*x*(3-2*x)}
export const rand=(n:number)=>{const x=sin(n*234.452+124)*9387.883;return x-Math.floor(x)}
export const rgb=(c:number):V=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255]
const linear=(x:V,a:number,y:V,b:number):V=>[x[0]*a+y[0]*b,x[1]*a+y[1]*b,x[2]*a+y[2]*b]
export function point(f:Frame,[a,b,c]:V):V{
  const {p,x,y,z}=f
  return [p[0]+a*x[0]+b*y[0]+c*z[0],p[1]+a*x[1]+b*y[1]+c*z[1],p[2]+a*x[2]+b*y[2]+c*z[2]]
}
export function at(f:Frame,p:V,yaw=0,pitch=0,roll=0):Frame{
  let {x,y,z}=f
  if(yaw){const a=cos(yaw),b=sin(yaw);[x,z]=[linear(x,a,z,-b),linear(z,a,x,b)]}
  if(pitch){const a=cos(pitch),b=sin(pitch);[y,z]=[linear(y,a,z,b),linear(z,a,y,-b)]}
  if(roll){const a=cos(roll),b=sin(roll);[x,y]=[linear(x,a,y,b),linear(y,a,x,-b)]}
  return {x,y,z,p:point(f,p)}
}
export type Camera={eye:V;right:V;up:V;front:V;zoom:number}
export function camera(eye:V,target:V,zoom:number):Camera{
  const front=norm(sub(target,eye)),right=norm(cross(front,Y)),up=cross(right,front)
  return {eye,front,right,up,zoom}
}
export function project(c:Camera,w:number,h:number,p:V){
  const d=sub(p,c.eye),z=dot(d,c.front),f=h*c.zoom/z
  return {x:w/2+f*dot(d,c.right),y:h/2-f*dot(d,c.up),z,f}
}

// Set fixed only for rest-space data that never changes after creation.
// Some dynamic skins refill the same typed array on successive frames.
export type Mesh={vertices:Float32Array;indices:Uint16Array;fixed?:true}
export const materials = ['plain','face','beard','skin','iris','hair','wool','knit','trousers','leather','sleeve','framedFace','framedBeard'] as const
export type Material = typeof materials[number]
// Cross sections of original character meshes, from bottom to top.
// [height, lateral radius, depth radius, centre offset along +Z]. All
// instances use the same indexed profile in both rendering backends.
const profiles={
  face:[
    [-.5,.01,.012,.138],[-.48,.116,.137,.141],[-.43,.218,.242,.12],
    [-.35,.326,.333,.084],[-.235,.404,.403,.038],[-.131,.46,.449,.016],
    [-.045,.471,.465,.002],[.037,.467,.457,-.006],[.116,.474,.476,-.008],
    [.25,.451,.45,-.023],[.373,.364,.368,-.035],[.453,.241,.266,-.036],
    [.49,.123,.138,-.036],[.5,.01,.01,-.036],
  ],
  sole:[
    [-.5,.01,.01,0],[-.5,.454,.456,0],[-.408,.485,.49,0],
    [-.266,.5,.5,0],[.318,.492,.497,0],[.463,.467,.466,0],[.5,.01,.01,0],
  ],
  sweater:[
    [-.5,.371,.359,0],[-.474,.454,.434,0],[-.405,.48,.461,0],
    [-.16,.409,.404,.006],[.073,.45,.456,.009],[.217,.493,.48,.009],
    [.343,.5,.42,0],[.387,.471,.393,0],[.443,.383,.307,0],[.5,.12,.179,0],
  ],
  sleeve:[
    [-.545,.01,.01,0],[-.513,.216,.214,0],[-.447,.342,.339,0],
    [-.344,.367,.357,0],[-.04,.422,.416,0],[.249,.464,.458,0],
    [.368,.443,.439,0],[.462,.364,.36,0],[.541,.221,.22,0],[.59,.01,.01,0],
  ],
} satisfies Record<string,V4[]>
type V4=[number,number,number,number]
const kinds=['box','round','ball','rock','bolt','drum','cone','taper','face','sweater','sleeve','sole','shadow'] as const
type Shape=typeof kinds[number]
export function mesh(kind:Shape,low=false):Mesh{
  const vertices:number[]=[],indices:number[]=[]
  function vertex(p:V,n:V){vertices.push(...p,...n)}
  function grid(n:number,m:number,fn:(i:number,j:number)=>void){
    const start=vertices.length/6
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      fn(i,j)
      if(i&&j){
        const b=start+j*(n+1)+i
        indices.push(b-n-2,b-n-1,b,b-n-2,b,b-1)
      }
    }
  }
  if(kind==='face'||kind==='sweater'||kind==='sleeve'||kind==='sole'){
    const rings=profiles[kind]
    const front=kind==='face',steps=front?(low?18:32):(low?10:16)
    grid(steps,rings.length-1,(i,j)=>{
      const [y,w,d,z]=rings[j],a=tau*i/steps,u=sin(a),v=cos(a)
      const before=rings[Math.max(0,j-1)],after=rings[Math.min(rings.length-1,j+1)]
      const meridian:V=[u*(after[1]-before[1]),after[0]-before[0],v*(after[2]-before[2])+after[3]-before[3]]
      vertex([u*w,y,z+v*d],norm(cross([v*w,0,-u*d],meridian)))
    })
  } else if(kind==='box'||kind==='round'){
    const a=kind==='round'?(low?[-.5,-.38,.38,.5]:[-.5,-.46,-.38,.38,.46,.5]):[-.5,.5]
    for(let face=0;face<6;face++){
      const f=face<4?at(origin,O,face*PI/2):at(origin,O,0,face===4?PI/2:-PI/2)
      grid(a.length-1,a.length-1,(i,j)=>{
        const p=point(f,[a[i],a[j],.5])
        if(kind==='box')vertex(p,f.z)
        else {
          const q=p.map(x=>Math.min(.38,Math.max(-.38,x))) as V
          const normal=norm(sub(p,q))
          vertex(add(q,mul(normal,.12)),normal)
        }
      })
    }
  } else if(kind==='ball'||kind==='rock'){
    const m=low||kind==='rock'?5:10
    grid(m*2,m,(i,j)=>{
      const a=tau*i/(2*m),b=PI*(j/m-.5),n:V=[cos(b)*cos(a),sin(b),cos(b)*sin(a)]
      const jagged=kind==='rock'?(.096*rand((i%(2*m))*17+j)-.048)*cos(b):0
      vertex(mul(n,.5+jagged),n)
    })
  } else {
    const count=kind==='bolt'?8:low?12:24
    const top=kind==='cone'?.01:kind==='taper'?.76:1
    grid(count,1,(i,j)=>{
      const a=i*tau/count,r=(j?top:1)*.5
      vertex([r*cos(a),j-.5,r*sin(a)],norm([cos(a),.5*(1-top),sin(a)]))
    })
    for(const sign of [-1,1]){
      const first=vertices.length/6
      for(let i=0;i<count;i++){
        const a=i*tau/count,r=(sign===1?top:1)*.5
        vertex([r*cos(a),.5*sign,r*sin(a)],[0,sign,0])
        if(i>1)indices.push(first,first+i-1,first+i)
      }
    }
  }
  // Match winding to normals once for both renderers.
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*6,b=indices[i+1]*6,c=indices[i+2]*6
    const v=(j:number):V=>[vertices[j]-vertices[a],vertices[j+1]-vertices[a+1],vertices[j+2]-vertices[a+2]]
    if(dot(cross(v(b),v(c)),[vertices[a+3],vertices[a+4],vertices[a+5]])<0){
      const swap=indices[i+1];indices[i+1]=indices[i+2];indices[i+2]=swap
    }
  }
  return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)}
}

// One transform + colour per visible primitive. All instances of a shape share
// a single indexed draw. The same data feeds the software depth-buffer path.
export class World {
  private readonly view:Camera
  private readonly aspect:number
  readonly height:number
  constructor(view:Camera,aspect:number,height:number) {
    this.view=view
    this.aspect=aspect
    this.height=height
  }
  // Instance material flags share the existing fourth pigment field.
  // Negative values are shadow opacity, 0..4 are lit and emissive finishes.
  matte=false
  readonly batches=new Map(kinds.map(k=>[k,[] as number[]]))
  private readonly skins:[Mesh,number[]][]=[]
  // A bent sleeve has its own vertex positions but shares the rigid
  // primitives' transform, material and lighting. Draw before shadows.
  skin(surface:Mesh,f:Frame,color:number,material:Material='plain'){
    const {x,y,z,p}=f
    this.skins.push([surface,[x[0],y[0],z[0],p[0],x[1],y[1],z[1],p[1],
      x[2],y[2],z[2],p[2],...rgb(color),4.10+materials.indexOf(material)*2]])
  }
  *draws(){yield* this.skins;yield* this.batches}
  readonly flares:{p:V;r:number;color:string;alpha:number}[]=[]
  shape(kind:Shape,f:Frame,p:V,d:V,color:number,shine=0){
    const {x,y,z}=f,q=point(f,p)
    const delta=sub(q,this.view.eye),zEye=dot(delta,this.view.front)
    const radius=.5*len(d)
    if(zEye+radius<.05||radius*this.view.zoom*this.height<zEye*.51)return
    const halfSpan=(zEye+radius)*.5/this.view.zoom
    if(abs(dot(delta,this.view.right))>halfSpan*this.aspect+radius||
      abs(dot(delta,this.view.up))>halfSpan+radius)return
    const b=this.batches.get(kind)!
    for(let i=0;i<3;i++)b.push(x[i]*d[0],y[i]*d[1],z[i]*d[2],q[i])
    b.push((color>>16)/255,((color>>8)&255)/255,(color&255)/255,this.matte&&shine>=0?4+shine:shine)
  }
  box(f:Frame,p:V,d:V,c:number,round=false,s=0){this.shape(round?'round':'box',f,p,d,c,s)}
  ball(f:Frame,p:V,d:V,c:number,s=0){this.shape('ball',f,p,d,c,s)}
  joint(f:Frame,p:V,r:number,c:number,s=0){this.ball(f,p,[r*2,r*2,r*2],c,s)}
  cyl(f:Frame,p:V,r:number,h:number,c:number,s=0,kind:Shape='drum'){this.shape(kind,f,p,[r*2,h,r*2],c,s)}
  disc(f:Frame,p:V,r:number,h:number,c:number,s=0){this.cyl(at(f,p,0,PI/2),O,r,h,c,s)}
  rod(f:Frame,a:V,b:V,r:number,c:number,s=0){
    const p=point(f,a),q=point(f,b),d=sub(q,p),y=norm(d)
    const x=norm(cross(y,abs(y[2])>.9?Y:Z))
    this.cyl({p:mix(p,q,.5),x,y,z:cross(x,y)},O,r,len(d),c,s,r<.045?'bolt':'drum')
  }
  shadow(f:Frame,p:V,rx:number,rz:number,alpha=.3){
    this.shape('shadow',f,p,[rx*2,.001,rz*2],0x1a1423,-alpha)
  }
  glow(f:Frame,p:V,r:number,color:string,alpha:number){
    if(alpha>.002)this.flares.push({p:point(f,p),r,color,alpha})
  }
}
export type Lights={sun:V;sky:V;lamp:V;power:number;mist:V;finish?:'ink'|'portrait'}
