import {cos,sin,tau,type Mesh,type V} from '../stage3d/geometry.ts'

// Parametric tailoring templates. Rows run from hem to neck (or shoulder
// to wrist). Reuse the index buffer so GPU resources survive costume swaps.
const faces=new Map<string,Uint16Array>()
const patterns=new Map<string,Mesh>()
type Sampler=(column:number,row:number)=>V

export function surface(nx:number,ny:number,closed:boolean,sample:Sampler):Mesh{
  const stride=nx+1,id=nx+'-'+ny
  let indices=faces.get(id)
  if(!indices){
    indices=new Uint16Array(nx*ny*6)
    let pos=0
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const a=j*stride+i,b=a+stride
      indices[pos++]=a;indices[pos++]=a+1;indices[pos++]=b
      indices[pos++]=a+1;indices[pos++]=b+1;indices[pos++]=b
    }
    faces.set(id,indices)
  }
  const vertices=new Float32Array(stride*(ny+1)*6)
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    vertices.set(sample(i/nx,j),6*(j*stride+i))
  }
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const k=6*(j*stride+i)
    const left=i?k-6:closed?k+6*(nx-1):k
    const right=i<nx?k+6:closed?k-6*(nx-1):k
    const down=j?k-6*stride:k,up=j<ny?k+6*stride:k
    const a=vertices[right]-vertices[left],b=vertices[right+1]-vertices[left+1],c=vertices[right+2]-vertices[left+2]
    const d=vertices[up]-vertices[down],e=vertices[up+1]-vertices[down+1],f=vertices[up+2]-vertices[down+2]
    const x=b*f-c*e,y=c*d-a*f,z=a*e-b*d
    const r=Math.hypot(x,y,z)
    vertices[k+3]=r?x/r:0
    vertices[k+4]=r?y/r:1
    vertices[k+5]=r?z/r:0
  }
  return {vertices,indices}
}
export function pattern(name:string,create:()=>Mesh){
  let value=patterns.get(name)
  if(!value){value={...create(),fixed:true};patterns.set(name,value)}
  return value
}
// y, half width, half depth, forward offset, lateral offset
export type Section=[number,number,number,number?,number?]
export function fitted(name:string,rings:Section[],steps=24){
  return pattern(name,()=>surface(steps,rings.length-1,true,(u,row)=>{
    const [y,w,d,z=0,x=0]=rings[row]
    return [x+w*sin(u*tau),y,z+d*cos(u*tau)]
  }))
}
export function shade(c:number,amount:number){
  const channel=(n:number)=>Math.min(255,Math.round((n&255)*amount))
  return channel(c>>16)<<16|channel(c>>8)<<8|channel(c)
}
