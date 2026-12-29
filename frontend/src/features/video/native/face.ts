import {bound,cos,sin,smooth,tau,type Frame,type V,type World} from '../stage3d/geometry.ts'
import {profileOf,beardOf,type Character} from '../characters/parts.ts'
import {sheet,art,tone,type Performance} from './expression.ts'
import {pattern} from './pattern.ts'
import {hair} from './hair.ts'

const {abs,exp,sqrt,max,min,PI,pow}=Math
const line=[-123,-120,-112,-104,-95,-86,-79,-72,-65,-59,-54,-50,-47,-44,-41,-38,-35,-32,-28,-24,-19,-14,-9,-3,3,10,16,22,28,35,43,51,61,71,81,91,101,110,118,124,128,130]
const width=soften([1,16,30,43,54,63,68,72,75,78,80,82,83,84,85,86,87,88,88,89,90,90,90,90,90,91,91,90,90,90,91,91,90,87,83,77,69,60,49,36,22,1])
const front=soften([53,72,82,86,87,85,88,90,92,92,92,91,90,90,89,89,89,89,89,88,87,86,85,85,86,88,91,93,94,94,93,92,89,85,79,72,63,53,40,26,13,-3])
const rear=soften([53,43,30,11,-11,-34,-51,-64,-73,-80,-85,-90,-94,-96,-98,-99,-101,-103,-105,-106,-108,-109,-110,-111,-112,-113,-113,-113,-113,-112,-111,-109,-106,-102,-96,-88,-77,-66,-53,-38,-25,-4])

// Blend across unevenly spaced cross-sections in physical height rather
// than by vertex number. Preserve the sharp curvature at chin and crown.
function soften(input:number[]){
  let values=input
  for(let j=0;j<5;j++){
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
  const {look}=person,softFace=profileOf(person)==='soft',stubble=beardOf(person)==='stubble'
  const accessory=look.accessory??(look.edition==='ada'?'hoops':look.edition==='eli'?'glasses':'none')

  const low=world.height<450
  const seal=bound(p.seal??0),jaw=bound(p.jaw)*(1-.36*seal)
  const smile=(look.mouth==='calm'?.1:.48)+.46*bound(p.smile??0)
  const round=bound(p.round),spread=bound(p.wide??0)
  const cheekLift=smile*(1-.34*jaw-.28*round)
  const asym=p.asymmetry??0
  const pitch=look.nose==='long'?21.4:look.nose==='broad'?17:15
  const breadth=look.nose==='broad'?15:softFace?11.5:13
  const w=softFace?.986:1.018
  const sq=(x:number)=>x*x
  const bump=(x:number,y:number)=>exp(-x*x-y*y)
  const mix=(a:number,b:number,t:number)=>a+t*(b-a)
  // Nose, orbital rims, cheekbones and the philtrum belong to one continuous
  // head. Only the small expression displacements change after binding.
  function relief(x:number,y:number){
    const t=abs(x)
    return (softFace?11:14)*bump(x/(10.8+.07*abs(y)),(y+17)/34)
      +pitch*bump(x/breadth,(y+39)/11)
      +8.8*bump((t-breadth*1.2)/6.3,(y+42)/7)-2*bump((t-breadth*1.77)/3.4,(y+42)/6)
      -2.4*bump((t-9)/3.9,(y+46)/2.9)+1.1*bump((t-4.8)/3.3,(y+55)/6)
      -5.9*bump((t-38)/22,(y-3)/12)+3.6*bump((t-38)/26,(y-21)/10)
      +6.2*bump((t-52)/23,(y+22)/19)+2.4*bump((t-27)/16,(y+17)/8)
      -1.8*bump((t-36)/5,(y+60)/9)+2.7*bump(x/21,(y+67)/18)
      -2.8*bump(x/17,(y+86)/6)+3.8*bump(x/22,(y+101)/11)
  }
  const count=line.length-1
  const resolution=low?64:116
  const rest=pattern('cranium/'+[profileOf(person),look.nose,resolution].join('/'),()=>sheet(resolution,count,(u,v)=>{
    const i=Math.round(count*v),y=line[i]
    const shape=w+(softFace?-.05:.05)*smooth((-y-32)/62)
    const r=width[i]*shape
    const angle=(u-.5)*tau,a=angle-.36*sin(angle),c=cos(a),x=r*sin(a)
    const z=(front[i]+rear[i]+(front[i]-rear[i])*c)/2
    return [x,y,z+(c>0?relief(x,y)*c:0)]
  },true))
  const stride=(resolution+1)*6
  const vertices=rest.vertices.slice()
  for(let i=0;i<line.length&&line[i]<30;i++){
    const q=bound((-line[i]-55)/47),chin=jaw*smooth(q),slope=6*jaw*q*(1-q)/47
    for(let col=0;col<=resolution;col++){
      const j=i*stride+col*6
      const x=vertices[j]*1000,y=line[i]
      if(vertices[j+2]>.02&&abs(x)>20&&y> -77){
        const lift=cheekLift*bump((abs(x)-47)/21,(y+36)/20)
        vertices[j+1]+=.0031*lift
        vertices[j+2]+=.0018*lift
      }
      if(!chin)continue
      vertices[j+1]-=.014*chin
      vertices[j+2]-=.004*chin
      vertices[j+4]=(vertices[j+4]-4*slope*vertices[j+5])/(1+14*slope)
    }
  }
  const faceMaterial=accessory==='glasses'?(stubble?'framedBeard':'framedFace'):(stubble?'beard':'face')
  world.skin({vertices,indices:rest.indices},frame,skin,faceMaterial)
  // Follow the deformed mesh rather than evaluating the skull again for
  // every eyelash, eyebrow and mouth vertex.
  const half=resolution/2
  function surface(x:number,y:number){
    let a=0,b=count
    const ym=y*.001,xm=abs(x)*.001
    while(b-a>1){
      const mid=(a+b)>>1
      if(vertices[mid*stride+half*6+1]<ym)a=mid
      else b=mid
    }
    function row(i:number){
      const start=stride*i
      let lo=half,hi=Math.floor(half+resolution*.28)
      while(hi-lo>1){
        const j=(lo+hi)>>1
        if(vertices[start+j*6]<xm)lo=j
        else hi=j
      }
      return start+lo*6
    }
    const l=row(a),r=row(b)
    const u=bound((xm-vertices[l])/(vertices[l+6]-vertices[l]))
    const v=bound((xm-vertices[r])/(vertices[r+6]-vertices[r]))
    const t=bound((ym-mix(vertices[l+1],vertices[l+7],u))/(vertices[r+1]-vertices[l+1]))
    return 1000*mix(mix(vertices[l+2],vertices[l+8],u),mix(vertices[r+2],vertices[r+8],v),t)
  }

  const sides=[-1,1] as const
  for(const s of sides){
    const x=s*(softFace?88:92)
    // A rolled helix and a recessed concha share the rounded outer ear.
    const ear=pattern('ear/'+profileOf(person)+'/'+s,()=>sheet(32,12,(u,v)=>{
      const a=(s>0?u:1-u)*tau
      const r=sin(v*PI),sx=sin(a),cy=cos(a)
      const t=r*sx*(14+4*cy)
      const depth=10*cos(v*PI)+(v<.5?4*exp(-sq((r-.79)/.18))-4.6*exp(-sq(r/.43)):0)
      return [x+s*(t+3*r*cy+.34*depth),-20+31*r*cy,7+depth-.55*t]
    },true))
    world.skin(ear,frame,skin,'skin')
    patch(tone(skin,.54,.43,.43),14,3,(u,v)=>{
      const a=-1.2+3.31*(s>0?u:1-u)
      const t=(6+v*2)*sin(a),y=15*cos(a)*(1+.25*v)
      return [x+s*(t+.12*y+4),-18+y,18-.55*t]
    })
    bead(skin,x,-24,18,5.5,9,5)
    patch(tone(skin,.4,.31,.3),10,2,(u,v)=>{
      const q=s>0?u:1-u,x=s*(5.6+9.5*q),y=-48.4+2.4*q+(v-.5)*2.55*sin(PI*q)**.63
      return [x,y,surface(x,y)+.7]
    })
    if(accessory==='hoops'){
      bead(0xeab154,x,-44,10,4.5,4.5,5,.26)
      patch(0xf4b754,22,6,(u,v)=>{
        const a=u*tau,b=v*tau,r=10.3+2.15*cos(b)
        return [x+r*cos(a),-58.6+1.46*r*sin(a),10+2.15*sin(b)+s*4*cos(a)]
      })
    }
  }

  for(const s of sides){
    const ink=softFace?0x211316:0x462822
    const x0=s*37,y0=1.2
    const blink=bound(p.blink+(1-p.blink)*max(0,s*asym*.08))
    const wide=look.eyes==='wide'?1.15:look.eyes==='almond'?.84:1
    const open=(1-blink)*(1-.12*smile+.07*bound(p.brow/6))
    const radius=softFace?21.7:20.8
    const gaze=-max(-5,min(6.5,p.gazeY))
    // A spherical anterior surface and a narrowing palpebral fissure.
    const depth=surface(x0,y0)
    function eyeZ(x:number,y:number){
      const t=(x-x0)/radius
      const dome=depth+8.2-s*6.4*t-6.8*t*t-.028*sq(y-y0)
      return max(surface(x,y)+.91,dome)
    }
    function bounds(x:number){
      const q=(x-x0)/radius,k=max(.00001,1-q*q)**(softFace?.82:.67)
      const base=y0+q*s*(softFace?3.8:1.2)-4*k*blink
      // The upper lid tracks the eye more closely. The corners and the
      // meeting line of the closed lids stay anchored to the socket.
      return [base-k*open*(8.35*wide-1.55*smile-.24*gaze),base+k*open*(11.1*wide+1.1*q*s+.69*gaze)]
    }
    if(open>.025){
      patch(0xf6e9d9,22,6,(u,v)=>{
        const x=x0+radius*(2*u-1),[a,b]=bounds(x),y=a+(b-a)*v
        return [x,y,eyeZ(x,y)]
      },'iris')
      const x1=x0-s*.58+max(-7,min(7,p.gazeX*1.3)),y1=y0+1.7+gaze
      // Clip the iris and its highlights against both curved lid edges.
      function disk(col:number,r:number,depth:number,dx=0,dy=0){
        patch(col,r<5?10:18,r<5?3:6,(u,v)=>{
          const t=u*2-1,x=x1+dx+r*t,h=r*sqrt(1-t*t)
          const [a,b]=bounds(x)
          const hi=min(b,max(a,y1+dy+h)),lo=max(a,min(b,y1+dy-h)),y=lo+(hi-lo)*v
          return [x,y,eyeZ(x,y)+depth]
        },'iris')
      }
      disk(0x251614,10.15,.36)
      disk(softFace?0x623420:0x795135,9.2,.64)
      disk(softFace?0x99613c:0xa07049,7.8,.85,.2,-1.5)
      disk(0x160f14,5.84,1.07,0,.45)
      disk(0xfffcf5,2.25,1.42,-3.8,3.95)
      disk(0xffebc5,.92,1.54,4,-2)
      patch(0x51291f,18,1,(u,v)=>{
        const x=x0+radius*(2*u-1),[a,b]=bounds(x),y=b-(b-a)*(.115-.113*v)
        return [x,y,eyeZ(x,y)+1.23]
      })
    }
    for(const upper of [true,false]){
      // Unfold the upper lid over the globe as the lash line descends.
      // A fixed-height strip leaves a hollow above the closed eye.
      const extension=upper?6+blink*9:3.6+blink*1.9
      // Rounded fleshy lids meet both the globe and the orbital rim.
      patch(tone(skin,upper?.89+.08*blink:1,upper?.75+.13*blink:.92,upper?.79+.12*blink:.91),20,5,(u,v)=>{
        const x=x0+radius*(2*u-1),edge=bounds(x)[+upper]
        const h=extension*(.1+.9*sin(PI*u)**.69),d=upper?v:1-v,y=edge+(upper?1:-1)*d*h
        const z=mix(eyeZ(x,y)+1,surface(x,y)+.3,d*d)+sin(d*PI)*1.39
        return [x,y,z]
      },'skin')
      patch(upper?ink:tone(skin,.64,.54,.55),22,2,(u,v)=>{
        const x=x0+radius*(2*u-1),edge=bounds(x)[+upper]
        const width=(upper?(softFace?3:1.65):.77)*(.35+.68*sin(u*PI)+s*(u-.5)*.45)
        return [x,edge+(v-.22)*width,eyeZ(x,edge)+1.94]
      })
    }
    patch(tone(skin,.68,.52,.56),19,1,(u,v)=>{
      const x=x0+40*(u-.5),y=bounds(x)[1]+4.2+sin(PI*u)**.69*(2.9+v*1.05+9*blink)
      return [x,y,surface(x,y)+.76]
    })
    if(softFace)for(let i=0;i<4;i++)patch(ink,7,2,(u,v)=>{
      const t=s>0?u:1-u,x=x0+s*(17-i*1.7+(12-i*2)*t)
      const y=bounds(x0+s*(17-i*1.7))[1]+(5+i*.88)*t*t-1.6*(1-t)+(v-.5)*(i?2.1:4.5)*(1-t)
      return [x,y,eyeZ(x,y)+2.35+t*3]
    })
    const eyebrow=softFace?0x291a19:0x392018
    function brow(q:number){
      const x=s*((softFace?15:11)+(softFace?47:51)*q)
      const peak=look.brows==='arched'?8.8:look.brows==='soft'?6:3.6
      const y=(softFace?20:25)+p.brow*(1-.57*q)+asym*s*3.1*(1-q)+
        sin(PI*q)*peak+(softFace?2.4:-3.5)*q
      const width=(softFace?6.3:10.2)*(.74+.49*sin(PI*q))*(1-q**3)
      return {x,y,width}
    }
    patch(eyebrow,18,4,(u,v)=>{
      const {x,y,width}=brow(s>0?u:1-u)
      return [x,y+(v-.5)*width,surface(x,y+(v-.5)*width)+.79+sin(v*PI)*1.8]
    })
    if(!low)for(let j=0;j<8;j++)patch(tone(eyebrow,.82),4,1,(u,v)=>{
      const q=s>0?u:1-u,t=j*.053+q*.066
      const {x,y,width}=brow(t)
      const h=y+(q*(j<4?1.28:1.02)-.53)*width+(v-.5)*(1.8-q)
      return [x,h,surface(x,h)+1.09]
    })
  }
  // One shared lip contour for all speech shapes. A bilabial seal closes
  // the lips independently of jaw position. Rounding also protrudes them.
  const part=bound(jaw+(look.mouth==='teeth'?.23:0))*(1-seal)
  const lip=softFace?tone(skin,.72,.58,.66):tone(skin,.87,.81,.81)
  const tooth=bound(p.teeth??(.52*part))
  const extent=(softFace?31:35)*(1+.09*spread+.09*cheekLift-.49*round)
  const height=.85+part*(19-6*spread)+3*round*(1-seal)
  // Heights at each sample are shared by lining, teeth and both lip meshes.
  const cols=low?22:40
  const contours=Array.from({length:cols+1},(_,i)=>{
    const q=2*i/cols-1,x=extent*q,k=max(0,1-q*q)**(.89-.29*part-.22*round)
    const corners=(1.1+6.5*cheekLift+2.8*spread)*(1-round)*(1-.45*part)*q*q+asym*q*(2.2+2*part)
    const cupid=softFace?5.9+3.1*exp(-sq((abs(q)-.26)/.19)):2.9+1.25*exp(-sq((abs(q)-.26)/.17))
    const top=-68.5+corners+k*(part*3.5+tooth*2.7)
    const gap=k*height,lower=top-gap
    const fullness=1-.2*spread-.22*seal
    const h=[lower-k*(softFace?9.2:5)*fullness,lower,lower+gap*(.24+.1*part),
      top-min(gap*.78,3*part+4*tooth)*k,top,top+k*cupid*fullness]
    const depth=k*(2.6+round*6.7+seal*1.7)
    return {x,h,k,depth}
  })
  function lipStrip(c:number,a:number,b:number,z:number,fullness:number){
    patch(c,cols,4,(u,v)=>{
      const {x,h,k,depth}=contours[Math.round(u*cols)]
      const y=mix(h[a],h[b],v)
      const inside=a===0?v:a===4?1-v:1
      return [x,y,surface(x,y)+.73+z+depth*inside+k*fullness*sin(v*PI)]
    })
  }
  lipStrip(lip,4,5,0,softFace?2.5:1.8)
  lipStrip(softFace?tone(lip,1.29,1.28,1.29):tone(lip,1.11,1.04,1.04),0,1,0,softFace?2.97:2.5)
  lipStrip(softFace?0x3c1719:0x52291f,1,4,0,.12)
  if(part>.02||tooth>.06){
    lipStrip(0xe5d2bd,3,4,.54,.42)
    // Small concave incisal corners reveal separate teeth only in close-up.
    if(!low)patch(0xfff7e6,56,4,(u,v)=>{
      const q=u*2-1,idx=u*cols,lo=min(cols-1,Math.floor(idx))
      const a=contours[lo],b=contours[lo+1],t=idx-lo
      const top=mix(a.h[4],b.h[4],t),bottom=mix(a.h[3],b.h[3],t)
      const x=q*extent,edge=sin(PI*(x/8))
      const y=mix(bottom,top,.07+.14*(1-edge*edge)+.72*v)
      return [x,y,surface(x,y)+1.47+mix(a.depth,b.depth,t)+.53*abs(edge)]
    })
  }
  if(part>.22)lipStrip(0x9c4546,1,2,.39,.8)
  for(const s of sides)patch(tone(skin,.65,.56,.57),8,1,(u,v)=>{
    const q=s>0?u:1-u,x=s*(extent-2+4*q)
    const y=contours[s>0?cols:0].h[4]-.8+q*3+(v-.5)*sin(PI*q)*2.35
    return [x,y,surface(x,y)+.78]
  })
  if(accessory==='glasses'){
    const wood=0x382018
    for(const side of sides){
      // Slightly tapered tortoiseshell frames with a curved brow bar.
      function rim(a:number,b:number,r:number):V{
        const rect=(x:number)=>Math.sign(x)*pow(abs(x),.78)
        const x=side*38+rect(cos(a))*(31.2+(2.3+r)*cos(b)+3.1*rect(sin(a)))
        return [x,-5+rect(sin(a))*(25.2+((sin(a)>0?3:1.45)+r)*cos(b)),113-x*x*.0034+(2.8+r)*sin(b)]
      }
      patch(wood,52,9,(u,v)=>rim(u*tau,v*tau,0))
      if(!low){
        for(let i=0;i<11;i++)patch(i%3?0x703e28:0x99592b,3,4,(u,v)=>{
          const t=i*.589+sin(i*9.7)*.22
          return rim(t+(.087+.03*sin(i))*(u-.5)*sin(PI*v)+.05*v,PI*v,.18)
        })
        patch(0xc28550,18,2,(u,v)=>rim(.24+2.4*u,1.04+.17*v,.32))
      }
      for(let j=0;j<3;j++){
        const x=side*(64+2*j)
        bead(0xd2ac77,x,8+j*.07,116-.0034*x*x,1.32,1.2,1.45,.24)
      }
      const hinge:V=[side*.069,.009,.097]
      world.rod(frame,hinge,[side*.092,.006,.047],.0036,wood)
      world.rod(frame,[side*.092,.006,.047],[side*.098,.007,-.015],.0036,wood)
    }
    patch(wood,14,8,(u,v)=>[(u-.5)*21,4.2-3*sq(2*u-1)+3.65*sin(tau*v),113+3.4*cos(tau*v)])
  }
  hair(world,frame,person)
}
