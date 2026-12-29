import { abs,bound,cos,project,rand,sin,tau,type Camera,type Lights,type V,type World } from './geometry'
import type {Stage} from './validateStage'
type Context=CanvasRenderingContext2D
type Palette={sky:string[];sea:string[];key:V;ambient:V;mist:V}
const tones:Record<NonNullable<Stage['palette']>,Palette>={
  day:{sky:['#307dba','#72ccec','#ffe0b1'],sea:['#57a1ae','#185577','#0d2f45'],key:[1.05,.94,.82],ambient:[.88,1,1.15],mist:[.82,.92,.95]},
  sunset:{sky:['#375c99','#ec8a75','#ffd990'],sea:['#de916e','#395274','#112f4c'],key:[1.3,.88,.57],ambient:[.95,.89,1.1],mist:[1,.75,.53]},
  dusk:{sky:['#1b315e','#9966a0','#ffa177'],sea:['#a37887','#2c4272','#101938'],key:[1.08,.7,.57],ambient:[.79,.83,1.14],mist:[.75,.5,.57]},
  night:{sky:['#060f2d','#18315b','#4876a4'],sea:['#3b668f','#152a4c','#08152f'],key:[.63,.76,1.03],ambient:[.65,.76,1.08],mist:[.23,.4,.62]},
}
function glow(ctx:Context,x:number,y:number,r:number,col:string,a:number){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,col);g.addColorStop(.37,col+'85');g.addColorStop(1,col+'00')
  ctx.fillStyle=g;ctx.globalAlpha=bound(a);ctx.fillRect(x-r,y-r,r*2,r*2);ctx.globalAlpha=1
}
export function sky(ctx:Context,w:number,h:number,s:Stage,t:number,c:Camera,power:number):Lights{
  const palette=s.palette??'day',night=palette==='night',coast=s.setting==='coast'
  const style=tones[palette]
  const y0=h*(.5+c.zoom*c.front[1]/c.up[1]),pan=Math.atan2(c.front[0],-c.front[2])*h*c.zoom
  const wind=(s.wind??.25)+.045
  function gradient(a:number,b:number,cols:string[]){
    const g=ctx.createLinearGradient(0,a,0,b)
    g.addColorStop(0,cols[0]);g.addColorStop(.67,cols[1]);g.addColorStop(1,cols[2])
    return g
  }
  ctx.fillStyle=gradient(y0-.67*h,y0,style.sky)
  ctx.fillRect(0,0,w,h)
  if(night||palette==='dusk'){
    for(let i=0;i<180;i++){
      const x=(rand(i)*w-pan+w*3)%w,y=rand(500+i)*y0
      if(y<0||y>h)continue
      ctx.fillStyle='rgba(255,246,222,'+(.43+.27*cos(t+i))+')'
      ctx.fillRect(x,y,h*.0018,h*.0018)
    }
  }
  const sx=w*.276-pan*.64,sy=y0-h*(night?.242:palette==='day'?.212:palette==='dusk'?.008:.084)
  glow(ctx,sx,sy,h*.282,night?'#aeccec':'#ffb15d',.78)
  ctx.beginPath();ctx.arc(sx,sy,h*(night?.038:.068),0,tau)
  ctx.fillStyle=night?'#f4f5ff':'#fff1bf';ctx.fill()
  for(let i=0;i<17;i++){
    const x=((rand(i)*1.65*w-pan*.79+wind*t*13+4.95*w)%(w*1.65))-.29*w
    const y=y0-h*(.056+rand(231+i)*.411),rx=h*(.088+rand(i+22)*.102)
    ctx.fillStyle=night?'#223358':palette==='day'?'#fff5de':'#ffd3b1'
    ctx.globalAlpha=.09+rand(i+42)*.14
    ctx.beginPath()
    for(let j=-2;j<=2;j++)ctx.ellipse(x+j*rx*.381,y,rx*.52,rx*(.077+rand(i*6+j)*.088),0,0,tau)
    ctx.fill();ctx.globalAlpha=1
  }
  for(let j=0;j<2;j++){
    ctx.beginPath();ctx.moveTo(0,y0)
    for(let i=0;i<=100;i++){
      const x=i*w/100,a=(x+pan)/h
      const d=(.051+.039*cos(a*12+j)+.031*sin(a*27)+.007*cos(a*73)+.004*sin(a*184))
      ctx.lineTo(x,y0-h*Math.max(0,d)*(.78-j*.25)+j*.019*h)
    }
    ctx.lineTo(w,y0+h*.028);ctx.lineTo(0,y0+h*.028);ctx.closePath()
    ctx.fillStyle=j?style.sea[1]:'#595b83';ctx.globalAlpha=.32+j*.38;ctx.fill()
  }
  ctx.globalAlpha=1
  if(y0<h){
    ctx.fillStyle=gradient(y0,y0+h*.61,style.sea);ctx.fillRect(0,y0,w,h-y0)
    for(let i=0;i<350;i++){
      const u=rand(i*4+88),v=u*u
      const x=(((rand(i)*w-.5*pan+wind*19*sin(i+t)+3*w)%w)+w)%w
      const y=y0+(h-y0)*v
      const light=abs(x-sx)<h*(.021+.172*v)
      ctx.fillStyle=light?'#fff0bd':(i%2?'#99e0da':'#0d294b')
      ctx.globalAlpha=(.154+.132*sin(i+t*1.34))*(light?2.3:1)
      ctx.fillRect(x,y,h*(.005+v*.078)*(.62+.49*cos(t+i)),Math.max(.65,h*.004*v))
    }
    ctx.globalAlpha=1
  }
  if(y0>0&&!night){
    ctx.strokeStyle='#34385a';ctx.lineWidth=h*.0019
    for(let j=0;j<5;j++){
      const x=w*.78+h*.038*j-pan*.84+t*h*.023,y=y0-h*(.122+.032*sin(t*.93+j)+.023*j)
      const r=h*.013,a=r*sin(t*4.8+j)
      ctx.beginPath();ctx.moveTo(x-r,y-a);ctx.quadraticCurveTo(x-r*.5,y-r*.42,x,y);ctx.quadraticCurveTo(x+r*.5,y-r*.42,x+r,y-a);ctx.stroke()
    }
  }
  const lamp:V=coast?[0,7.472,.37]:[0,s.setting==='lantern'?2.318:2.151,-.52]
  return {sun:style.key,sky:style.ambient,mist:style.mist,lamp,power:power*.95}
}
export function finish(ctx:Context,w:number,h:number,s:Stage,t:number,c:Camera,world:World,l:Lights){
  ctx.save()
  ctx.globalCompositeOperation='screen'
  if(l.power>.1&&(s.setting==='coast'||s.camera==='lantern'||s.setting==='deck')){
    const {x,y}=project(c,w,h,l.lamp)
    const angle=t*1.072+.37,dx=w*1.17*cos(angle),dy=h*.068*sin(angle)
    const intensity=abs(cos(angle))
    if(intensity>.1){
      const g=ctx.createLinearGradient(x,y,x+dx,y+dy)
      g.addColorStop(0,'#fff5ab');g.addColorStop(1,'#ffcc6600')
      ctx.fillStyle=g;ctx.globalAlpha=bound(l.power*intensity*.48)
      ctx.beginPath();ctx.moveTo(x,y-.018*h);ctx.lineTo(x+dx,y+dy-.21*h);ctx.lineTo(x+dx,y+dy+.21*h);ctx.lineTo(x,y+.018*h);ctx.fill()
    }
  }
  for(const {p,r,color,alpha} of world.flares){
    const {x,y,z,f}=project(c,w,h,p)
    if(z<.3||x<-.25*w||x>w*1.25||y<-.25*h||y>h*1.25)continue
    glow(ctx,x,y,r*f,color,alpha)
  }
  ctx.restore()
  const g=ctx.createRadialGradient(w*.5,h*.46,h*.23,w*.5,h*.46,Math.hypot(w,h)*.551)
  g.addColorStop(0,'#10172900');g.addColorStop(.66,'#12152a0c');g.addColorStop(1,'#0d142752')
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
}
