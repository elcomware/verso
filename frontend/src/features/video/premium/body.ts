import {bolt} from './tailoring'
import {cutout} from './materials'
import {gradient,path,oval,type Pen} from './surface'
import {elbow,type Pose,type Point} from './motion'
import type {Character} from '../characters/parts'

const adaChest='M400 347 L493 314 L516 339 Q546 387 637 397 Q685 403 699 536 L742 672 Q770 742 702 782 L644 818 L682 1055 L612 1089 L478 1118 L460 1107 L420 942 L336 1110 L317 1111 L228 1077 L239 1026 L231 1015 L260 751 L269 588 Q238 437 311 412 Q379 390 400 322'
const eliChest='M363 350 L490 331 L539 372 Q639 415 654 457 L628 594 L618 751 L564 929 L559 959 L546 970 L439 1039 L314 1032 L300 1085 L256 1071 L271 903 L229 879 L224 731 L195 501 Q189 443 309 398 L362 340'
const adaLegs='M250 -100 L593 -100 L625 72 L563 710 L523 735 L553 897 Q546 954 461 924 L444 906 L471 710 L428 90 L307 712 L280 720 L297 796 L291 865 L100 922 L79 905 L90 867 L196 799 L218 733 L201 707Z'
const eliLegs='M257 1 L569 1 L601 51 L621 383 L649 753 L689 867 L687 908 L652 922 L599 913 L542 849 L519 701 L469 359 L421 99 L407 764 L410 816 L179 894 L166 859 L288 744 L270 497Z'
export function clothes(image:HTMLImageElement,actor:Character){
  const ada=actor.look.edition==='ada'
  const chest=cutout(image,actor,ada?adaChest:eliChest,'body',800,1140,600,50)
  const legs=cutout(image,actor,ada?adaLegs:eliLegs,'legs',800,998,600,1050)
  if(!ada){
    const ctx=chest.getContext('2d')!
    ctx.save()
    ctx.clip(new Path2D('M565 725 L617 725 L636 1060 Q587 1084 564 1066 L527 904 L513 805Z'))
    ctx.translate(859,0);ctx.scale(-1,1)
    ctx.drawImage(chest,238,456,50,97,211,706,137,375)
    ctx.restore()
  }
  return {chest,legs,fabric:bolt(image,actor)}
}
const palette={
  teal:['#091d19','#204437','#305b4b','#0d261f'],
  coral:['#51201b','#9a4437','#b55f47','#6b2a22'],
  gold:['#613910','#ae7027','#d69b47','#804413'],
  navy:['#08162a','#19385a','#324f77','#0a2341']
}

export function torso(c:Pen,parts:ReturnType<typeof clothes>,actor:Character,p:Pose){
  const {ada}=p,skin=actor.skin
  const shade=skin==='deep'?['#572c21','#904b34']:skin==='warm'?['#824231','#c6815f']:['#a85e42','#f4b68e']
  const g=gradient(c,410,282,34,129,...shade)
  // Continue the neck beneath the face as the jaw lifts.
  path(c,ada?'M405 273 Q440 266 490 273 L497 354 L405 364Z':'M365 284 L482 284 L491 413 L363 422Z',g)
  c.drawImage(parts.chest,0,0)
  if(!ada){
    path(c,'M223 787 L262 794 L256 1067 L221 1054Z',gradient(c,220,0,38,0,palette[actor.outfit][0],palette[actor.outfit][3]))
  }
  // Cover the bind-pose chin seam before placing the jaw.
  if(ada){
    path(c,'M407 307 L494 285 L497 327 Q450 373 409 358Z',g)
  }else{
    path(c,'M365 294 L482 285 L497 390 Q415 423 362 395Z',
      gradient(c,400,327,0,69,shade[0],shade[1],shade[1]+'00'))
  }
  c.save()
  c.globalCompositeOperation='source-atop'
  const shadow=c.createRadialGradient(409,ada?324:356,5,409,ada?324:356,78)
  shadow.addColorStop(0,'#351107a0');shadow.addColorStop(1,'#32100900')
  oval(c,411,ada?324:356,82,64,shadow)
  c.restore()
  if(actor.look.top==='hoodie'){
    const collar=ada?'M384 349 Q433 384 509 326 L512 395 Q469 461 383 408Z':'M353 389 Q416 439 490 384 L484 455 Q423 502 349 450Z'
    const y=ada?347:398
    path(c,collar,gradient(c,357,y,140,0,'#564537','#ad8660','#6a513c','#866749'))
    c.save();c.clip(new Path2D(collar))
    c.lineWidth=2;c.strokeStyle='#42261355'
    for(let x=344;x<522;x+=5)c.stroke(new Path2D('M'+x+' '+(y-26)+'q-3 44 2 116'))
    c.restore()
  }
}

export function lowerBody(c:Pen,img:HTMLCanvasElement,actor:Character,p:Pose){
  const ada=p.ada
  // Hips and inseam are behind the jacket. Feet stay pinned to the floor.
  c.save()
  c.translate(0,1930);c.transform(1,0,-p.sway/2300,1,0,0);c.translate(0,-1930)
  path(c,ada?'M355 780 L432 780 L495 1050 L280 1050Z':'M270 950 L546 959 L572 1006 L260 1010Z',actor.look.bottom==='jeans'?'#24365a':'#242326')
  c.drawImage(img,0,1000)
  if(actor.look.shoes==='boots'){
    for(const x of ada?[246,492]:[350,587]){
      const y=ada?1713:1740
      c.save()
      c.translate(x,y)
      if(x<420)c.transform(1,-.07,-.135,1,0,0)
      if(!ada)c.scale(1.14,.75)
      path(c,'M-45 0 Q-4 17 44 0 L39 58 Q54 86 46 103 Q24 121 -55 115 Q-66 90 -42 70Z',
        gradient(c,-51,0,104,0,'#180e0a','#442b21','#533d31','#2d1b16','#130f0c'),'#1b100b',2)
      for(let i=0;i<5;i++){
        const z=31+16*i
        path(c,'M-32 '+z+'q31 8 61 -1l-1 5q-34 8 -59 0Z','#21120f','#67493a',1.5)
        oval(c,-28,z+2,3.8,3.8,'#956c48');oval(c,27,z+1,3.8,3.8,'#956c48')
      }
      c.restore()
    }
  }
  c.restore()
}

// The cuff and sleeve end at the wrist, with the elbow solved in 3D.
// Elliptical highlights travel around the sleeve as the forearm turns.
export function sleeve(c:Pen,fabric:HTMLCanvasElement,person:Character,p:Pose,start:Point,wrist:Point,side:number){
  const joint=elbow(start,wrist,side,p.ada?264:279)
  const tones=palette[person.outfit]
  function segment(a:Point,b:Point,upper:boolean){
    c.save()
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),twist=(a[2]-b[2])/480
    c.translate(a[0],a[1]);c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0])-Math.PI/2)
    const r=(p.ada?53:60)*(upper?1.06:1),end=r*(upper?.95:.75)
    const shape='M-'+r+' 0 Q-'+(r*.96)+' '+(len*.30)+' -'+(r*1.025)+' '+(len*.55)+
      ' Q-'+(r*1.15)+' '+(len*.74)+' -'+end+' '+len+
      (upper?'a'+end+' '+end+' 0 0 0 '+(end*2)+' 0':'q'+end+' -17 '+(2*end)+' 0')+
      ' Q'+(r*1.2)+' '+(len*.66)+' '+r+' '+(len*.51)+' Q'+(r*.97)+' '+(len*.3)+' '+r+' 0 A'+r+' '+r+' 0 0 0 -'+r+' 0'
    const under=gradient(c,-r,0,r*2,twist*16,...(side<0?[tones[0],tones[2],tones[1],tones[0]]:[tones[0],tones[1],tones[2],tones[0]]))
    path(c,shape,under,p.ada?'#0e1a14':'#04171640',p.ada?2.4:.8)
    c.save();c.clip(new Path2D(shape))
    c.save()
    if((side===1)===p.ada)c.scale(-1,1)
    const from=upper?0:291,to=upper?401:604
    c.drawImage(fabric,0,from,160,to-from,-r*1.1,-r,2.2*r,len+r+(upper?r:0))
    c.fillStyle=gradient(c,-r,0,r*2,6,'#05070a70','#d4f5de09','#061b0733','#040c0a70')
    c.fillRect(-2*r,-r,4*r,len+2*r)
    c.restore()
    if(upper){
      path(c,'M-65 -3 Q-53 -51 -22 -60 Q-48 -45 -55 -1 L-56 100Z','#fff5c90d')
    }
    if(!upper){
      c.translate(0,len-45)
      path(c,'M-60 -6 Q0 -27 60 -5 L59 33 Q0 20 -55 33Z','#080d0b2b','#050e0e6d',1.6)
    }
    c.restore()
    if(!upper){
      c.translate(0,len)
      if(!p.ada)c.rotate(-Math.atan2(b[1]-a[1],Math.abs(b[0]-a[0]))*side*.18)
      c.scale(end/50,1)
      path(c,'M-47 0 Q0 -17 47 0 L42 23 Q0 44 -42 23Z',gradient(c,-47,0,94,0,'#856c56','#fff2dd','#c8af92'),'#49362a',1)
      c.strokeStyle='#5f48323c';c.lineWidth=1.5
      for(let i=-39;i<42;i+=6)c.stroke(new Path2D('M'+i+' '+(-7+i*i/290)+'v21'))
    }
    c.restore()
  }
  segment(start,joint,true);segment(joint,wrist,false)
}
