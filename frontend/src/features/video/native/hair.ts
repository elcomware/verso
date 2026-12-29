import {add,sub,mul,cross,norm,smooth,cos,sin,tau,type World,type V,type Frame,type Mesh} from '../stage3d/geometry.ts'
import type {Character} from '../characters/parts.ts'
import {sheet,tone} from './expression.ts'

const colours={ink:0x241c20,chestnut:0x49281d,silver:0x88858a,honey:0xb8753f}
type Piece=[Mesh,number]
const cache=new Map<string,Piece[]>()
export function hair(w:World,f:Frame,person:Character){
  const ada=person.look.edition==='ada'
  const curls=person.look.hair==='curls'
  const key=[ada,curls,w.height<450].join('/')
  let pieces=cache.get(key)
  if(!pieces){
    pieces=sculpt(ada,curls,w.height<450)
    cache.set(key,pieces)
  }
  for(const [mesh,shade] of pieces)w.skin(mesh,f,tone(colours[person.look.hairColor],shade))
}

// Group contiguous material shades. RGB changes reuse an entire coiffure,
// and a burst of curls or strand highlights stays below ten draw calls.
function combine(parts:Piece[]){
  const groups=new Map<number,Mesh[]>()
  for(const [mesh,shade] of parts){
    const key=Math.round(shade*7)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key)!.push(mesh)
  }
  const result:Piece[]=[]
  for(const [key,meshes] of groups){
    const vertices=new Float32Array(meshes.reduce((n,m)=>n+m.vertices.length,0))
    const indices=new Uint16Array(meshes.reduce((n,m)=>n+m.indices.length,0))
    let i=0,j=0
    for(const m of meshes){
      vertices.set(m.vertices,i)
      for(const k of m.indices)indices[j++]=k+i/6
      i+=m.vertices.length
    }
    result.push([{vertices,indices},key/7])
  }
  return result
}
function sculpt(ada:boolean,curls:boolean,low:boolean){
  const out:Piece[]=[]
  // The lower edge tapers into the nape at the back and cuts back to
  // expose the ears. Use winding along longitude first, then altitude.
  out.push([sheet(68,24,(u,v)=>{
    const a=(u-.5)*tau,k=cos(a)
    const edge=1.64-.63*k+.145*Math.exp(-((k-.42)**2)*50)-.13*Math.max(0,-k)
    const b=edge*(1-v)
    const ridge=sin(34*a+.9*b)+.72*sin(71*a+1.5*b)
    const r=sin(b)*(1+.009*ridge)*(.91+.09*smooth(v/.18))
    const height=143*cos(b)
    const swell=1+.092*Math.exp(-(((height-62)/39)**2))
    const tuck=1-.27*smooth(-height/87)
    return [(ada?100:104)*sin(a)*r*swell,height,-8+118*k*r*swell*tuck]
  },true),.87])
  // A bent lock uses a cubic along its axis and a tapered, fluted
  // cross-section. Each strand highlight follows its own underlying lock.
  function lock(a:V,b:V,c:V,d:V,width:number,depth:number,shade:number,groove=false){
    const at=(t:number)=>{
      const q=1-t
      const p=add(add(mul(a,q*q*q),mul(b,3*q*q*t)),add(mul(c,3*q*t*t),mul(d,t*t*t)))
      const direction=norm(add(add(mul(sub(b,a),q*q),mul(sub(c,b),2*t*q)),mul(sub(d,c),t*t)))
      const radial=norm(cross([0,0,1],direction)),z=cross(direction,radial)
      const r=Math.pow(Math.max(.001,sin(Math.PI*t)),.63)*(.74+.44*(1-t))
      return {p,radial,z,r}
    }
    const count=low?11:19
    const rows=Array.from({length:count+1},(_,j)=>at(j/count))
    function point(i:number,a:number,extra=0){
      const {p,radial,z,r}=rows[i]
      const ridge=1+.046*cos(a*6+i*.12)
      return add(p,add(mul(radial,(width*ridge+extra)*r*cos(a)),mul(z,(depth*ridge+extra)*r*sin(a))))
    }
    const col=shade
    out.push([sheet(low?10:18,count,(u,v)=>point(Math.round(v*count),u*tau),true),col])
    if(groove&&!low){
      for(const arc of [.67,.95,1.35,1.48,2.07]){
        out.push([sheet(1,count,(u,v)=>{
          const width=(.016+.065*sin(v*Math.PI))*(ada?1.55:1.13)
          return point(Math.round(v*count),arc-v*.4+width*u,.95)
        }),(arc===1.35?1.65:1.38)])
      }
    }
  }
  for(let i=0;i<5;i++){
    const a=i*.22
    lock([37,92+27*a,76-60*a],[64,125+15*a,94-39*a],[105+4*a,80,75-67*a],[91,14,38-30*a],18,21,1.08-.085*i,i<2)
  }
  // Temple waves hide the seam between the front sweep and nape.
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const h=i*6,z=i*24
      lock([s*36,98+h,63-z],[s*92,105+h,85-z],[s*104,53+h,55-z],[s*89,10+h,26-z],20,20,.91+.08*sin(i*4),i===0)
    }
  }
  // Tapered waves continue around the occiput. This contour remains
  // visible as the actor turns across the stage.
  for(let i=-4;i<=4;i++){
    const k=i/4
    const z=Math.sqrt(1-.8*k*k)
    lock([k*50,125,-9],[k*114+22,122,-114*z],
      [k*114-16,46,-148*z],[k*73,-43,-99*z],19,15,.85+.13*cos(i))
  }
  if(curls){
    for(let i=0;i<29;i++){
      const a=i*2.4,k=(i+1)/30
      const x=85*cos(a)*Math.sqrt(k),y=115-16*k+13*sin(4*a),z=10+82*sin(a)*Math.sqrt(k)
      lock([x-21,y-14,z],[x-34,y+42,z+12],[x+31,y+48,z+33],[x+11,y-31,z+17],23,26,.95+.21*cos(a))
    }
  }else if(ada){
    lock([51,76,70],[43,147,121],[-47,67,146],[-45,120,103],18,13,1,true)
    for(let i=5;i>=0;i--){
      const h=i*6,z=i*11
      lock([43,73+h,84-z],[8,128+h,117-z],[-67,106+h,96-z],[-80,49+h,61-z],23,27,.96+.06*(5-i),i<3)
    }
    lock([-42,110,91],[-108,86,94],[-67,31,93],[-117,46,66],20,21,1.25,true)
    lock([34,81,80],[-8,120,124],[-49,85,117],[-65,43,91],12,18,1.23,true)
    lock([-31,95,99],[-64,88,114],[-37,37,118],[-84,35,86],8,11,1.35,true)
    lock([-33,113,77],[-55,113,110],[-92,76,64],[-113,115,37],11,15,1.22,true)
    lock([-43,103,103],[-55,75,129],[-76,46,114],[-98,55,88],13,16,1.01,true)
    lock([-94,73,62],[-119,41,51],[-99,10,45],[-85,3,34],18,25,.96,true)
    lock([54,113,74],[78,72,92],[122,56,56],[91,11,16],20,20,1.16,true)
    lock([63,113,50],[105,74,56],[132,88,7],[107,31,-20],17,19,.95)
  }else{
    for(let i=6;i>=0;i--){
      const r=i/6
      lock([47,73+27*r,87-75*r],[23,138+18*r,114-80*r],[-57,110+37*r,103-79*r],[-83,60+18*r,48-78*r],23,26,.83+.047*(6-i),i<3)
    }
    lock([16,92,91],[-42,137,119],[-83,73,95],[-89,32,45],13,14,1.07,true)
  }
  return combine(out)
}
