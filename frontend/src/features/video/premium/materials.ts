import type { Character } from '../characters/parts'
import {surface, type Pen} from './surface'
import type { Edition } from './motion'

const sources={
  ada:new URL('../../../../../assets/builtin/animations/2d/art/ada.webp',import.meta.url).href,
  eli:new URL('../../../../../assets/builtin/animations/2d/art/eli.webp',import.meta.url).href,
  grip:new URL('../../../../../assets/builtin/animations/2d/art/grip.webp',import.meta.url).href,
  adaRoom:new URL('../../../../../assets/builtin/animations/2d/art/ada-room.webp',import.meta.url).href,
  eliRoom:new URL('../../../../../assets/builtin/animations/2d/art/eli-room.webp',import.meta.url).href,
}
const images=new Map<string,Promise<HTMLImageElement>>()
function load(url:string){
  const prior=images.get(url)
  if(prior)return prior
  const img=new Image()
  img.src=url
  const pending=img.decode().then(()=>img).catch(e=>{images.delete(url);throw e})
  images.set(url,pending)
  return pending
}
// The full-body rig can use a set without fetching any puppet artwork.
export function loadBackdrop(key:'office'|'loft'){
  return load(key==='office'?sources.eliRoom:sources.adaRoom)
}
export async function loadSet(id:Edition){
  const [body,room,grip]=await Promise.all([load(sources[id]),load(sources[id==='ada'?'adaRoom':'eliRoom']),
    id==='eli'?load(sources.grip):undefined])
  return {body,room,grip}
}
type Paint='head'|'body'|'legs'|'hands'
const hues={teal:[.4,1,.74],coral:[2.04,.76,.60],gold:[1.94,1.27,.32],navy:[.54,.82,1.42]}
// Dye along the tonal range so highlights keep their texture instead of
// saturating to white. Preserve the original alpha around fine strands.
const hair={ink:[.55,.52,.63],chestnut:[1.42,.88,.68],honey:[1.29,.92,.58],silver:[.97,.97,1.02]}
export function tint(c:Pen,actor:Character,part:Paint){
  const {width:w,height:h}=c.canvas
  const {look:l,skin,outfit}=actor,ada=l.edition==='ada'
  const originalSkin=ada?'warm':'light'
  const s=({light:1.22,warm:1,deep:.66}[skin])/(ada?1:1.22)
  const hairChange=l.hairColor!==(ada?'ink':'chestnut')
  if(originalSkin===skin&&!hairChange&&outfit==='teal'&&l.bottom==='slacks'&&l.shoes==='trainers')return
  const hairline=ada?'M0 0H640V345L466 390Q465 251 358 215Q262 185 223 225Q219 324 132 324L123 390H0Z':'M0 0H640V350L464 355Q438 177 368 185L191 203Q116 208 110 350H0Z'
  const hairMask=part==='head'?surface(w,h,true):undefined
  hairMask?.fill(new Path2D(hairline))
  const mask=hairMask?.getImageData(0,0,w,h).data
  const data=c.getImageData(0,0,w,h),p=data.data
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3])continue
    const x=(i/4)%w,y=Math.floor(i/4/w),r=p[i],g=p[i+1],b=p[i+2]
    let gray=.27*r+.57*g+.16*b
    let dye:number[]|undefined
    const skinArea=part==='head'||part==='hands'||(part==='legs'&&ada&&y>707&&y<851)||
      (part==='body'&&w>300&&((y<(ada?364:438)&&x>343&&x<502)||(ada&&y>676&&y<801&&x>460&&x<594)))
    if(mask&&mask[i+3]>100&&r<185&&!(r-b>56&&g<r*.8)){
      if(hairChange){
        dye=hair[l.hairColor]
        if(l.hairColor==='silver')gray=214*Math.sqrt(gray/182)
        if(l.hairColor==='honey')gray=175*Math.pow(gray/182,.54)
      }
    }else if(part==='body'&&g>r*1.08&&g>b*.95&&outfit!=='teal')dye=hues[outfit]
    else if(part==='legs'&&y<730&&l.bottom==='jeans')dye=[.76,1.27,1.88]
    else if(part==='legs'&&y>736&&l.shoes==='boots'&&r-b<64)dye=ada?[1.72,1.05,.63]:[.37,.22,.18]
    else if(skinArea&&originalSkin!==skin&&r>b*1.29&&r>g*1.13&&g>12){
      p[i]=r*s;p[i+1]=g*s**1.21;p[i+2]=b*s**1.16
    }
    if(dye){p[i]=gray*dye[0];p[i+1]=gray*dye[1];p[i+2]=gray*dye[2]}
  }
  c.putImageData(data,0,0)
}
// All textures use a common rest pose with the floor at 1940.
export function cutout(image:HTMLImageElement,actor:Character,mask:string,part:Paint,
  w:number,h:number,dx:number,dy:number,scale=1){
  const c=surface(w,h,true)
  c.save();c.clip(new Path2D(mask))
  c.scale(scale,scale);c.drawImage(image,-dx,-dy)
  c.restore()
  tint(c,actor,part)
  return c.canvas
}
