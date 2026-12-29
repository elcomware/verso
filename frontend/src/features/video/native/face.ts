import {bound,cos,sin,smooth,tau,type Frame,type World} from '../stage3d/geometry.ts'
import type {Character} from '../characters/parts.ts'
import {sheet,art,tone,type Performance} from './expression.ts'
import {pattern} from './pattern.ts'
import {hair} from './hair.ts'

const {abs,exp,sqrt,max,min,PI,pow}=Math
const line=[-117,-114,-107,-99,-91,-84,-77,-70,-64,-58,-53,-48,-44,-41,-38,-35,-32,-29,-26,-22,-17,-12,-7,-2,4,10,16,22,28,35,43,51,61,71,81,91,101,110,118,124,128,130]
const width=soften([1,20,33,46,56,63,68,72,75,78,80,82,83,84,85,86,87,88,88,89,90,90,90,90,90,91,91,90,90,90,91,91,90,87,83,77,69,60,49,36,22,1])
const front=soften([63,76,84,87,88,89,90,91,92,92,92,91,90,90,89,89,89,89,89,88,87,86,85,85,86,88,91,93,94,94,93,92,89,85,79,72,63,53,40,26,13,-3])
const rear=soften([62,45,28,9,-12,-34,-51,-64,-73,-80,-85,-90,-94,-96,-98,-99,-101,-103,-105,-106,-108,-109,-110,-111,-112,-113,-113,-113,-113,-112,-111,-109,-106,-102,-96,-88,-77,-66,-53,-38,-25,-4])

// Blend across unevenly spaced cross-sections in physical height rather
// than by vertex number. Preserve the sharp curvature at chin and crown.
function soften(input:number[]){
  let values=input
  for(let j=0;j<12;j++){
    values=values.map((n,i)=>{
      if(i<=3||i>=line.length-3)return n
      const t=(line[i]-line[i-1])/(line[i+1]-line[i-1])
      return n*.48+.52*(values[i-1]*(1-t)+values[i+1]*t)
    })
  }
  return values
}
export function head(world:World,frame:Frame,person:Character,p:Performance,skin:number){
  const {bead,patch}=art(world,frame)
  const {look}=person,ada=look.edition==='ada'
  const blink=bound(p.blink),jaw=bound(p.jaw),round=bound(p.round),open=1-blink
  const ink=ada?0x220f11:0x321a14,iris=ada?0x774024:0x70432b
  const pitch=look.nose==='long'?24:look.nose==='broad'?18:16
  const breadth=look.nose==='broad'?14:10
  const w=ada?.991:1.027
  const sq=(n:number)=>n*n
  const bump=(x:number,y:number)=>exp(-x*x-y*y)
  // Nose bridge, alae, infraorbital hollows and zygomatic ridges are all
  // on the same surface. The jaw opens below the lower lip only.
  function relief(x:number,y:number){
    const t=abs(x)
    return 10*bump(x/11,(y+11)/32)+pitch*bump(x/breadth,(y+31)/10)
      +7.3*bump((t-breadth*1.14)/6.8,(y+35)/6.3)-4.3*bump((t-36)/19,(y+3)/11)
      +5*bump((t-49)/24,(y+24)/20)+3*bump((t-39)/25,(y-18)/9)
      -2*bump(x/14,(y+85)/5)
  }
  const count=line.length-1
  const resolution=world.height<450?48:86
  const rest=pattern('cranium/'+[look.edition,look.nose,resolution].join('/'),()=>sheet(resolution,count,(u,v)=>{
    const i=Math.round(count*v),y=line[i]
    const shape=w+(ada?-.05:.05)*smooth((-y-32)/62)
    const r=width[i]*shape
    const a=(u-.5)*tau,c=cos(a),x=r*sin(a)
    const z=(front[i]+rear[i]+(front[i]-rear[i])*c)/2
    return [x,y,z+(c>0?relief(x,y)*c:0)]
  },true))
  if(!jaw)world.skin(rest,frame,skin)
  else{
    const vertices=rest.vertices.slice()
    for(let i=0;i<line.length&&line[i]< -55;i++){
      const q=bound((-line[i]-55)/42)
      const chin=jaw*smooth(q),slope=6*jaw*q*(1-q)/42
      for(let col=0;col<=resolution;col++){
        const j=(i*(resolution+1)+col)*6
        vertices[j+1]-=.012*chin
        vertices[j+2]-=.003*chin
        vertices[j+4]=(vertices[j+4]-3*slope*vertices[j+5])/(1+12*slope)
      }
    }
    world.skin({vertices,indices:rest.indices},frame,skin)
  }
  // Local depth at the relaxed face. Used by the live lid and brow surfaces.
  function surface(x:number,y:number){
    let chin=0
    if(y< -55&&jaw){
      for(let j=0;j<4;j++)chin=jaw*smooth((-y-12*chin-55)/42)
      y+=12*chin
    }
    let i=0
    while(i<count-1&&line[i+1]<y)i++
    const u=bound((y-line[i])/(line[i+1]-line[i]))
    const sample=(values:number[])=>values[i]*(1-u)+values[i+1]*u
    const c=sqrt(max(0,1-sq(x/(sample(width)*(w+(ada?-.05:.05)*smooth((-y-32)/62))))))
    return sample(front)-(1-c)*(sample(front)-sample(rear))*.5+c*relief(x,y)-chin*3
  }

  const sides=[-1,1] as const
  for(const s of sides){
    const x=s*(ada?88:92)
    bead(skin,x,-16,-1,16,26,13)
    bead(tone(skin,.80,.68,.68),x+s*4,-15,6,9,17,8)
    bead(skin,x,-19,10,7,11,6)
    bead(0x4b1c17,s*10,-38,surface(s*10,-38),3.4,1.7,1.8)
    if(ada){
      bead(0xeab154,x,-37,6,4.5,4.5,5,.26)
      patch(0xf4b754,22,6,(u,v)=>{
        const a=u*tau,b=v*tau,r=12+2.4*cos(b)
        return [x+r*cos(a),-53+1.27*r*sin(a),6+2.4*sin(b)]
      })
    }
  }

  for(const s of sides){
    const x0=s*37,y0=-5
    const wide=look.eyes==='wide'?1.18:look.eyes==='almond'?.87:1
    const eyeZ=(x:number,y:number)=>surface(x,y)+1.5+7*bump((x-x0)/18,(y-y0)/9)
    function bounds(x:number){
      const q=(x-x0)/21.5,k=max(.001,1-q*q)**.73
      const base=y0+q*s*(ada?3.6:1.6)-3.7*k*blink
      return [base-8.9*wide*k*open,base+11.4*wide*k*open]
    }
    if(open>.045){
      patch(0xfff8ea,18,6,(u,v)=>{
        const x=x0+43*(u-.5),[a,b]=bounds(x),y=a+(b-a)*v
        return [x,y,eyeZ(x,y)]
      })
      const x1=x0-s*1.5+max(-7,min(7,p.gazeX*1.18)),y1=y0+1.5-max(-5,min(5,p.gazeY))
      // Clip the iris and its highlights against both curved lid edges.
      function disk(col:number,r:number,depth:number,dx=0,dy=0){
        patch(col,r<5?8:16,r<5?3:6,(u,v)=>{
          const t=u*2-1,x=x1+dx+r*t,h=r*sqrt(1-t*t)
          const [a,b]=bounds(x)
          const hi=min(b,max(a,y1+dy+h)),lo=max(a,min(b,y1+dy-h)),y=lo+(hi-lo)*v
          return [x,y,eyeZ(x,y)+depth]
        })
      }
      disk(0x221318,11,.34)
      disk(iris,9.6,.68)
      disk(0x160f14,6.8,.99,0,.55)
      disk(0xfffcf5,2.6,1.42,-3.5,4)
      disk(0xffebc5,1.15,1.7,4,-2)
    }
    for(const upper of [true,false]){
      patch(upper?ink:tone(skin,.74,.59,.58),20,2,(u,v)=>{
        const x=x0+43*(u-.5),edge=bounds(x)[+upper]
        const y=edge+(v-.22)*(upper?(ada?3.5:2):1.2)*(.4+.6*sin(u*PI))
        return [x,y,eyeZ(x,edge)+1.8]
      })
    }
    // Upper eyelid fold. Its arc tracks the eye through a blink.
    patch(tone(skin,.78,.7,.76),15,1,(u,v)=>{
      const x=x0+38*(u-.5),y=bounds(x)[1]+4+sin(PI*u)*(1.5+v*1.1)
      return [x,y,surface(x,y)+.82]
    })
    if(ada)for(let i=0;i<3;i++)patch(ink,7,2,(u,v)=>{
      const t=s>0?u:1-u,x=x0+s*(16-i*2+(12-i*2)*t)
      const y=bounds(x0+s*(16-i*2))[1]+(6+i)*t*t-2*(1-t)+(v-.5)*(i?2.1:4)*(1-t)
      return [x,y,eyeZ(x,y)+1.85]
    })
    patch(ada?0x251416:0x392018,18,4,(u,v)=>{
      const q=s>0?u:1-u,x=s*(13+51*q)
      const a=look.brows==='arched'?9:look.brows==='soft'?6:5
      const y=20+p.brow*.6+sin(PI*q)*a+(v-.5)*(ada?6:9)*(.71+.6*sin(PI*q))*(1-q**3)
      return [x,y,surface(x,y)+1+sin(v*PI)*2]
    })
  }
  const smile=look.mouth==='calm'?1:(ada?3.8:4.2)*(1-.8*round),part=bound(jaw+(look.mouth==='teeth'?.25:0))
  const lip=ada?tone(skin,.78,.67,.72):tone(skin,.72,.57,.62)
  function lipStrip(c:number,a:number,b:number,z:number,fullness:number){
    patch(c,28,4,(u,v)=>{
      const q=u*2-1,k=max(0,1-q*q)**(1.1-.42*part-.23*round),x=(ada?30:34)*q*(1-round*.42)
      const h=part*16+1.3+3*round
      const contour=-63+smile*q*q
      const cupid=ada?5.2+3.4*exp(-sq((abs(q)-.28)/.21)):3.2
      const base=contour+k*part*3,top=base+k*cupid,bottom=base-k*(h+(ada?9.3:5.8))
      const limits=[bottom,base-k*h,base-k*h*.62,base-k*h*(.28-.19*round),base,top]
      const y=limits[a]*(1-v)+limits[b]*v
      const inner=a===0?v:a===4?1-v:1
      return [x,y,surface(x,y)+.61+z+k*(inner*3.6+fullness*sin(v*PI))]
    })
  }
  lipStrip(lip,4,5,0,1.9)
  lipStrip(tone(lip,1.23,1.18,1.12),0,1,0,2.5)
  lipStrip(0x491218,1,4,0,.1)
  if(part>.13)lipStrip(0xfff7df,3,4,.6,.3)
  if(part>.4)lipStrip(0xb95153,1,2,.4,1)
  if(!ada){
    const wood=0x371e16
    for(const side of sides){
      // Rounded rectangular frames, with temples sitting just above the ear.
      patch(wood,48,8,(u,v)=>{
        const a=u*tau,b=v*tau
        const rect=(x:number)=>Math.sign(x)*pow(abs(x),.72)
        const x=side*38+rect(cos(a))*(31.5+2.25*cos(b)+3.5*rect(sin(a)))
        return [x,-7+rect(sin(a))*(24+(sin(a)>0?3.3:1.6)*cos(b)),111-x*x*.0036+2.8*sin(b)]
      })
      for(let j=0;j<3;j++){
        const x=side*(64+2*j)
        bead(0xbf894f,x,5.9+j*.07,114-.0036*x*x,1.4,1.2,1.45,.24)
      }
      const hinge:[number,number,number]=[side*.069,.006,.094]
      world.rod(frame,hinge,[side*.092,.005,.047],.0036,wood)
      world.rod(frame,[side*.092,.005,.047],[side*.096,.005,-.015],.0036,wood)

    }
    world.rod(frame,[-.009,0,.111],[.009,0,.111],.0035,wood)
  }
  hair(world,frame,person)
}
