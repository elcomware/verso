import type { Wheel } from './model.ts'
import {wheelSculpture} from './wheel3d.ts'

const {sin,cos,PI}=Math, tau=PI*2
const ink='#071626',white='#F1F6F3',slate='#A3BECE',mint='#59E4CC',coral='#FF786C'
const centre=1305
type Paint=string|CanvasGradient
type XY=[number,number]
type Context=CanvasRenderingContext2D
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
function ease(x:number,a=0,b=1){
  const v=clamp((x-a)/(b-a))
  return v*v*(3-2*v)
}
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
export function distanceCm(radius:number,turns:number){return tau*radius*turns}

// All positions and reveals depend on the source clock. No accumulated
// rotations or random samples, so a cut, a seek and an export agree.
class Plate {
  readonly gold:string
  constructor(readonly c:Context,readonly wheel:Wheel,readonly u:number,readonly fr:boolean){
    this.gold=wheel.accent||'#FFBB52'
  }
  n(value:number,places=1){
    const str=value.toFixed(places)
    return this.fr?str.replace('.',','):str
  }
  text(x:number,y:number,s:string,color=white,size=31,align:CanvasTextAlign='center'){
    const c=this.c
    c.fillStyle=color
    c.font='700 '+size+'px Inter, sans-serif'
    c.textBaseline='middle'
    c.textAlign=align
    c.fillText(s,x,y)
  }
  stroke(color:Paint,width:number){
    const c=this.c
    c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
  line(x:number,y:number,X:number,Y:number,color:Paint,width=2){
    const c=this.c
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);this.stroke(color,width)
  }
  arc(x:number,y:number,r:number,start:number,end:number,color:Paint,width:number){
    if(Math.abs(start-end)<1e-7)return
    const c=this.c
    c.beginPath();c.arc(x,y,r,start,end,end<start);this.stroke(color,width)
  }
  disk(x:number,y:number,r:number,color:Paint){
    const c=this.c
    c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill()
  }
  glow(x:number,y:number,r:number,color:string){
    const g=this.c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
    this.disk(x,y,r,g)
  }
  point(x:number,y:number,color=mint,r=10){
    this.glow(x,y,r*3.7,color+'52')
    this.disk(x,y,r+3,ink);this.disk(x,y,r,color)
    this.disk(x-r*.24,y-r*.26,r*.33,'#ffffffac')
  }
  gradient(x:number,y:number,r:number,...colors:string[]){
    const g=this.c.createLinearGradient(x-r*.7,y-r,x+r*.7,y+r)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  shadow(x:number,y:number,r:number){
    const c=this.c
    c.save();c.translate(x,y);c.scale(1,.095);this.glow(0,0,r,'#000813ed');c.restore()
  }
  background(w:number,h:number){
    const c=this.c
    c.fillStyle=ink;c.fillRect(0,0,w,h)
    const upright=w/h<1.1
    const k=upright?Math.min(w/1130,h/960):Math.min(w/1920,h/1080)
    if(upright)c.translate(w/2-centre*k,h*.58-510*k)
    else c.translate((w-1920*k)/2,(h-1080*k)/2)
    c.scale(k,k)
    c.lineCap='round';c.lineJoin='round'
    this.glow(1305,475,812,'#143D57BC')
    this.glow(1630,340,497,'#196F6E38')
    c.beginPath()
    for(let x=825;x<=1785;x+=60){c.moveTo(x,122);c.lineTo(x,892)}
    for(let y=150;y<=870;y+=60){c.moveTo(800,y);c.lineTo(1810,y)}
    const g=c.createRadialGradient(1305,510,65,1305,510,489)
    g.addColorStop(0,'#85CFE71F');g.addColorStop(1,'#85CFE700')
    this.stroke(g,1.25)
    c.fillStyle='#98D1D52C'
    c.beginPath()
    for(let x=825;x<=1785;x+=120)for(let y=150;y<=870;y+=120)c.rect(x-1.5,y-1.5,3,3)
    c.fill()
  }
  ticks(x:number,y:number,r:number,n:number,major:number){
    for(let i=0;i<n;i++){
      const a=i*tau/n,b=i%major===0,R=r+(b?16:7)
      this.line(x+r*cos(a),y+r*sin(a),x+R*cos(a),y+R*sin(a),b?'#80B5C8B0':'#71ABBD59',b?2.5:1.75)
    }
  }
  dimension(x:number,X:number,y:number,label:string,color:string,below=true){
    this.line(x,y,X,y,color,2)
    for(const i of [x,X])this.line(i,y-10,i,y+10,color,2.5)
    this.text((x+X)/2,y+(below?35:-34),label,color,31)
  }
  hub(x:number,y:number,r:number){
    this.disk(x,y,r+2,ink)
    this.disk(x,y,r,this.gradient(x,y,r,'#FFF0C7',this.gold,'#764B35','#FFC369'))
    this.disk(x,y,r*.7,'#162A40')
    this.disk(x,y,r*.46,this.gradient(x,y,r*.5,white,slate,'#34586D'))
    this.disk(x,y,r*.2,ink)
  }
  // Orthographic wheel. The outer edge of the tread is exactly r.
  wheelFace(x:number,y:number,r:number,a:number){
    const metal=this.gradient(x,y,r,'#FFEDC1',this.gold,'#935B38',this.gold)
    this.disk(x,y,r,'#08192680')
    this.arc(x,y,r*.94,0,tau,this.gradient(x,y,r,'#70889A','#1C3146','#33495C','#091424'),r*.12)
    this.arc(x,y,r*.986,0,tau,'#9DBACD80',r*.011)
    this.arc(x,y,r*.886,0,tau,metal,r*.051)
    this.arc(x,y,r*.848,0,tau,'#6D879C',r*.009)
    for(let j=0;j<8;j++){
      const angle=a+j*PI/4,X=cos(angle),Y=sin(angle)
      this.line(x,y,x+r*.846*X,y+r*.846*Y,'#18293A',r*.05)
      this.line(x,y,x+r*.846*X,y+r*.846*Y,'#869FAE',r*.034)
      this.line(x,y,x+r*.846*X,y+r*.846*Y,'#CEE3EB',r*.012)
      this.line(x+r*.77*X,y+r*.77*Y,x+r*.838*X,y+r*.838*Y,metal,r*.044)
    }
    this.hub(x,y,r*.15)
  }
  orbit(){
    const x=centre,y=490
    this.ticks(x,y,348,120,10)
    this.arc(x,y,340,0,tau,'#6295A544',1.5)
    this.arc(x,y,341,-.28+this.u,.58+this.u,this.gold,3)
    this.arc(x,y,341,2.48+this.u,3.1+this.u,mint,3)
    this.shadow(x,843,371)
    wheelSculpture(this.c,this.u,this.wheel.turns,this.gold)
  }
  ride(){
    const {turns,radius}=this.wheel
    const maxAngle=tau*turns,angle=maxAngle*ease(this.u,.08,.89)
    const r=Math.min(172,976/(2+Math.min(maxAngle,tau)),118*radius/30)
    // Follow long rolls at the same scale with a moving ruler. A turn
    // always advances one circumference relative to the marked floor.
    const travel=Math.min(976-2*r,maxAngle*r),x=centre+travel*(angle/(maxAngle||1)-.5)
    const x0=x-angle*r,y=679,c=this.c
    c.save();c.beginPath();c.rect(798,305,1014,459);c.clip()
    this.shadow(x,y,r*1.25)
    this.line(816,y,1794,y,'#769BAE',3)
    const divisions=tau*r/32
    for(let i=Math.ceil((816-x0)/divisions);x0+i*divisions<1795;i++){
      const X=x0+i*divisions
      this.line(X,y+6,X,y+(i%4===0?30:16),'#A3BECE99',2)
      if(i%32===0&&i>=0)this.text(X,y+56,String(i/32),slate,24)
    }
    this.line(x0,y,x,y,this.gold,5)
    this.wheelFace(x,y-r,r,angle+PI/2)
    c.beginPath()
    const n=Math.max(1,Math.ceil(angle*38))
    for(let j=0;j<=n;j++){
      const a=angle*j/n
      c.lineTo(x0+r*(a-sin(a)),y-r*(1-cos(a)))
    }
    this.stroke(mint,4)
    this.point(x0,y,this.gold,6)
    this.point(x0+r*(angle-sin(angle)),y-r*(1-cos(angle)),mint)
    c.restore()
    this.text(centre,200,this.n(distanceCm(radius,angle/tau))+' cm',this.gold,69)
    this.text(centre,275,this.fr?'Distance parcourue':'Distance travelled',slate,27)
    this.text(centre,818,Math.round(angle*180/PI)+'°',mint,40)
  }
  unroll(){
    const c=this.c,R=this.wheel.radius
    const turns=this.wheel.turns
    if(turns>1){
      // Repeat a single measured strip and clip the last one at the exact
      // fractional turn. All distances use full precision until labelling.
      const width=896/turns,x=centre-448
      const r=Math.min(152,448/turns),y=392
      this.arc(centre,y,r,0,tau,this.gold,12)
      this.dimension(centre-r,centre+r,y,2*R+' cm',white,false)
      const count=turns*ease(this.u,.08,.87)
      this.arc(centre,y,r,-PI/2,tau*(count%1)-PI/2,mint,12)
      this.point(centre+r*sin(tau*count),y-r*cos(tau*count))
      this.line(x,662,x+896,662,slate,3)
      for(let i=0;i<Math.ceil(turns);i++){
        const X=x+width*i,part=clamp(turns-i),progress=clamp(count-i)
        this.line(X,642,X,682,slate,2)
        if(progress>0){
          const color=i%2?mint:this.gold
          this.line(X+3,662,X+3+(width-6)*progress,662,color,12)
          if(progress>=part*.85&&width*part>92)this.text(X+width*part/2,607,this.n(part,2)+' C',color,29)
        }
      }
      this.line(x+896,642,x+896,682,slate,2)
      this.text(centre,782,this.n(distanceCm(R,count))+' cm',this.gold,50)
      return
    }
    const L=908,x=centre-L/2,y=553,p=ease(this.u,.12,.88)
    // Preserve arc length while curvature continuously changes from 1/r
    // to zero. The midpoint is pinned to the ruler throughout the reveal.
    const curvature=tau*(1-p)/L
    const at=(t:number):XY=>{
      const d=L*(t-.5),a=d*curvature
      return curvature<1e-7?[centre+d,y]:[centre+sin(a)/curvature,y-(1-cos(a))/curvature]
    }
    for(let i=0;i<=48;i++){
      const X=x+i*L/48
      this.line(X,y+24,X,y+(i%4===0?58:41),'#AAC5D5AD',2)
    }
    this.line(x,y+16,x+L,y+16,slate,2)
    this.dimension(x,x+L,y+113,this.n(distanceCm(R,1))+' cm',this.gold)
    for(let i=0;i<8;i++){
      c.beginPath()
      for(let j=0;j<=32;j++)c.lineTo(...at((i+j/32)/8))
      this.stroke(i%2?this.gold:mint,15)
    }
    for(let i=0;i<=8;i++)this.disk(...at(i/8),4,ink)
    this.point(...at(0),coral,11);this.point(...at(1),coral,11)
  }
  ratio(){
    const scale=Math.min(1,this.wheel.radius/30)
    const r=215*scale,x=centre,y=397
    const length=904*scale,d=length/PI,x0=x-length/2,y0=731,k=3*ease(this.u,.08,.68)+(PI-3)*ease(this.u,.7,.88)
    if(scale<1){
      this.c.save()
      this.c.setLineDash([9,13])
      this.arc(x,y,215,0,tau,slate+'70',2)
      this.line(x-452,y0,x+452,y0,slate+'70')
      this.c.restore()
    }
    const swatches=[mint,this.gold,mint,coral]
    this.ticks(x,y,r+13,72,6)
    this.arc(x,y,r,0,tau,'#35576E',14)
    this.dimension(x-r,x+r,y,2*this.wheel.radius+' cm',white,false)
    this.line(x0,y0,x0+length,y0,'#35576E',11)
    const c=this.c
    c.save();c.lineCap='butt'
    for(let i=0;i<4;i++){
      const f=clamp(k-i),color=swatches[i]
      if(!f)continue
      this.arc(x,y,r,2*i-PI/2,2*(i+f)-PI/2,color,15)
      this.line(x0+i*d,y0,x0+(i+f)*d,y0,color,13)
      if(i<3&&f>.8)this.text(x0+(i+.5)*d,y0+52,'1 d',color,28)
    }
    c.restore()
    for(let i=0;i<=3;i++){
      this.disk(x+r*sin(2*i),y-r*cos(2*i),6,ink)
      this.line(x0+i*d,y0-14,x0+i*d,y0+14,white,2)
    }
    const residual=x0+3*d
    if(k>3){
      this.line(residual+20,y0-12,residual+20,y0-56,coral,2)
      this.text(residual+34,y0-83,'+'+this.n(k-3,3)+' d',coral,28,'right')
    }
    this.point(x+r*sin(2*k),y-r*cos(2*k),coral,8)
  }
  turn(){
    const {turns}=this.wheel,a=tau*turns*ease(this.u,.18,.76),r=252,x=centre,y=497
    this.ticks(x,y,r+32,64,8)
    this.wheelFace(x,y,r,a-PI/2)
    const c=this.c
    c.save();c.setLineDash([7,9]);this.line(x,y-48,x,y-r-61,slate);c.restore()
    this.line(x+43*sin(a),y-43*cos(a),x+r*sin(a),y-r*cos(a),mint,6)
    this.point(x+r*sin(a),y-r*cos(a))
    this.arc(x,y,r+57,-PI/2,a-PI/2,this.gold,6)
    this.text(x,857,this.n(a*180/PI,0)+'°',this.gold,41)
  }
  gears(){
    const t=tau*this.wheel.turns*ease(this.u,.08,.92)
    const gear=(x:number,r:number,n:number,a:number,col:string)=>{
      const c=this.c,y=491
      c.save();c.translate(x,y);c.rotate(a)
      c.beginPath()
      for(let j=0;j<n;j++){
        for(const [shift,offset] of [[-.5,-14],[-.27,-14],[-.15,12],[.15,12],[.27,-14]]){
          const angle=tau*(j+shift)/n
          c.lineTo((r+offset)*cos(angle),(r+offset)*sin(angle))
        }
      }
      c.closePath()
      c.fillStyle=this.gradient(0,0,r,col+'D6',col+'65',col+'CC')
      c.fill();this.stroke(col,3)
      this.disk(0,0,r-40,ink)
      this.arc(0,0,r-40,0,tau,col,3)
      for(let k=0;k<n/4;k++){
        const b=tau*k/(n/4)
        this.line(0,0,(r-45)*cos(b),(r-45)*sin(b),col+'AA',r*.073)
      }
      this.hub(0,0,r*.17)
      this.point(0,42-r,white,11)
      c.restore()
    }
    gear(1155,298,32,t,this.gold)
    gear(1602,149,16,PI/16-2*t,mint)
    this.text(1155,846,this.n(t/tau,2)+' ×',this.gold,36)
    this.text(1602,846,this.n(2*t/tau,2)+' ×',mint,36)
  }
  loop(){
    const c=this.c,x=centre,y=498
    const square=ease(this.u,.06,.32)-ease(this.u,.38,.64)
    const wave=ease(this.u,.38,.64)-ease(this.u,.70,.95)
    // Polar radius stays strictly positive. Each ray cuts each boundary
    // once, so no point crosses the centre and no second hole can form.
    function at(a:number,scale:number):XY{
      const X=cos(a),Y=sin(a),p=2+13*square
      const r=scale*(286-18*square+wave*42*sin(3*a+.6))/Math.pow(Math.abs(X)**p+Math.abs(Y)**p,1/p)
      return [x+r*X*(1+.26*wave),y+r*Y]
    }
    const trace=(f:number)=>{
      for(let j=0;j<=192;j++){
        const p=at(tau*j/192,f)
        if(j===0)c.moveTo(...p);else c.lineTo(...p)
      }
      c.closePath()
    }
    c.beginPath();trace(1);trace(.72)
    c.fillStyle=this.gradient(x,y,310,this.gold+'B5',mint+'36',mint+'9C')
    c.fill('evenodd')
    c.beginPath();trace(1);this.stroke(this.gold,5)
    c.beginPath();trace(.72);this.stroke(mint,4)
    for(let i=0;i<48;i++){
      const a=i*tau/48
      this.line(...at(a,.72),...at(a,1),'#F1F6F35C',1.5)
      if(i%6===0)this.point(...at(a,.86),i===0?coral:white,7)
    }
    this.text(x,y,this.fr?'1 trou':'1 hole',white,39)
  }
  slope(){
    const detailed=this.wheel.turns===2
    const t=1+ease(this.u,.1,detailed?.55:.88)*3
    const x=(v:number)=>940+v*160,y=(v:number)=>767-v*53
    const c=this.c
    for(let i=0;i<=5;i++){
      this.line(x(i),y(0),x(i),y(10),'#6995A94F')
      this.line(x(0),y(i*2),x(5),y(i*2),'#6995A94F')
      this.text(x(i),y(0)+38,''+i,slate,25)
      if(i)this.text(x(0)-35,y(i*2),''+(2*i),slate,25)
    }
    this.line(x(0),y(0),x(0),y(10),slate)
    this.line(x(0),y(0),x(5),y(0),slate)
    this.text(x(5)+18,y(0)+74,'t (s)',white,27,'right')
    this.text(x(0),y(10)-46,'s (m)',white,27)
    const path=(end:number)=>{
      c.beginPath()
      for(let i=0;i<=96;i++){
        const f=end*i/96
        c.lineTo(x(f),y(.5*f*f))
      }
    }
    path(Math.sqrt(20));this.stroke('#778C9D',4)
    path(t);this.stroke(mint,6)
    const s=.5*t*t,X=x(t),Y=y(s)
    c.save();c.setLineDash([9,9])
    this.line(X,Y,X,y(0),slate)
    this.line(X,Y,x(0),Y,slate)
    c.restore()
    const a=Math.max(0,t-1.24,(s-.5)/t),b=Math.min(5,t+1.24,(s+10.4)/t)
    this.line(x(a),y(t*a-s),x(b),y(t*b-s),this.gold,5)
    if(detailed){
      c.save();c.globalAlpha=ease(this.u,.48,.67)
      this.line(X-160,Y+t*53,X,Y+t*53,white,3)
      this.line(X,Y+t*53,X,Y,white,3)
      this.text(X-80,Y+t*53+32,'1 s',white,27)
      this.text(X+20,Y+t*26.5,this.n(t)+' m',white,27,'left')
      c.restore()
    }
    this.point(X,Y)
    this.text(x(5),180,'v = '+this.n(t)+' m/s',this.gold,41,'right')
    this.text(x(0),842,'t = '+this.n(t)+' s     s = '+this.n(s,2)+' m',mint,29,'left')
  }
  area(){
    const R=this.wheel.radius,shrinking=this.wheel.turns===0
    const amount=ease(this.u,.1,.86)
    const dr=shrinking?1-.95*amount:amount
    const x=1194,y=459,r=254,thickness=r*dr/R
    this.disk(x,y,r,this.gradient(x,y,r,'#42898F8C','#0D253E'))
    this.ticks(x,y,r+34,60,5)
    this.arc(x,y,r,0,tau,mint,2.5)
    if(dr>0)this.arc(x,y,r+thickness/2,0,tau,this.gold,thickness)
    this.dimension(x,x+r,y,R+' cm',mint,false)
    this.point(x,y,mint,7)
    // Enlarged radial section. A fixed 1 cm scale makes the limiting
    // area quotient readable when the actual ring is subpixel.
    const X=1656,Y=y,reach=118,c=this.c
    for(const sign of [-1,1]){
      this.line(x+r*cos(.12),y+sign*r*sin(.12),X-35,Y+sign*115,slate+'8A',1.5)
    }
    c.save()
    this.disk(X,Y,reach,ink);c.clip()
    c.fillStyle='#1F505F';c.fillRect(X-reach,Y-reach,reach-48,2*reach)
    c.fillStyle=this.gold;c.fillRect(X-48,Y-reach,96*dr,2*reach)
    this.line(X-48,Y-reach,X-48,Y+reach,mint,3)
    c.restore()
    this.arc(X,Y,reach,0,tau,slate,2)
    this.text(X,Y+174,'+'+this.n(dr,2)+' cm',this.gold,30)
    const value=shrinking?PI*(2*R+dr):PI*dr*(2*R+dr)
    this.text(centre,823,(shrinking?'ΔA / Δr':'ΔA')+' ≈ '+this.n(value,2)+(shrinking?' cm':' cm²'),this.gold,40)
  }
  proof(){
    const c=this.c,x=centre,y=484,r=239,n=this.wheel.turns===2?32:16,half=PI/n
    const pitch=r*sin(half),top=r*cos(half)
    // Each half-circle opens like a fan. The two tips of neighbouring
    // chords meet exactly on the fan's curve. When their angle reaches
    // zero the curve becomes a line and the two rows slide together.
    const p=ease(this.u,.11,.55),insert=ease(this.u,.57,.81)
    const offset=84*ease(this.u,.04,.33)*(1-insert)-top/2*insert
    for(let j=0;j<n;j++){
      const front=j%2===0,sign=front?-1:1
      const row=Math.floor(j/2)-(n/2-1)/2
      const beta=half*(1-p),dir=2*beta*row
      const theta=sign*(PI/2-dir)
      const distance=beta<1e-6?0:pitch/Math.tan(beta)-top
      const X=x+(beta<1e-6?2*pitch*row:distance*sin(dir))+sign*p*pitch/2
      const Y=y+sign*(offset-distance*(1-cos(dir)))
      c.beginPath();c.moveTo(X,Y);c.arc(X,Y,r,theta-half,theta+half);c.closePath()
      const col=front?mint:this.gold
      c.fillStyle=this.gradient(X,Y,r,col,col+'C2',col+'72')
      c.fill();this.stroke(ink,2.8)
      this.arc(X,Y,r,theta-half,theta+half,col,4)
    }
    const R=this.wheel.radius
    if(this.u<.25){
      c.save();c.globalAlpha=1-ease(this.u,.08,.25)
      this.text(x,816,'r = '+R+' cm',white,32)
      c.restore()
    }
    if(this.u>.72){
      c.save();c.globalAlpha=ease(this.u,.72,.86)
      this.dimension(x-n/2*pitch,x+n/2*pitch,y+192,'≈ πr',this.gold)
      this.text(x+448,y,'≈ r',mint,30)
      this.line(x+399,y-top/2,x+399,y+top/2,mint)
      for(const Y of [y-top/2,y+top/2])this.line(x+391,Y,x+407,Y,mint)
      this.text(x,817,'πr² ≈ '+this.n(PI*R*R)+' cm²',white,36)
      c.restore()
    }
  }
  scatter(){
    const c=this.c,target=distanceCm(this.wheel.radius,1),middle=Math.round(10*target)/10
    const offsets=[-.5,.5,-.2,.4,-.2]
    // An optional reproducible ordering, shared by desktop and mobile.
    let seed=this.wheel.seed??1
    if(seed!==1)for(let i=offsets.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const j=seed%(i+1),tmp=offsets[i]
      offsets[i]=offsets[j];offsets[j]=tmp
    }
    const biased=this.wheel.turns===2
    const shift=biased?.5*ease(this.u,.56,.85):0
    const x=centre,y=biased?560:476
    const value=(delta:number)=>y-delta*(biased?275:382)
    this.line(852,y,1758,y,'#598797',2)
    offsets.forEach((delta,i)=>{
      const X=x+(i-2)*188,t=biased?1:ease(this.u,.03+i*.11,.20+i*.11)
      this.line(X,value(.63),X,value(-.63),'#A7CCDE33',2)
      this.text(X,780,String(i+1),slate,27)
      if(!t)return
      const Y=value(delta*t+shift),color=delta>0?mint:this.gold
      this.line(X,value(shift),X,Y,color,4)
      this.point(X,Y,color,12)
      c.save();c.globalAlpha=t
      this.text(X,Y-Math.sign(delta)*49,this.n(middle+delta+shift),white,31)
      c.restore()
    })
    const sweep=biased?1:ease(this.u,.65,.86)
    if(sweep>0){
      const mean=middle+offsets.reduce((a,b)=>a+b)/offsets.length
      this.line(851,value(shift),851+908*sweep,value(shift),coral,4)
      c.save();c.globalAlpha=sweep
      this.text(centre,172,(this.fr?'Moyenne':'Mean')+'  '+this.n(mean+shift)+' cm',coral,42)
      if(shift>0)this.text(x,846,'+'+this.n(shift,2)+' cm',this.gold,32)
      c.restore()
    }
  }
  spin(){
    const c=this.c,x=centre,y=519,r=278
    // Sector centres, rather than borders, start directly under the pin.
    const a=this.wheel.turns*tau*(1-(1-clamp((this.u-.08)/.78))**2.5)
    this.ticks(x,y,r+25,64,8)
    for(let i=0;i<8;i++){
      const b=a+i*PI/4-PI/2
      const color=i===1||i===5?mint:this.gold
      c.beginPath();c.moveTo(x,y);c.arc(x,y,r,b-PI/8,b+PI/8);c.closePath()
      c.fillStyle=this.gradient(x+r*cos(b),y+r*sin(b),r,color,color+'D0',color+'80')
      c.fill();this.stroke(ink,5)
      const X=x+r*.76*cos(b),Y=y+r*.76*sin(b)
      this.text(X,Y,String(i+1),ink,34)
    }
    this.arc(x,y,r+6,0,tau,'#89AABC',3)
    this.hub(x,y,44)
    const tip=y-r+37
    c.beginPath();c.moveTo(x,tip);c.lineTo(x-26,tip-81);c.lineTo(x+26,tip-81);c.closePath()
    c.fillStyle=white;c.fill();this.stroke(ink,4)
    this.disk(x,tip-63,8,coral)
    if(this.u>.86)this.arc(x,y,r+12,-PI/2-.3,-PI/2+.3,white,6)
  }
}

export function drawWheel(ctx:Context,w:number,h:number,wheel:Wheel,time:number,duration:number,locale:'en'|'fr'){
  const u=clamp((time+(wheel.start??0))/(wheel.span??duration))
  const plate=new Plate(ctx,wheel,u,locale==='fr')
  ctx.save()
  try {
    plate.background(w,h)
    plate[wheel.view]()
  } finally {ctx.restore()}
}
