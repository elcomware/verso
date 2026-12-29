// Projected particle systems, orbits and an illuminated globe. The same
// scene clock drives the pen, the page and the event emerging from them.
import {abs,bound,cos,rand,sin,smooth,tau} from '../stage3d/geometry'

type Pen = CanvasRenderingContext2D
type Sprite = HTMLCanvasElement
const phase=(t:number,a:number,b:number)=>smooth((t-a)/(b-a))

function sprite(size:number,paint:(c:Pen)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  paint(canvas.getContext('2d')!)
  return canvas
}
function stamp(c:Pen,image:Sprite,x:number,y:number,r:number,alpha:number){
  if(alpha<.002||r<=0)return
  c.globalAlpha=bound(alpha)
  c.drawImage(image,x-r,y-r,2*r,2*r)
}

const flares=new Map<string,Sprite>()
function light(colour:string){
  let img=flares.get(colour)
  if(!img){
    img=sprite(128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64)
      g.addColorStop(0,colour)
      g.addColorStop(.18,colour+'ba')
      g.addColorStop(.50,colour+'3a')
      g.addColorStop(1,colour+'00')
      c.fillStyle=g
      c.fillRect(0,0,128,128)
    })
    flares.set(colour,img)
  }
  return img
}

let glint:Sprite|undefined
function spark(c:Pen,x:number,y:number,r:number,a:number){
  glint??=sprite(128,c=>{
    stamp(c,light('#ffc66b'),64,64,64,.75)
    c.translate(64,64)
    c.globalAlpha=1
    c.fillStyle='#fffceb'
    c.beginPath()
    for(let i=0;i<4;i++){
      c.moveTo(0,-63)
      c.bezierCurveTo(4,-4,4,-4,63,0)
      c.lineTo(0,0)
      c.rotate(tau/4)
    }
    c.fill()
    c.beginPath();c.arc(0,0,7,0,tau);c.fill()
  })
  stamp(c,glint,x,y,r,a)
}

// Fixed-size repeating noise lattice. Only used when baking the texture maps.
const noiseLattice=Float32Array.from({length:65536},(_,i)=>rand(i+529))
function noise(x:number,y:number){
  const X=Math.floor(x),Y=Math.floor(y)
  const u=smooth(x-X),v=smooth(y-Y),i=X+256*Y
  return (noiseLattice[i&65535]*(1-u)+noiseLattice[(i+1)&65535]*u)*(1-v)
    +(noiseLattice[(i+256)&65535]*(1-u)+noiseLattice[(i+257)&65535]*u)*v
}
function fbm(x:number,y:number){
  let sum=0
  for(let f=1;f<32;f*=2)sum+=noise(f*x,f*y)/f
  return sum*.516
}

// One differential rotation per latitude band. Precompute normal-space
// illumination and texture coordinates for the orthographic sphere.
function* globe(){
  const size=236,period=size*2
  const map=new Uint32Array(period*size)
  for(let y=0;y<size;y++){
    if(y%12===11)yield
    const v=y/size
    for(let x=-32;x<period;x++){
      const cloud=fbm(x*.028,18*v)-.5
      const jet=v+.052*cloud+.005*sin(67*v+x*.026)
      const streak=fbm(x*.012,jet*56)
      const haze=phase(streak+.10*cos(jet*56),.40,.82)
      const ice=phase(abs(v-.52),.20,.48)
      const lit=bound(ice*.68+haze*.8+.49*cloud)
      const idx=y*period+(x<0?period+x:x)
      // Cross-fade the overlap before wrapping at the date line.
      const old=map[idx],w=phase(x,period-32,period)
      const r=(14+229*lit)*(1-w)+(old>>16)*w
      const g=(89+148*lit+44*cloud)*(1-w)+((old>>8)&255)*w
      const b=(125+105*lit+42*cloud)*(1-w)+(old&255)*w
      map[idx]=(r<<16)|(g<<8)|b
    }
  }
  const canvas=sprite(size,()=>{}),ctx=canvas.getContext('2d')!
  const image=ctx.createImageData(size,size),pixels=image.data
  const count=size*size
  const index=new Int32Array(count),day=new Float32Array(count),air=new Float32Array(count)
  for(let i=0;i<count;i++){
    if((i+1)%8192===0)yield
    const x=((i%size)+.5)*2/size-1,y=(Math.floor(i/size)+.5)*2/size-1
    const depth=1-x*x-y*y
    if(depth<=0)continue
    const z=Math.sqrt(depth),u=Math.atan2(x,z)/tau+.5
    index[i]=Math.floor(u*period)
    const l=-.51*x-.64*y+.56*z
    const shadow=1-.44*phase(y-.31*z,.03,.05)*(1-phase(y-.31*z,.16,.19))*phase(x,-.55,.43)
    day[i]=shadow*(.09+1.05*phase(l,-.28,1))
    air[i]=(1-z)**3*(.36+phase(l,-.7,.5)*.99)
    pixels[i*4+3]=255*bound(depth*size*.25)
  }
  return (time:number)=>{
    for(let y=0;y<size;y++){
      const spin=Math.floor(time*(13+2*cos(y*.07)))%period
      for(let i=y*size;i<(y+1)*size;i++){
        const j=i*4
        if(!pixels[j+3])continue
        const texel=map[y*period+(period+index[i]-spin)%period],d=day[i],a=air[i]
        pixels[j]=4+(texel>>16)*d+119*a
        pixels[j+1]=14+((texel>>8)&255)*d+206*a
        pixels[j+2]=29+(texel&255)*d+240*a
      }
    }
    ctx.putImageData(image,0,0)
    return canvas
  }
}

// Spread the one-time texture bake over the lead-in for playback. A seek
// directly into an effect finishes outstanding work in that same call.
function texture<T>(work: Generator<void,T>){
  let image:T|undefined
  function step(){
    if(image!==undefined)return
    const result=work.next()
    if(result.done)image=result.value
  }
  return {step,read(){while(image===undefined)step();return image}}
}
const planet=texture(globe())
const satellites=new Map<string,Sprite>()
function moon(colour:string){
  let img=satellites.get(colour)
  if(!img){
    img=sprite(96,c=>{
      const g=c.createRadialGradient(26,18,0,39,30,65)
      g.addColorStop(0,'#fff8dc');g.addColorStop(.34,colour)
      g.addColorStop(.77,'#1c2340');g.addColorStop(.98,'#08152c')
      g.addColorStop(1,'#ffde92')
      c.beginPath();c.arc(48,48,47,0,tau);c.clip()
      c.fillStyle=g;c.fillRect(0,0,96,96)
      for(let i=0;i<128;i++){
        c.globalAlpha=rand(117+i)*.23
        c.fillStyle=i%2?'#301125':'#ffefce'
        c.beginPath();c.arc(96*rand(i),96*rand(i+237),.55+6*rand(87+i)**6,0,tau);c.fill()
      }
    })
    satellites.set(colour,img)
  }
  return img
}

// Draw the narrow dusty rings once. A tilted circular disc projects as
// an ellipse, so each half only needs one scaled draw per frame.
let disc:Sprite|undefined
function rings(){
  return sprite(768,c=>{
    c.translate(384,384)
    c.scale(480,480)
    for(let i=0;i<42;i++){
      if(i===25||i===26||i===38)continue
      const r=.501+i*.0064
      c.lineWidth=.008
      c.strokeStyle=i<10?'#ffca6c':i<26?'#ffe59f':'#fff6d4'
      c.globalAlpha=(.16+.83*rand(904+i))*(i<3||i>35?.57:1)
      c.beginPath();c.arc(0,0,r,0,tau);c.stroke()
    }
  })
}
function system(c:Pen,t:number,alpha:number){
  disc??=rings()
  const tilt=.32+.07*cos(.86*t)
  const moons=[
    {angle:t*1.22+.9,axis:.84,lean:.75,roll:-.33,size:.073,colour:'#ff9135'},
    {angle:t*.77+3.2,axis:.91,lean:.64,roll:1.1,size:.052,colour:'#7cc8ee'},
    {angle:t*1.48,axis:.86,lean:.54,roll:.48,size:.033,colour:'#ef947c'},
  ]
  c.rotate(-.38+.12*sin(.6*t))
  c.globalCompositeOperation='source-over'
  stamp(c,light('#04233c'),0,0,1.03,alpha*.82)
  c.globalCompositeOperation='lighter'
  stamp(c,light('#2cdecb'),0,0,.79,alpha*.72)
  for(const m of moons){
    c.strokeStyle='#fff3bd'
    c.lineWidth=.0037;c.globalAlpha=alpha*.55
    c.beginPath();c.ellipse(0,0,m.axis,m.axis*m.lean,m.roll,0,tau);c.stroke()
  }
  for(const front of [false,true]){
    c.globalCompositeOperation='source-over'
    if(front){
      stamp(c,planet.read()(t),0,0,.42,alpha)
    }
    const start=front?0:tau*.5
    c.globalAlpha=alpha
    c.imageSmoothingQuality='medium'
    c.drawImage(disc,0,front?384:0,768,384,-.8,front?0:-.8*tilt,1.6,.8*tilt)
    c.imageSmoothingQuality='low'
    c.globalCompositeOperation='lighter'
    for(let i=0;i<5;i++){
      c.globalAlpha=alpha*(.35+.5*rand(i+11))
      const r=[.50,.59,.652,.68,.768][i]
      c.lineWidth=.004
      c.strokeStyle='#ffd77f'
      c.beginPath();c.ellipse(0,0,r,r*tilt,0,start,start+tau*.5);c.stroke()
      const a=t*(1.25+.19*i)+i*7.8
      if((sin(a)>0)===front)spark(c,cos(a)*r,sin(a)*r*tilt,.042+.058*rand(i+7),alpha*.85)
    }
    for(const m of moons){
      if((sin(m.angle)>0)!==front)continue
      const x=cos(m.angle)*m.axis,y=sin(m.angle)*m.axis*m.lean
      const dx=x*cos(m.roll)-y*sin(m.roll),dy=y*cos(m.roll)+x*sin(m.roll)
      const r=m.size*(1+.18*sin(m.angle))
      stamp(c,light(m.colour),dx,dy,r*1.85,alpha*.6)
      c.globalCompositeOperation='source-over'
      stamp(c,moon(m.colour),dx,dy,r,alpha)
      c.globalCompositeOperation='lighter'
    }
  }
  spark(c,-.21,-.36,.105,alpha*.85)
  stamp(c,light('#ffe59e'),-.21,-.36,.21,alpha*.39)
}

// The in-plane texture contains the dust lanes. Above and below that disk,
// individual stars orbit the bulge at different depths and speeds.
function* dustLanes(){
  const n=512
  const canvas=sprite(n,()=>{}),c=canvas.getContext('2d')!
  const image=c.createImageData(n,n),data=image.data
  for(let i=0;i<n*n;i++){
    if((i+1)%8192===0)yield
    const x=(i%n)*2/n-1,y=Math.floor(i/n)*2/n-1,r=Math.sqrt(x*x+y*y)
    if(r>=1)continue
    const a=Math.atan2(y,x)-7*r
    const gas=fbm(14*x,14*y),dust=fbm(48*x+2*gas,48*y)
    const arm=(.5+.5*cos(3*a+2.8*gas))**2
    const density=bound(.18+1.33*arm+.92*(gas-.5))
    const warmth=1-phase(r+.24*gas,.26,.63)
    const star=phase(dust,.59,.84),pink=phase(gas,.57,.79)
    const k=i*4
    data[k]=65+205*warmth+176*pink+158*star
    data[k+1]=141+72*warmth+115*star
    data[k+2]=245-62*warmth+16*star
    data[k+3]=255*density*(1-phase(r,.58,.98))*bound(1.56*dust-.36+star)
  }
  c.putImageData(image,0,0)
  for(let i=0;i<9500;i++){
    if(i%1900===0)yield
    const r=.93*rand(23+i)**.74
    const a=i*tau/3+7*r-.48+1.7*(rand(10523+i)-.5)
    const dot=.3+.89*rand(i+22001)**7
    c.fillStyle=i%5?'#fffbf5':'#a3e9ff'
    c.globalAlpha=(1-r)*rand(i+24005)*.9
    c.fillRect(256+cos(a)*r*256,256+sin(a)*r*256,dot,dot)
  }
  return canvas
}

const stars=Array.from({length:390},(_,i)=>{
  const radius=.89*rand(i+24)**.72
  return {radius,angle:i*tau/3+radius*7-.48+(rand(i+591)-.5)*2.08,
    elevation:(rand(i+791)-.5)*.35,scale:.0017+.0082*rand(i+1240)**4}
})
const dust=texture(dustLanes())
function galaxy(c:Pen,t:number,alpha:number){
  const nebula=dust.read()
  const angle=.34*t,tilt=.58+.14*cos(.86*t)
  const cosPitch=Math.sqrt(1-tilt*tilt)
  c.rotate(-.37+.1*cos(t*.48))
  c.globalCompositeOperation='source-over'
  c.save();c.scale(1,.81)
  stamp(c,light('#031735'),0,0,1.13,alpha*.98)
  c.restore()
  c.save();c.scale(1,tilt);c.rotate(angle)
  stamp(c,nebula,0,0,1,alpha*.95)
  c.globalCompositeOperation='lighter'
  stamp(c,nebula,0,0,1,alpha*.77)
  c.restore()
  c.globalCompositeOperation='lighter'
  c.save();c.scale(1,tilt)
  stamp(c,light('#fd9581'),0,0,.42,alpha*.88)
  stamp(c,light('#ffdf8e'),0,0,.25,alpha*.8)
  c.restore()
  stamp(c,light('#ffffec'),0,0,.098,alpha)
  spark(c,0,0,.22,alpha*.66)
  for(let i=0;i<stars.length;i++){
    const s=stars[i],a=s.angle+angle+.26*t*(.55-s.radius)
    const x=s.radius*cos(a),y=s.radius*sin(a)
    const dz=y*cosPitch+s.elevation*tilt,dy=y*tilt-s.elevation*cosPitch
    const depth=1/(1-.132*dz)
    const r=s.scale*depth,glitter=.63+.37*cos(i+t*3.7)
    c.fillStyle=i%3?'#fff5db':'#a7f2ff'
    c.globalAlpha=alpha*glitter
    c.fillRect(x*depth-r,dy*depth-r,1.8*r,1.8*r)
    if(i%23===0)spark(c,x*depth,dy*depth,.069*glitter*depth,alpha*.95)
  }
}

const motes=Array.from({length:96},(_,i)=>({
  age:rand(i+50),speed:.75+.55*rand(i+177),radius:rand(i+452)**2,offset:rand(i+76)-.5,
}))

// Positions below are relative to the target, measured in event radii.
// A quadratic path from the moving nib/book eases into a turning spiral.
function ribbon(c:Pen,x:number,y:number,t:number,p:number,alpha:number,ink:string){
  const head=phase(p,.195,.37),tail=phase(p,.62,.86)
  if(tail>=1)return
  const side=x>0?-1:1
  const point=(u:number,lane:number)=>{
    const w=1-u,f=sin(u*tau*.5)
    const bend=.27*cos(t*2+u*6+lane*2.1)*f
    const turn=u*7.2+lane*.49+t*.9
    const spin=phase(u,.29,.79)*(.69+.12*lane)
    return [w*w*x+side*(bend+spin*cos(turn)),w*w*y-.3*f+bend+spin*sin(turn)*.57]
  }
  c.globalCompositeOperation='lighter'
  c.lineCap='round'
  for(let k=0;k<4;k++){
    const lane=k<2?0:k===2?-1:1
    c.lineWidth=k===0?.039:k===1?.012:.005
    c.globalAlpha=alpha*(k===0?.34:k===1?.97:.50)
    c.strokeStyle=k===1?'#fff9cf':ink
    c.beginPath()
    for(let j=0;j<=70;j++){
      const [a,b]=point(tail+(head-tail)*j/70,lane)
      c.lineTo(a,b)
    }
    c.stroke()
  }
  const [hx,hy]=point(head,0)
  stamp(c,light(ink),hx,hy,.16,alpha)
  spark(c,hx,hy,.135,alpha)
  for(let i=0;i<motes.length;i++){
    const m=motes[i],u=(m.speed*t*.35+m.age)%1
    if(u<head&&u>tail){
      const [a,b]=point(u,0)
      const k=alpha*phase(u,0,.08)*(1-phase(u,.9,1))
      const dx=a+m.offset*(.46*u+.06)
      const dy=b+(.27*u+.04)*cos(i+t*1.7)
      if(i%9===0)spark(c,dx,dy,.065,k)
      else{
        c.fillStyle=i%3?'#ffffd3':ink
        c.globalAlpha=k
        const l=.004+m.radius*.012
        c.fillRect(dx,dy,l,l)
      }
    }
  }
}

/** Caller supplies actor-space transform. All geometry is deterministic,
 * including on a backwards timeline seek. Only static artwork is cached. */
export function drawCosmos(c:Pen,edition:'ada'|'eli',time:number,duration:number,
    originX:number,originY:number,centerX:number,centerY:number,radius:number):void{
  const p=time/duration
  if(!(p>=0&&p<.985&&radius>0))return
  if(p<.295){
    const art=edition==='ada'?planet:dust
    art.step()
  }
  if(p<=.19)return
  const enter=phase(p,.295,.49),exit=phase(p,.873,.985)
  const alpha=c.globalAlpha
  const ink=edition==='ada'?'#67ffc9':'#ffbb56'
  c.save()
  c.imageSmoothingEnabled=true
  c.imageSmoothingQuality='low'
  c.translate(centerX,centerY)
  c.scale(radius,radius)
  const x=(originX-centerX)/radius,y=(originY-centerY)/radius
  const flow=alpha*phase(p,.19,.23)*(1-phase(p,.65,.845))
  if(flow>0){
    c.globalCompositeOperation='lighter'
    stamp(c,light(ink),x,y,.24,flow*.85)
    spark(c,x,y,.157,flow)
    ribbon(c,x,y,time,p,flow,ink)
  }
  if(enter>0){
    const a=alpha*phase(enter,0,.5)*(1-exit)
    const scale=.04+.96*enter-.26*exit
    c.scale(scale,scale)
    c.globalCompositeOperation='lighter'
    for(const m of motes){
      const angle=m.age*tau+time*.44*m.speed
      const r=.43+.54*m.radius+.07*sin(angle+time)
      const twinkle=.52+.48*sin(3*time+angle*6)
      spark(c,cos(angle)*r,sin(angle)*r*.95,.009+.028*twinkle,a*(.25+.65*twinkle))
    }
    if(edition==='ada')system(c,time,a)
    else galaxy(c,time,a)
    stamp(c,light('#ffedb1'),0,0,1.02,a*(1-enter)*.88)
  }
  c.restore()
}
