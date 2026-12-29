import {add,sub,mul,cross,norm,smooth,cos,sin,tau,type World,type V,type Frame,type Mesh} from '../stage3d/geometry.ts'
import {profileOf,type Character} from '../characters/parts.ts'
import {sheet,tone} from './expression.ts'

const colours={ink:0x201b1e,chestnut:0x351f19,silver:0x88858a,honey:0xb8753f}
type Piece=[Mesh,number]
const cache=new Map<string,Piece[]>()
export function hair(w:World,f:Frame,person:Character){
  const softFace=profileOf(person)==='soft'
  const curls=person.look.hair==='curls'
  const key=[profileOf(person),curls,w.height<450].join('/')
  let pieces=cache.get(key)
  if(!pieces){
    pieces=sculpt(softFace,curls,w.height<450)
    cache.set(key,pieces)
  }
  for(const [mesh,shade] of pieces)w.skin(mesh,f,tone(colours[person.look.hairColor],shade),'hair')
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
    result.push([{vertices,indices,fixed:true},key/7])
  }
  return result
}
function sculpt(softFace:boolean,curls:boolean,low:boolean){
  const out:Piece[]=[]
  // The lower edge tapers into the nape at the back and cuts back to
  // expose the ears. Use winding along longitude first, then altitude.
  out.push([sheet(68,24,(u,v)=>{
    const a=(u-.5)*tau,k=cos(a)
    const edge=1.64-.63*k+.22*Math.exp(-((k-.39)**2)*60)-.136*Math.exp(-((k+.04)**2)*37)-.21*Math.max(0,-k)
    const b=edge*(1-v)
    const ridge=sin(34*a+.9*b)+.72*sin(71*a+1.5*b)
    const r=sin(b)*(1+.009*ridge)*(.91+.09*smooth(v/.18))
    const height=141*cos(b)
    const swell=1+.041*Math.exp(-(((height-62)/39)**2))
    const tuck=1-.27*smooth(-height/87)
    return [(softFace?100:104)*sin(a)*r*swell,height,-8+118*k*r*swell*tuck]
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
      const ridge=1+.027*cos(a*6+i*.12)+.012*sin(a*11-i*.18)
      return add(p,add(mul(radial,(width*ridge+extra)*r*cos(a)),mul(z,(depth*ridge+extra)*r*sin(a))))
    }
    const col=shade
    out.push([sheet(low?10:18,count,(u,v)=>point(Math.round(v*count),u*tau),true),col])
    if(groove&&!low){
      for(const arc of [.42,.7,.86,1.03,1.16,1.29,1.4,1.66,1.97,2.35,2.59]){
        out.push([sheet(1,count,(u,v)=>{
          const width=(.009+.038*sin(v*Math.PI))*(softFace?1.35:1.02)
          return point(Math.round(v*count),arc-v*.59+width*u,.59)
        }),(arc===1.16?1.9:arc===.86||arc===1.4?1.59:arc<1.8?1.28:.67)])
      }
    }
  }

  // The forelock sweeps from an asymmetric part to the temple. A rippled
  // surface underneath the loose tips keeps the profile continuous.
  if(!curls){
    const sweep=(u:number,v:number,offset:number):V=>{
      const t=(1-u)*Math.PI*1.016-.025
      const k=(v-.401)*3.52
      const arch=Math.max(.0001,sin(t))
      const tuft=sin(v*16+.66*cos(t))+1.4*cos(v*10-2*t)
      const bend=softFace?9*sin(tau*u+.4):3*sin(tau*u)
      const h=1+(.017*tuft+.014*sin(v*55+2*t)+.019*sin(v*22-3*t))
      const height=(softFace?82:86)*h+offset
      const back=1-.3*smooth(v/.98)
      const length=arch**.57
      return [-24+(72+offset)*cos(t)*(.85+.15*cos(k)),
        67+height*length*cos(k)+bend*back-5*cos(t)-v*8,
        40+(softFace?14:17)*length-(65+offset)*sin(k)*length+13*cos(t)]
    }
    out.push([sheet(low?28:47,low?30:80,(u,v)=>sweep(u,v,0)),1.06])
    if(!low)for(let i=0;i<50;i++){
      const k=i*.018+.01
      const shade=i%7===0?1.45:i%3===0?1.16:.78
      out.push([sheet(40,1,(u,v)=>sweep(u,k+.009*sin(5*u+i*.43)+.004*v*sin(u*Math.PI),.79)),shade])
    }
  }
  for(let i=0;i<3;i++){
    const a=i*.42
    lock([38,84+24*a,73-68*a],[61,126+12*a,93-53*a],[104+3*a,88,62-79*a],[89,12,23-41*a],23,21,1.07-.11*i,true)
  }
  // Shorter temple hair lies against the skull and ends in a sideburn.
  for(const s of [-1,1]){
    lock([s*42,97,66],[s*86,117,85],[s*105,57,48],[s*84,-11,37],18,13,.81,true)
    lock([s*54,88,62],[s*75,85,78],[s*96,46,51],[s*82,-16,39],11,9,1.02,true)
    for(let i=0;i<3;i++){
      const z=i*17
      lock([s*46,112,43-z],[s*91,97,66-z],[s*96,39,16-z],[s*82,11,-6-z],23,13,.97-.09*i,i===0)
    }
  }
  for(let i=-4;i<=4;i++){
    const k=i/4,z=Math.sqrt(1-.8*k*k)
    lock([k*38+14,115,15],[k*109+12,139,-94*z],
      [k*102-19,60,-137*z],[k*52+7,-66,-75*z],28,20,.88+.1*cos(i))
  }
  if(curls){
    for(let i=0;i<29;i++){
      const a=i*2.4,k=(i+1)/30
      const x=85*cos(a)*Math.sqrt(k),y=115-16*k+13*sin(4*a),z=10+82*sin(a)*Math.sqrt(k)
      lock([x-21,y-14,z],[x-34,y+42,z+12],[x+31,y+48,z+33],[x+11,y-31,z+17],23,26,.95+.21*cos(a))
    }
  }else if(softFace){
    lock([35,76,77],[26,128,95],[-52,108,111],[-70,63,68],27,22,1,true)
    lock([43,75,80],[16,128,112],[-63,109,103],[-80,53,72],21,19,1.12,true)
    lock([-29,118,91],[-109,117,93],[-64,29,105],[-115,42,76],23,18,1.18,true)
    lock([31,80,87],[-3,119,125],[-56,85,115],[-75,34,90],12,11,1.22,true)
    lock([-29,95,101],[-60,88,114],[-35,30,118],[-87,29,83],8,10,1.19,true)
    lock([-17,91,112],[-54,87,122],[-28,36,129],[-62,29,111],4,5,1.04,true)
    lock([-11,127,81],[-65,151,105],[-86,78,78],[-117,111,51],14,12,1.04,true)
    lock([-49,114,89],[-126,111,96],[-104,38,80],[-125,49,49],6,8,1.01,true)
    lock([-34,112,112],[-52,77,124],[-82,42,120],[-111,53,85],10,8,1.26,true)
    lock([-102,73,65],[-123,49,44],[-78,2,61],[-96,-5,54],17,21,1.05,true)
    lock([-99,48,66],[-88,25,82],[-77,-3,63],[-103,-9,49],5,8,1.17,true)
    lock([48,109,72],[73,72,95],[119,54,62],[87,11,23],18,18,1.13,true)
    lock([59,113,50],[101,92,57],[124,78,21],[102,25,-7],14,16,1.05,true)
    lock([51,95,71],[68,119,95],[124,107,37],[121,46,6],6,7,1.18,true)
  }else{
    lock([39,80,77],[41,136,102],[-61,126,110],[-64,64,62],28,22,.97,true)
    lock([42,80,84],[47,145,119],[-42,125,125],[-76,72,69],21,23,1.09,true)
    lock([39,82,87],[8,126,114],[-60,102,91],[-87,58,47],13,14,1.08,true)
    lock([9,93,92],[-49,133,119],[-80,59,103],[-106,85,52],9,11,1.19,true)
    lock([25,92,88],[-25,123,115],[-72,105,103],[-98,58,57],11,12,1.06,true)
    lock([-14,112,96],[-56,135,104],[-81,53,75],[-99,80,48],6,7,1.17,true)
  }
  return combine(out)
}
