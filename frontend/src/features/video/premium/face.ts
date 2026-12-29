import type { Character } from '../characters/parts'
import {cutout} from './materials'
import {clamp,ramp,type Pose} from './motion'
import {surface,gradient,oval,path,raster,type Pen} from './surface'

// Front-view texture seams run behind the ears and under the jaw.
// Coordinates in this file are double the rig's physical units.
const adaOutline='M102 321 Q36 327 64 250 Q39 211 112 175 Q86 177 78 139 Q119 198 206 78 Q238 75 282 76 Q333 34 388 98 Q468 51 539 203 Q590 258 526 377 Q524 448 489 480 Q505 523 481 536 Q456 544 458 488 L437 541 Q425 572 330 630 Q274 656 241 621 L179 550 Q130 536 160 489 L150 407 Q70 378 102 321'
const eliOutline='M79 382 Q25 296 80 215 Q64 179 124 154 Q100 106 175 97 Q235 10 355 65 Q396 71 415 117 Q504 110 514 218 L495 369 C560 369 501 541 456 521 C449 603 388 646 325 686 Q274 705 223 681 Q126 619 120 527 C63 522 29 391 79 382'

export function headMap(img:HTMLImageElement,actor:Character){
  const ada=actor.look.edition==='ada'
  const map=cutout(img,actor,ada?adaOutline:eliOutline,'head',640,720,880,72,2)
  if(actor.look.hair==='curls'){
    const c=map.getContext('2d')!
    // Nested curls along the crown, with a shorter second row at the temples.
    // The same lock geometry and shading is used when scrubbing or replaying.
    const [base,mid,glow]={
      ink:['#100d11','#272328','#60524c'],chestnut:['#26120d','#542e22','#976345'],
      honey:['#50311e','#956540','#d8a36d'],silver:['#403e42','#88858a','#ccc9c7'],
    }[actor.look.hairColor]
    const {sin,cos}=Math
    function curl(x:number,y:number,r:number,i:number){
      c.save();c.translate(x,y);c.rotate(.95*sin(i*3.7)-.4)
      c.scale(r,r*(.86+.11*sin(i)))
      c.lineCap='round'
      const body=c.createRadialGradient(-.26,-.4,.12,0,0,1.22)
      body.addColorStop(0,mid);body.addColorStop(.64,mid);body.addColorStop(1,base)
      oval(c,0,0,1.01,1.03,body)
      if(ada){c.lineWidth=.025;c.strokeStyle=base;c.stroke()}
      for(let j=0;j<3;j++){
        c.rotate(1.92+.17*cos(i+j))
        const d='M-.87 .35 C-1.27 -.8 -.36 -1.37 .39 -.88 Q1.08 -.59 .75 .25 C.68 -.26 .13 -.61 -.33 -.31 Q-.75 -.08 -.87 .35'
        path(c,d,gradient(c,-.85,-.27,1.77,.24,base,mid,glow,mid,base))
        c.save();c.clip(new Path2D(d))
        for(let n=0;n<16;n++){
          c.strokeStyle=n%4===0?glow+'57':base+'49'
          c.lineWidth=ada?.022:.013
          const v=n/17
          c.stroke(new Path2D('M-.87 .3 C'+(-1.38+.74*v)+' '+(-.96+.82*v)+' .44 '+(-1.89+1.03*v)+' .81 .2'))
        }
        c.restore()
      }
      c.restore()
    }
    for(let i=0;i<65;i++){
      const row=Math.floor(i/22)
      const a=(i%22)/21*Math.PI+.026*sin(i*17)
      const x=286-(194-39*row)*cos(a)+9*sin(i*12)
      const y=226-(141-34*row)*sin(a)+10*cos(i*8)+
        (ada?24*sin(a*2):9*sin(a*3))-(row===2?8:0)
      const r=(ada?52:46)+10*cos(i*7.9)+5*sin(i*3.3)
      curl(x,y,r,i)
    }
  }
  return map
}
const texture=()=>surface(640,720,true)
let uv:Pen|undefined
const meshes=new Map<number,ReturnType<typeof raster>>()

function eye(c:Pen,actor:Character,p:Pose,right:boolean){
  const ada=p.ada
  const x=ada?(right?363:203):(right?365:195),y=ada?(right?391:399):(right?386:390)
  c.save();c.translate(x,y)
  c.rotate(ada?(right?-.15:.15):(right?-.076:.062))
  if(!right)c.scale(-1,1)
  const original=actor.look.eyes===(ada?'almond':'round')
  if(original)c.globalAlpha=ramp(Math.abs(p.gazeX)+Math.abs(p.gazeY)+p.blink*110,.65,3.5)
  const b=p.blink,open=1-b,depth=actor.look.eyes==='wide'?1.15:actor.look.eyes==='round'?1:.87
  const h=21*depth*open,y0=14*b+1.4*p.gazeY*open
  const line='M-40 8 Q-27 '+(y0-1.49*h)+' 11 '+(y0-h)+' Q31 '+(y0-h*.8)+' 42 0'
  const clip=line+' Q15 '+(14+open*12)+' 0 '+(14+h*.19)+' Q-27 '+(14+h*.15)+' -40 8Z'
  const skin=actor.skin==='warm'?['#a26244','#c9825f']:actor.skin==='deep'?['#633825','#884a37']:['#cb8763','#edaf85']
  if(b>.02||p.gazeY>.55){
    path(c,'M-41 8 Q-28 -36 15 -25 Q35 -19 45 -6 Q19 33 -41 8',gradient(c,0,-21,0,42,skin[0],skin[1],skin[0]))
  }
  c.save();c.clip(new Path2D(clip))
  c.fillStyle=gradient(c,0,-21,0,40,'#695142',ada?'#fffbf1':'#dcc9b1','#fef3df')
  c.fillRect(-44,-33,92,70)
  const dx=(right?1:-1)*p.gazeX*1.6+(ada?-2:-3),dy=p.gazeY*1.72-2
  oval(c,dx,dy,19,20,gradient(c,dx,-15,0,33,'#160f0d','#3b2117','#995d2b'))
  c.lineWidth=2.6;c.strokeStyle='#2d160d';c.stroke()
  oval(c,dx,dy-3,11.9,12,'#150d0b')
  oval(c,dx+(right?-7:7),dy-8,4.2,4.2,'#fffef6')
  oval(c,dx+(right?6:-6),dy+4,1.65,1.65,'#ffebca')
  c.restore()
  c.strokeStyle=ada?'#231011':'#4f2e21';c.lineWidth=ada?5:3.6;c.stroke(new Path2D(line))
  if(ada)path(c,'M24 '+(y0-h*.85)+' Q37 -4 53 -14 L42 1 Z','#200f0f')
  c.restore()
}

function lips(c:Pen,actor:Character,p:Pose){
  const ada=p.ada,style=actor.look.mouth
  const energy=clamp(p.jaw+(style==='teeth'?.31:0))
  if(energy<.025&&style==='smile')return
  const gap=energy*(ada?30:34),round=p.round
  c.save()
  c.translate(ada?289:284,ada?547:565)
  c.rotate(-.045)
  c.globalAlpha=style==='smile'?ramp(energy,.02,.27):1
  const side=style==='calm'?-.9:-9+7*round
  const w=(ada?66:83)*(1-.24*round)
  const top=-4-energy*6
  const edge='M'+(-w)+' '+side+' Q0 '+(top*2)+' '+w+' '+side
  const opening=edge+' Q0 '+(gap*2+7)+' '+(-w)+' '+side+'Z'
  const base=actor.skin==='deep'?'#6f3532':ada?'#9c4c3d':'#bc6d54'
  const glow=actor.skin==='deep'?'#ab645b':ada?'#bd6553':'#e59c84'
  const border=ada?'#622e26':'#914b32'
  path(c,edge+' C32 '+(top-1)+' 21 '+(top-20)+' 0 '+(top-9)+' C-25 '+(top-20)+' -33 '+top+' '+(-w)+' '+side,gradient(c,0,-22,0,20,ada?base:'#c08161',border))
  path(c,'M'+(-w)+' '+side+' Q0 '+(gap*2+7)+' '+w+' '+side+' C40 '+(gap+8)+' 40 '+(gap+30)+' 0 '+(gap+29)+' Q-34 '+(gap+30)+' '+(-w)+' '+side,gradient(c,0,gap,0,32,base,glow,ada?base:'#cf9071'),ada?border:base,1.4)
  c.save();c.clip(new Path2D(opening))
  c.fillStyle=gradient(c,0,-6,0,50,'#241011','#4a1517','#782e2a')
  c.fillRect(-100,-26,200,100)
  oval(c,1,gap+5,35,13,'#be6661')
  if(energy>.04){
    const baseY=Math.min(11,energy*20)-1-8*round
    path(c,'M-63 -24 H63 L56 '+(baseY-9)+' Q0 '+(baseY+8)+' -56 '+(baseY-9)+'Z',gradient(c,-52,0,104,0,'#9a6655','#f5e4cb','#fff8e9','#fff1dc','#995941'))
    c.strokeStyle='#6a352631';c.lineWidth=1
    for(let x=-41;x<50;x+=20)c.stroke(new Path2D('M'+x+' -6v16'))
  }
  c.restore()
  c.strokeStyle='#3b1415';c.lineWidth=1.65;c.stroke(new Path2D(opening))
  oval(c,-4,gap+16,13,1.2,'#ffead370')
  c.restore()
}

// A rounded skull, brow ridge, nose and hinged mandible. Vertex positions
// are evaluated from rest each frame. Glasses move with the bridge, while
// the eyelids and irises have independent tracks in face space.
export function drawHead(c:Pen,map:HTMLCanvasElement,actor:Character,p:Pose){
  const tex=uv??=texture()
  // Face detail follows the number of physical pixels on the monitor.
  // Export retains full density, even on a device using reduced playback.
  const scale=Math.abs(c.getTransform().a)
  const density=scale<.32?.25:scale<.71?.5:1
  let draw=meshes.get(density)
  if(!draw){draw=raster(640*density,760*density);meshes.set(density,draw)}
  tex.clearRect(0,0,640,720);tex.drawImage(map,0,0)
  eye(tex,actor,p,false);eye(tex,actor,p,true);lips(tex,actor,p)
  const src=tex.getImageData(0,0,640,720)
  const {sin,cos,exp}=Math,{pitch,yaw,roll,ada}=p
  const sx=sin(pitch),cx=cos(pitch),sy=sin(yaw),cy=cos(yaw)
  const sz=sin(roll),cz=cos(roll)
  const nose=actor.look.nose,bridge=nose==='broad'?1.28:nose==='long'?1.06:.94
  const cheeks=ada?296:286
  const brow=actor.look.brows
  const output=draw(src,density===1?56:36,density===1?62:40,(u,v)=>{
    let x=u*640-cheeks,y=v*720-380
    const browRegion=Math.exp(-(((y+(ada?36:66))/26)**2)) * ramp(Math.abs(x),15,56)*ramp(192-Math.abs(x),0,48)
    y-=browRegion*(p.brow*2+(brow==='straight'?-.12*(Math.abs(x)-82):brow==='arched'?10-((Math.abs(x)-110)**2)*.004:3))
    const barrel=exp(-((x/52)**2+((y-84)/56)**2))
    x*=1+(bridge-1)*barrel
    y+=barrel*(nose==='long'?5:-3)
    const chin=ramp(y,172,252)
    y+=chin*p.jaw*15
    const z=222*Math.sqrt(Math.max(.045,1-(x/247)**2-((y+15)/358)**2))+barrel*53-chin*p.jaw*12
    const dx=x*cy+z*sy,dz=z*cy-x*sy,dy=y*cx+dz*sx
    const light=1+.095*sy*(x/235)-.05*sx+(p.show?.08:0)*p.draw*clamp(-x/240+.15)
    return {x:(cheeks+dx*cz-dy*sz)*density,y:(380+dy*cz+dx*sz)*density,z:dz*cx-y*sx,u:u*640,v:v*720,light}
  })
  c.drawImage(output,280,22,320,380)
}
