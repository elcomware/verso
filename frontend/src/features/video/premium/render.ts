import type {Stage} from '../stage3d/validateStage'
import {characterAt} from '../characters/wardrobe'
import {headMap,drawHead} from './face'
import {loadSet,loadBackdrop} from './materials'
import {clothes,lowerBody,torso} from './body'
import {book,pen,grips} from './props'
import {drawCosmos} from './cosmos'
import {mix,play,ramp} from './motion'
import {oval,type Pen} from './surface'

type Costume={head:HTMLCanvasElement;hands?:HTMLCanvasElement}&ReturnType<typeof clothes>
const wardrobe=new Map<string,Costume>()
export async function renderPremium(c:Pen,w:number,h:number,stage:Stage,time:number,duration:number,portrait=false,detail=1,cpuPreview=false){
  const actor=characterAt(stage,'pip'),id=actor?.look.edition
  if(!actor||!w||!h)return
  if(stage.castStyle==='body'){
    const {renderBody}=await import('../native/render')
    const room=!portrait&&stage.backdrop&&stage.backdrop!=='plain'?await loadBackdrop(stage.backdrop):undefined
    return renderBody(c,w,h,stage,actor,time,duration,portrait,detail,cpuPreview,room)
  }
  if(!id)return
  const {body,grip,room}=await loadSet(id)
  const key=JSON.stringify([actor.skin,actor.outfit,{...actor.look,name:''}])
  let parts=wardrobe.get(key)
  if(!parts){
    parts={head:headMap(body,actor),hands:grip&&grips(grip,actor),...clothes(body,actor)}
    if(wardrobe.size>=2)wardrobe.delete(wardrobe.keys().next().value!)
    wardrobe.set(key,parts)
  }
  const p=play(stage,time,duration),f=p.f
  const push=stage.move==='dolly'?ramp(f,.025,.81):stage.move==='pull'?1-ramp(f,.12,.93):.63
  const showing=Number(p.show)*ramp(f,.14,.52)*ramp(1-f,0,.23)
  const wide=stage.camera==='wide',close=stage.camera==='pip'
  // Leave space above the head and below the shoes even at the end of a dolly.
  const height=wide?(portrait?2180:mix(2390,2055,push)):close?(portrait?514:mix(848,715,push)):mix(1220,918,push)
  const span=wide?970:close&&portrait?402:765
  const scale=Math.min(h/height,w/(span+(portrait?0:showing*408)))
  const offset=portrait?0:Math.min(258,w/scale*.182)*showing
  const x=w*.5+(offset-423)*scale,y=wide?(h-1950*scale)*.49:(h-height*scale)*.15+17*scale
  c.save()
  c.clearRect(0,0,w,h)
  if(!portrait){
    const zoom=Math.max(w/room.width,h/room.height)*(wide?1.01+push*.065:1.18+push*.11)
    const rw=room.width*zoom,rh=room.height*zoom
    c.drawImage(room,(w-rw)*(.53-.095*showing),(h-rh)*(wide?.5:.22),rw,rh)
    const g=c.createRadialGradient(w*.5,h*.4,h*.27,w*.5,h*.4,Math.hypot(w,h)*.6)
    g.addColorStop(0,'#180c0600');g.addColorStop(1,'#16091280')
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }
  c.translate(x,y);c.scale(scale,scale)
  c.lineJoin='round';c.lineCap='round'
  if(wide||y+980*scale<h){
    for(let i=0;i<23;i++)oval(c,401,1913,197+6*i,20+1.4*i,'#1209040a')
    lowerBody(c,parts.legs,actor,p)
  }
  c.translate(p.sway,910-p.shoulders);c.rotate(p.lean);c.translate(0,-910)
  torso(c,parts,actor,p)
  drawHead(c,parts.head,actor,p)
  const [sx,sy]=id==='ada'?pen(c,actor,p,parts.fabric):book(c,actor,p,parts.fabric,parts.hands!)
  if(p.show){
    // Falloff stays attached to the light source through camera changes.
    c.save()
    c.globalCompositeOperation='screen'
    const glow=c.createRadialGradient(sx,sy,6,sx,sy,id==='ada'?174:328)
    glow.addColorStop(0,id==='ada'?'#48ffc0b0':'#ffbd56df')
    glow.addColorStop(.46,id==='ada'?'#23dd9a37':'#ffb04c4b')
    glow.addColorStop(1,'#ffae3200')
    c.globalAlpha=ramp(p.actionF,.19,.34)*ramp(1-p.actionF,.155,.38)*(.84+.12*Math.sin(10*time))
    c.fillStyle=glow;c.fillRect(sx-340,sy-340,680,680)
    c.restore()
    const size=wide?259:close?178:221
    drawCosmos(c,id,time,duration,sx,sy,portrait?115:-72,wide?510:close?317:351,portrait?120:size)
  }
  c.restore()
}
