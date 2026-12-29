import { humanPose } from '../stage3d/human.ts'
import { cast, slots } from '../stage3d/characterDirection.ts'
import { smooth, sin, cos } from '../stage3d/geometry.ts'
import type {Stage} from '../stage3d/validateStage.ts'
import { drawPerson } from './castArt.ts'
import { dot, ellipse, line, ramp, type Pen } from './diagrams/ink.ts'

const skies={
  day:['#A6DAD8','#FFF4D8','#FFE09A','#FFF9E9','#91C5AB','#3D8A78','#256B62','#F5E4BE'],
  sunset:['#FFB485','#FFE4B6','#FFEA94','#FFEAC5','#D99776','#9A6B63','#514B5C','#F4C195'],
  dusk:['#7D84BC','#FEB5A6','#FFCA9D','#FFC8B5','#9B87AC','#57678D','#394676','#D3B8B8'],
  night:['#192752','#3E6683','#FFF2BE','#AFC0CE','#385279','#233755','#162B49','#708999']
}
function landscape(c:Pen,w:number,h:number,s:Stage,t:number,drift:number,floor:number){
  const [top,base,sun,cloud,hill,leaf,pine,ground]=skies[s.palette??'day']
  const dim=s.palette==='night',size=Math.min(w,h)
  // The path follows the framing. Wide shots in a tall frame otherwise
  // place the actors against the hillside, above the actual ground.
  const horizon=Math.min(h*.83,floor-size*.104)
  c.fillStyle=ramp(c.createLinearGradient(0,0,0,horizon),top,base)
  c.fillRect(0,0,w,h)
  if(dim){
    for(let i=0;i<38;i++){
      const x=w*(.5+.49*sin(i*1.82)),y=h*(.31+.3*cos(i*2.37))
      dot(c,x,y,size*(.0014+.00072*sin(t*1.6+i)),sun)
    }
  }
  const x=w*.797+drift*.17,y=h*.19
  dot(c,x,y,size*.106,sun+'59')
  dot(c,x,y,size*.087,sun)
  // Broad cloud banks glide behind the trees. They are independent of the
  // illustration clock's frame rate and never reset when paused.
  for(let i=0;i<5;i++){
    const u=w*[.06,.21,.83,.97,.59][i]+size*.03*sin(t*.22+i)+drift*.25
    const v=h*[.23,.132,.325,.245,.086][i],r=size*[.057,.033,.041,.09,.022][i]
    c.save()
    c.globalAlpha=dim?.13:.77
    c.beginPath();c.moveTo(u-2*r,v)
    c.bezierCurveTo(u-2*r,v-r*.6,u-r*1.1,v-r*.63,u-r*.91,v-r*.4)
    c.bezierCurveTo(u-r*.65,v-1.56*r,u+.8*r,v-1.43*r,u+.8*r,v-r*.56)
    c.bezierCurveTo(u+1.27*r,v-.85*r,u+1.89*r,v-.31*r,u+1.92*r,v)
    c.fillStyle=cloud;c.fill()
    c.restore()
  }
  for(let j=0;j<3;j++){
    c.beginPath();c.moveTo(0,h)
    for(let k=-1;k<=33;k++){
      const f=k/32
      c.lineTo(w*f,horizon+size*(-.28+j*.107+.078*sin(f*6+j+drift/w)+.04*cos(f*11+j)))
    }
    c.lineTo(w,h);c.fillStyle=[hill,leaf,pine][j];c.fill()
  }
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const a=(side===1?1:0)*w-side*size*(.02+.079*i)+drift
      const bottom=horizon+size*.02, r=size*[.22,.101,.092,.047][i]
      const peak=bottom-size*(.23+.15*cos(i*.96))+side*.04*size
      ellipse(c,a,peak,r*.73,r*1.42,i===0?leaf:pine)
      line(c,a,bottom,a,peak-.4*r,Math.max(.01*size,r*.075),pine)
      line(c,a,peak+r*.53,a-side*r*.38,peak+.02*r,r*.053,pine)
      if(i===0){
        line(c,a,peak-.06*r,a+side*.32*r,peak-.48*r,r*.044,pine)
        for(let j=0;j<10;j++){
          ellipse(c,a+sin(j*2.81)*r*.47,peak-r*(.84+.28*cos(j*1.3)),r*.054,r*.104,hill,j*.72)
        }
      }
    }
  }
  c.fillStyle=ground
  c.beginPath();c.moveTo(0,h);c.lineTo(0,horizon)
  c.quadraticCurveTo(w*.5,horizon-size*.07,w,horizon);c.lineTo(w,h);c.fill()
  for(let i=0;i<15;i++){
    const x=w*(.5+sin(i*3.4)*.47)+drift*.8,y=horizon+(h-horizon)*(.56+.41*cos(i*2.63))
    ellipse(c,x,y,size*(.012+.01*cos(i*3)),size*.0023,pine+'20')
  }
  for(const dir of [-1,1]){
    const x=dir<0?0:w
    for(let j=0;j<14;j++){
      const r=size*(.035+.047*(1-j/14)),a=x-dir*j*size*.014
      const rot=-dir*(j*.24+.4)
      ellipse(c,a,h*.86+r*.8+size*.009*j,r*.33,r*1.21,j%2?leaf:pine,rot)
      if(j%4===0)dot(c,a,h*.868+r*.32+size*.009*j,r*.118,sun)
    }
  }
}

// Orthographic stage for the illustrated cast. Use the same skeletal clock
// and voice curve as 3D, then draw smooth garment outlines instead of meshes.
export function drawCast(ctx:Pen,w:number,h:number,stage:Stage,time:number,duration:number){
  if(!(w>0&&h>0))return
  const t=Math.min(Math.max(0,time),duration)
  const s:Stage={...stage,setting:'studio'}
  const actors=slots.filter(id=>cast(s,id)==='maya'||cast(s,id)==='leo')
  const solo=actors.length===1
  const close=actors.find(id=>stage.camera===id)
  const wide=stage.camera==='wide'
  const poses=actors.map(id=>({id,p:humanPose(s,id,t,duration)}))
  const move=smooth(t/Math.max(.001,duration))-.5
  const zoom=stage.move==='dolly'?.94+.12*move:stage.move==='pull'?.94-.12*move:1
  const drift=stage.move==='track'?move*.09:stage.move==='orbit'?.09*sin(move*2.1):0
  const walk=actors.some(id=>s[id]==='walk')
  const facing=!solo&&s.pip==='point'&&s.nori==='point'
  const span=solo?walk?256:232:walk?506:332
  const spread=close&&(s[close]==='point'||s[close]==='cheer')
  const closeSpan=spread?184:close&&s[close]==='wave'?160:146
  const scale=zoom*(close?Math.min(w/closeSpan,h/162):Math.min(w/span,h/(wide?403:337)))
  const ground=close
    ? Math.min(h*.5+194*scale,spread?h*.12+255*scale:h*.16+260*scale)
    : Math.min(h*.898,h*.5+scale*138)
  ctx.save()
  try{
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
    ctx.lineCap='round'
    ctx.lineJoin='round'
    landscape(ctx,w,h,s,t,drift*w,ground)
    for(const {id,p} of poses){
      if(close&&id!==close)continue
      const base=100*p.base.p[0],z=p.base.p[2]
      const shift=close&&s[id]==='point'?27*p.g:close&&s[id]==='wave'?-8*p.g:0
      const x=close?-shift:base-drift*64-(facing?30*p.g:0)
      ctx.save()
      ctx.translate(w*.5+x*scale,ground+(close?0:z*13*scale))
      const actorScale=scale*(close?1:1+z*.106)
      ctx.scale(actorScale,actorScale)
      drawPerson(ctx,s,id,p)
      ctx.restore()
    }
  }finally{ctx.restore()}
}
