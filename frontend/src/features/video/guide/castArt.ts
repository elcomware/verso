import { humanPose } from '../stage3d/human.ts'
import { point, sin, cos, type V } from '../stage3d/geometry.ts'
import { outfits, skinTones, type Slot } from '../stage3d/characterDirection.ts'
import type { Stage } from '../stage3d/validateStage.ts'
import type { Look } from '../characters/parts.ts'
import { dot, ellipse, line, type Pen } from './diagrams/ink.ts'

type Pose=ReturnType<typeof humanPose>
type XY=[number,number]
const cream='#FFF5D9', gold='#FFC153', jeans='#314162', dark='#242C4E'
const sides=[-1,1]
const paths=new Map<string,Path2D>()
// Only static garment and facial outlines belong in this cache.
function shape(c:Pen,colour:string,d:string){
  let path=paths.get(d)
  if(!path){path=new Path2D(d);paths.set(d,path)}
  c.fillStyle=colour;c.fill(path)
  return path
}
function shade(rgb:number,k:number){
  const channel=(b:number)=>Math.min(255,Math.round(((rgb>>b)&255)*k))
  return 'rgb('+channel(16)+','+channel(8)+','+channel(0)+')'
}
function colours(s:Stage,id:Slot,maya:boolean){
  const skin=skinTones[s[id==='pip'?'pipSkin':'noriSkin']??(maya?'deep':'warm')]
  const shirt=outfits[s[id==='pip'?'pipOutfit':'noriOutfit']??(maya?'teal':'gold')]
  return {skin:shade(skin,1.08),shade:shade(skin,.82),blush:shade(skin,.63),
    top:shade(shirt,1.07),edge:shade(shirt,.76),trim:shade(shirt,1.21)}
}
type Paint=ReturnType<typeof colours>
const tones={
  ink:['#2C1F38','#51405E','#40314F','#301B26'],
  chestnut:['#5A2D26','#965441','#774032','#48221E'],
  honey:['#B96124','#FFCF6E','#E7963F','#713919'],
  silver:['#7A8095','#F2F2F2','#C0C8D2','#535066']
}
const original=[
  ['#3C2532','#654049','#583442','#301B26'],
  ['#2C1F38','#4B334D','#40314F','#301B26']
]
function hairBack(c:Pen,p:Pose,paint:Paint,style:Look['hair'],[hair,light,mid]:string[]){
  if(style==='crop'){
    shape(c,hair,'M-31 9 Q-38 -40 2 -33 Q36 -35 31 5 Q31 26 0 23 Q-31 18 -31 9')
    return
  }
  if(style==='bob'){
    c.save()
    c.rotate(.041*sin(1.77*p.beat-.46))
    shape(c,hair,'M-37 -2 Q-38 -42 0 -40 Q39 -40 36 -1 Q34 19 42 23 Q33 31 0 29 Q-38 32 -42 24 Q-37 18 -37 -2')
    shape(c,mid,'M-34 -15 Q-31 -3 -36 19 Q-33 21 -31 21 L-23 -13 Z')
    shape(c,mid,'M35 23 Q30 13 33 -7 Q30 2 29 19 Z')
    c.restore()
    return
  }
  if(style==='shaved'){
    shape(c,hair,'M-30 2 Q-33 -35 0 -34 Q33 -33 30 2 Z')
    return
  }
  if(style==='curls'){
    c.save()
    c.rotate(.025*sin(p.beat*2.67))
    ellipse(c,0,-13,40,31,hair)
    for(let i=0;i<17;i++){
      const a=i*.243-.34,x=35*cos(a),y=-9-29*sin(a),r=9+1.65*cos(i*3.35)
      dot(c,x,y,r,hair)
      dot(c,x-1,y-1,r*.71,mid)
      dot(c,x+2,y,r*.69,hair)
    }
    c.restore()
    return
  }
  c.save()
  c.translate(-5,-39)
  c.rotate(.055*sin(p.beat*1.95-.33))
  dot(c,0,0,19,hair)
  for(let i=0;i<11;i++){
    const a=i*Math.PI*2/11
    dot(c,15*cos(a),14*sin(a),6+2*sin(i*3.1),hair)
  }
  shape(c,light,'M-17 -3 Q-20 -11 -12 -11 Q-11 -18 -4 -15 Q-1 -21 6 -15 Q0 -14 -1 -8 Q-10 -9 -17 -3')
  shape(c,paint.top,'M-17 5 Q-1 1 18 5 L17 14 L-16 15 Z')
  shape(c,gold,'M-17 5 Q-1 0 18 5 L18 7 Q-1 3 -17 7 Z')
  c.restore()
  shape(c,hair,'M-32 4 C-41 -28 -20 -38 -3 -37 Q39 -41 32 5 Q29 28 0 25 Q-34 21 -32 4')
  for(let i=0;i<10;i++)dot(c,29*cos(i*.345),-27*sin(i*.345),6+sin(i*3),hair)
}
function face(c:Pen,p:Pose,col:Paint,parts:Look|undefined,blank:boolean){
  const {maya,beat,smile,jaw,raised,speaking,blink,listen,look,fix}=p
  const colours=parts?tones[parts.hairColor]:original[maya?1:0]
  const brow=colours[3],style=parts?.hair??(maya?'bun':'crop')
  const facing=p.head.z[0],turn=facing*9
  if(!blank)hairBack(c,p,col,style,colours)
  for(const side of sides){
    const x=side*28,y=5
    ellipse(c,x,y,7,8.7,col.skin)
    ellipse(c,x,y+.7,4.3,5.1,col.shade)
    ellipse(c,x-side*.9,y+2,3.7,3.5,col.skin)
    if(!blank&&(parts?parts.earrings==='gold':maya)){
      const swing=sin(beat*2.1+side*.35)*1.2
      dot(c,x,11,2.53,gold);dot(c,x-.6,10.35,.9,cream)
      line(c,x,11,x+swing,17,1.1,gold)
      ellipse(c,x+swing,17,2.6,3.6,gold,.1*swing)
      dot(c,x+swing-.2,17,1.46,col.top)
    }
  }
  c.save()
  if(!blank)c.scale(1,1+.049*jaw)
  shape(c,col.shade,'M-29 -1 Q-31 -33 0 -31 Q33 -33 29 0 C29 23 15 31 0 31 C-17 31 -29 19 -29 -1')
  shape(c,col.skin,'M-28 -4 Q-28 -32 0 -31 Q31 -31 29 0 C29 22 14 29 2 29 C-15 29 -28 17 -28 -4')
  c.restore()
  if(blank)return
  c.save()
  c.translate(turn,-5*p.head.z[1])
  c.scale(1-.11*Math.abs(facing),1)
  for(const side of sides){
    const x=side*11.8,tilt=side*facing
    ellipse(c,side*16.6,9,5.7,3.45,'#D74C493A')
    if(!maya)for(let j=0;j<3;j++)dot(c,side*(13+2.9*j),8.6+1.4*cos(j*3.5),.63,col.shade)
    const open=(1-blink)*(1-.13*Math.max(0,smile)-.14*raised)
    c.save();c.translate(x,2);c.scale(side*(1-tilt*.106),1)
    c.save()
    if(parts?.eyes==='wide')c.scale(1.16,1.04)
    if(parts?.eyes==='almond')c.scale(1.11,.74)
    if(parts?.eyes==='round')c.scale(.95,1.11)
    if(open>.045){
      c.save();c.scale(1,open)
      const eye=shape(c,cream,parts?.eyes==='almond'?
        'M-6 1 C-5 -6 4 -8 6 0 Q1 8 -6 1':'M-6 1 C-6 -7 4 -8 6 0 Q6 5 0 5 Q-5 5 -6 1')
      if(parts)c.clip(eye)
      if(parts?.eyes==='almond')c.scale(.88,1.38)
      if(parts?.eyes==='wide')c.scale(.85,.94)
      const gaze=side*(.9*facing+sin(beat*.64)*.42+listen*p.g*.5)-.62
      const lift=.46*fix-.9*look
      ellipse(c,gaze,lift,3.96,4.55,'#663E2D')
      ellipse(c,gaze,lift-.38,3.06,3.65,'#211929')
      dot(c,gaze-1.06*side,lift-1.82,1.31,'#FFFDF8')
      dot(c,gaze+1.17*side,lift+1.68,.48,'#F9C672')
      c.restore()
    }
    c.beginPath();c.moveTo(-6,1);c.bezierCurveTo(-5,1-7.8*open,4,1-8.4*open,6,.15)
    c.quadraticCurveTo(6.7,.35,maya?8.3:6.35,maya?-1.65:0)
    c.lineWidth=maya?1.44:1.12;c.strokeStyle=brow;c.stroke()
    c.restore()
    c.translate(0,-9-raised*1.2-speaking*.82*sin(beat*2.4+side)+.4*side*cos(beat))
    c.rotate(.05+raised*.34)
    if(parts?.brows==='arched')shape(c,brow,'M-6 .2 Q-1 -3.4 2 -3 Q6 -2.7 7 1.5 Q4.4 -.8 2 -.6 Q-.7 -.6 -5 2.3 Q-7 2 -6 .2')
    else if(parts?.brows==='straight')shape(c,brow,'M-6 -.8 Q1 -2.1 6 -.2 L7 1.45 Q2 .5 -6 2 Q-7 1 -6 -.8')
    else shape(c,brow,'M-6 .2 Q-1 -4 6 -.7 Q8 .1 7 1.3 Q2 -.8 -5 2 Q-7 2 -6 .2')
    c.restore()
  }
  c.save();c.translate(1.3*facing,6)
  if(parts?.nose==='long'){
    shape(c,col.shade,'M-.6 -5 Q1 -1 3.5 2 Q3.1 4 1 4.4 L-2 3.1 L.25 1.7 Z')
    ellipse(c,1.32,1.5,1,1.45,'#FFCE9D90',-.36)
  }else if(parts?.nose==='broad'){
    shape(c,col.shade,'M-4 .5 Q-1 -1 2 0 Q7 .7 4 3.5 Q2 3.2 0 4 Q-6 4 -4 .5')
    ellipse(c,.2,1.3,2.21,1.1,'#FFCE9D90')
    for(const side of sides)ellipse(c,side*2.92,2.7,.78,.56,col.blush)
  }else{
    shape(c,col.shade,'M-1 -3 Q2 0 3 2 Q3 5 -2 4 L-3.3 2 Q-1.2 1 -1 -3')
    ellipse(c,.55,1.6,1.73,.84,'#FFCE9D90')
  }
  c.restore()
  if(parts)mouth(c,p,parts.mouth)
  else originalMouth(c,p)
  c.restore()
  hairFront(c,style,colours)
}

function mouth(c:Pen,p:Pose,style:Look['mouth']){
  // Use one animated lip contour as the mask for the teeth and tongue.
  // All three resting mouth shapes can speak and follow emotional cues.
  const {jaw,smile}=p
  const teeth=style==='teeth',calm=style==='calm'
  const expression=smile+(calm?-.24:style==='smile'?.24:.09)
  const w=(teeth?8.7:calm?6.1:7.8)+1.7*smile-1.48*jaw
  const opening=(teeth?Math.min(1,Math.max(0,.48+smile))*4.28:0)+jaw*(teeth?5.1:9.3)
  const edge=-3.23*expression
  const upper=1.12*expression-opening*.62,lower=upper+opening*2
  c.save()
  c.translate(.66*p.head.z[0],16.25+jaw*1.22)
  c.beginPath()
  c.moveTo(-w,edge);c.quadraticCurveTo(0,upper,w,edge)
  c.quadraticCurveTo(0,lower,-w,edge)
  c.closePath()
  c.strokeStyle='#602338';c.fillStyle='#521E2E';c.lineWidth=1.43
  c.fill();c.stroke();c.clip()
  if(opening>.52){
    c.fillStyle='#FFF9E5'
    c.beginPath();c.moveTo(-w,edge);c.quadraticCurveTo(0,upper,w,edge)
    c.quadraticCurveTo(0,upper+Math.min(5.6,opening*1.45),-w,edge)
    c.fill()
    if(teeth){
      c.beginPath();c.moveTo(-w,edge);c.quadraticCurveTo(0,lower,w,edge)
      c.quadraticCurveTo(0,lower-2.7,-w,edge)
      c.fillStyle='#EFD9C6';c.fill()
    }
    if(jaw>.2)ellipse(c,.3,opening*.68+1.27,w*.67,opening*.31,'#E77A74')
  }
  c.restore()
}

function originalMouth(c:Pen,p:Pose){
  const {jaw,smile,maya}=p,facing=p.head.z[0]
  const width=7.2+2*smile-1.6*jaw
  const hole=.12+Math.max(smile,0)*2.9+5.5*jaw
  const bend=-3.8*smile
  c.translate(.66*facing,16+jaw*1.4)
  c.beginPath()
  c.moveTo(-width,bend)
  c.quadraticCurveTo(0,-bend-hole*.64,width,bend)
  c.bezierCurveTo(width*.55,hole*1.17-bend*.46,-width*.55,hole*1.17-bend*.46,-width,bend)
  c.closePath()
  c.fillStyle='#571F30';c.fill()
  c.strokeStyle=maya?'#761F32':'#52242D';c.lineWidth=1.55;c.stroke()
  c.clip()
  if(hole>.9){
    c.beginPath();c.moveTo(-width,bend);c.quadraticCurveTo(0,-bend-hole*.64,width,bend)
    c.quadraticCurveTo(0,-bend-hole*.64+Math.min(4,hole*1.21),-width,bend)
    c.fillStyle=cream;c.fill()
    if(jaw>.2)ellipse(c,1,hole*.94,5,2.95,'#ED8272')
  }
}

function hairFront(c:Pen,style:Look['hair'],[hair,light,mid]:string[]){
  if(style==='bun'){
    shape(c,hair,'M-32 -4 C-34 -37 -16 -30 0 -33 Q34 -35 31 -3 Q28 -8 23 -17 Q13 -18 0 -20 Q-21 -12 -23 -17 Z')
    for(let i=-4;i<=4;i++)dot(c,i*5.96,-22+6*(i/4)**2+sin(i*2.2),6.5+cos(i),hair)
    shape(c,light,'M-29 -16 Q-31 -21 -25 -22 Q-23 -29 -17 -27 Q-14 -34 -7 -31 Q-3 -36 4 -31 Q-3 -31 -5 -26 Q-19 -26 -29 -16')
  }else if(style==='shaved'){
    shape(c,hair,'M-30 -1 Q-34 -35 0 -34 Q35 -35 30 -1 L26 -8 L24 -14 Q19 -16 17 -22 Q0 -25 -17 -22 Q-20 -15 -25 -14 L-26 -8 Z')
    for(let i=-7;i<=7;i++){
      const x=i*3
      dot(c,x,-27+.015*x*x,.62,mid)
      dot(c,x+1,-29.4+.015*x*x,.49,mid)
    }
  }else if(style==='curls'){
    shape(c,hair,'M-31 5 C-48 -47 45 -56 32 4 L21 -19 L-24 -18 Z')
    for(let i=-4;i<=4;i++){
      const x=i*7.5,y=-24+11*(i/4)**2+sin(i*2.3),r=8+.93*cos(i*2.72)
      dot(c,x,y,r,hair)
      dot(c,x-1.45,y-1.22,r*.71,mid)
      dot(c,x+.8,y+.26,r*.71,hair)
    }
    shape(c,light,'M-28 -24 Q-30 -31 -22 -31 Q-21 -36 -13 -33 Q-7 -40 -2 -34 Q-12 -36 -14 -29 Q-22 -33 -28 -24')
  }else if(style==='bob'){
    shape(c,hair,'M-30 7 Q-45 -33 -4 -37 Q38 -44 31 8 L26 3 Q25 -12 9 -24 Q1 -13 -17 -12 Q-27 -8 -27 8 Z')
    shape(c,mid,'M-32 -6 Q-35 -28 -12 -32 Q0 -36 9 -32 Q-12 -27 -19 -17 Q-29 -15 -32 -6')
    shape(c,light,'M-29 -16 Q-18 -33 -1 -30 Q-9 -27 -13 -24 Q-25 -22 -29 -16')
    shape(c,mid,'M15 -28 Q28 -26 29 -11 Q23 -22 15 -28')
    line(c,22,-17,27,-21,2.3,gold)
    line(c,24,-14,29,-18,2.3,gold)
  }else{
    shape(c,hair,'M-29 0 C-31 -8 -40 -19 -26 -26 Q-21 -30 -22 -39 Q-16 -37 -14 -33 C-7 -48 15 -32 24 -41 Q30 -35 27 -29 Q39 -26 29 1 Q26 -5 23 -17 Q13 -11 -5 -17 Q-25 -26 -29 0')
    shape(c,light,'M-20 -27 Q-5 -39 5 -34 Q15 -31 24 -35 Q21 -26 10 -27 Q-2 -31 -20 -27')
    shape(c,mid,'M-15 -25 Q-5 -27 6 -24 Q14 -22 20 -25 Q15 -18 3 -21 Z')
  }
}

function blouse(c:Pen,p:Pose,col:Paint,top:Look['top']){
  // Coordinates start at the neckline. The cloth stretches with breathing.
  c.save()
  c.translate(0,-p.height*100)
  c.scale(p.maya?1:1.08,p.height/.7)
  if(top==='dress'){
    shape(c,col.top,'M-10 0 Q-33 2 -24 22 Q-17 32 -19 52 L19 52 Q17 32 24 22 Q32 1 10 0 Q0 13 -10 0')
    shape(c,cream,'M-12 0 Q0 9 12 0 Q1 20 -12 0')
    shape(c,col.edge,'M-25 13 Q-17 20 -14 47 L-19 47 Z')
    c.save()
    c.translate(0,46)
    c.transform(1,0,.029*sin(p.beat*2.24-.6)-.053*p.torso.z[0],1,0,0)
    shape(c,col.top,'M-19 -3 L19 -3 Q33 36 40 64 Q0 74 -40 64 Q-33 35 -19 -3')
    shape(c,col.edge,'M-19 -2 Q-25 34 -30 61 L-39 60 Z')
    shape(c,col.edge,'M-8 1 L-17 64 L-8 64 Z M11 1 L16 63 L22 62 Z')
    shape(c,col.trim,'M-4 62 L0 2 L4 62 Z M13 5 L24 63 L29 62 Z')
    shape(c,cream,'M-39 60 Q0 69 39 60 L39 62 Q0 71 -39 62 Z')
    c.restore()
    line(c,-17,45,17,45,6,col.edge)
    dot(c,0,45,4.18,gold)
    dot(c,0,45,2.34,col.top)
  }else if(top==='shirt'){
    shape(c,col.top,'M-10 0 Q-32 0 -26 22 Q-18 43 -26 72 Q-28 81 -10 81 L-1 76 L5 81 Q26 84 25 74 Q19 47 25 23 Q29 1 10 0 L0 12 Z')
    shape(c,col.edge,'M-25 12 Q-18 22 -20 52 Q-19 63 -12 74 L-25 76 Q-22 48 -25 12')
    shape(c,col.trim,'M-8 8 Q-1 18 -2 75 L-4 78 Q-4 30 -8 8')
    line(c,1,12,1,76,1.15,col.edge)
    for(const side of sides){
      c.save();c.scale(side,1)
      shape(c,cream,'M1 11 L10 -1 L14 1 Q15 9 9 16 Z')
      line(c,10,57,18,52,1.5,col.edge)
      line(c,10,56,18,51,1,col.trim)
      c.restore()
    }
    for(let j=0;j<5;j++){
      dot(c,1,j*10.5+20,1.93,col.edge)
      dot(c,1,j*10.5+19.45,1.59,gold)
      dot(c,.68,j*10.5+19.14,.5,cream)
    }
  }else{
    shape(c,col.edge,'M-18 9 Q-28 -10 -12 -11 Q13 -17 20 -8 Q24 -3 17 11 Z')
    shape(c,col.top,'M-13 0 Q-30 0 -26 20 L-24 54 Q-31 68 -20 75 Q0 79 21 75 Q27 67 24 57 L25 16 Q26 4 10 0 L1 7 Z')
    shape(c,col.edge,'M-25 18 Q-14 51 -20 69 L-25 67 Z')
    shape(c,col.trim,'M-16 0 Q0 8 17 0 Q18 10 12 13 Q0 20 -12 13 Q-18 12 -16 0')
    shape(c,col.edge,'M-10 42 H10 Q10 48 18 51 L18 62 L-18 62 L-18 51 Q-11 47 -10 42')
    shape(c,col.top,'M-8 43 H8 Q10 50 16 53 L16 60 L-16 60 L-16 53 Q-8 47 -8 43')
    shape(c,col.edge,'M-22 71 Q-2 73 22 71 L22 76 Q3 80 -22 76 Z')
    for(const side of sides){
      const data=side*8+1.8*sin(p.beat*1.4+side*.5)
      dot(c,side*7,11,2,col.edge)
      line(c,side*7,11,data,31+side*2,1.6,cream)
      line(c,data,31+side*2,data,33+side*2,1.87,jeans)
    }
  }
  c.restore()
}

// A single rounded quadratic silhouette covers a whole sleeve or trouser
// leg. Moving a hinge changes the curve, without rotating separate cutouts.
function limb(c:Pen,root:XY,bend:XY,tip:XY,weight:number,color:string){
  c.beginPath()
  c.moveTo(...root)
  c.lineTo(.23*root[0]+.77*bend[0],.23*root[1]+.77*bend[1])
  c.quadraticCurveTo(...bend,.23*tip[0]+.77*bend[0],.23*tip[1]+.77*bend[1])
  c.lineTo(...tip)
  c.strokeStyle=color
  c.lineWidth=weight
  c.stroke()
}
function hand(c:Pen,p:Pose,arm:Pose['arms'][number],wrist:XY,col:Paint,action:Stage[Slot]){
  const {side,up,pointing}=arm
  const active=p.gesture
  // Use a consistent arc even when a forearm is momentarily edge-on.
  const angle=up?.08+.28*sin(p.beat*4-.5):pointing?1.43:p.fix?2.87:
    action==='worry'?.21:action==='reach'?1.02:Math.PI-.1
  const spread=up||action==='reach'?active:0
  c.save();c.translate(...wrist);c.scale(side,1)
  c.rotate(Math.PI+active*(angle-Math.PI))
  line(c,0,1,0,-8,9.5,col.skin)
  ellipse(c,0,-8,7,7.5,col.skin)
  line(c,-3,-5,-9,-10-spread*2,4.3,col.skin)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*3.22
    const rest=[18,19,18,16][i]
    const tips=pointing?rest+((i===0?24:11+i*.34)-rest)*active:rest
    line(c,x,-10,x*(1+.37*spread),-tips,3.55,col.skin)
    if(pointing&&i>0)line(c,x,-11,x,-9,1.81,col.shade)
  }
  c.restore()
}

function legwear(c:Pen,hip:XY,knee:XY,x:number,y:number,paint:Paint,fill:string,bottom:Look['bottom']){
  if(bottom==='shorts'){
    limb(c,hip,knee,[x,y-5],14.5,paint.skin)
    const [hx,hy]=hip
    const dx=knee[0]-hx,dy=knee[1]-hy,d=Math.max(1,Math.hypot(dx,dy))
    c.save()
    c.translate(hx,hy);c.rotate(-Math.atan2(dx,dy))
    const end=d*.89
    line(c,0,0,0,end-8,21.3,fill)
    c.fillStyle=fill;c.fillRect(-10.65,end-9,21.3,9)
    line(c,-9.3,end,9.3,end,3.7,'#506086')
    c.restore()
  }else if(bottom==='slacks'){
    const colour=fill===dark?'#302B3F':'#403D51'
    limb(c,hip,knee,[x,y-7],20.4,colour)
    limb(c,hip,knee,[x,y-9],1.22,'#625C6F')
    line(c,x-8,y-8,x+8,y-8,4.2,colour)
  }else{
    limb(c,hip,knee,[x,y-7],19.4,fill)
    line(c,x,y-13,x,y-4,15,cream)
    line(c,x-8,y-8,x+8,y-8,4.7,fill)
  }
}

function shoeArt(c:Pen,paint:Paint,style:Look['shoes']){
  if(style==='boots'){
    shape(c,'#52323C','M-10 -22 L9 -22 L9 -4 Q10 0 16 1 Q20 2 19 9 L-10 9 Z')
    shape(c,'#9B5439','M-5 -18 H8 L7 -4 Q8 2 16 2 L17 4 H-5 Z')
    line(c,-9,-19,8,-19,4.4,'#CE8658')
    line(c,-5,-5,6,-5,2.76,'#52323C')
    dot(c,3,-5,1.89,gold)
    shape(c,'#282336','M-10 4 Q8 6 19 4 L19 10 H3 L-1 8 L-2 10 H-10 Z')
    return
  }
  if(style==='flats'){
    shape(c,paint.skin,'M-7 -9 H7 Q6 0 13 2 L13 7 H-8 Z')
    shape(c,paint.edge,'M-9 -3 Q2 3 8 -1 Q20 -2 18 8 H-8 Z')
    shape(c,paint.top,'M4 5 Q11 -5 17 2 Q19 4 18 6 Z')
    shape(c,dark,'M-9 5 Q6 7 18 4 Q19 6 17 9 H-8 Z')
    dot(c,7,-.4,2.29,gold)
    dot(c,6.75,-.91,.75,cream)
    return
  }
  shape(c,'#132B40','M-8 -5 H8 Q11 2 16 3 Q20 4 17 9 H-9 Z')
  shape(c,paint.trim,'M0 -3 Q5 -6 9 -3 L14 2 Q4 4 0 -3')
  shape(c,cream,'M-9 5 Q8 7 18 4 Q20 9 17 10 H-7 Q-10 10 -9 5')
  line(c,6,-2,4,.2,1.49,cream);line(c,9,-1,7,1.1,1.49,cream)
}

// Every part uses the same joint transforms, including the blank mannequin
// shown in the appearance editor. No part owns a clock or canvas of its own.
export function drawPerson(c:Pen,s:Stage,id:Slot,p:Pose,blank=false){
  const parts=s[`${id}Look`]
  const paint=colours(s,id,p.maya)
  const base=p.base.p
  const pixel=(v:V):XY=>[100*(v[0]-base[0]),-100*v[1]+(v[2]-base[2])*4]
  c.save()
  c.lineJoin='round'
  c.lineCap='round'
  if(!blank)ellipse(c,2,0,48,5.5,'#26364727')
  for(const leg of [...p.legs].sort((a,b)=>a.shoe.p[2]-b.shoe.p[2])){
    const {side,shoe,lift}=leg
    const [x,y]=pixel(shoe.p)
    const hip=pixel(leg.hip),knee=pixel(leg.knee)
    const fill=side===p.g?dark:jeans
    if(!blank)ellipse(c,x,0,14-lift*3,2.65,'#262A4155')
    legwear(c,hip,knee,x,y,paint,fill,parts?.bottom??'jeans')
    c.save()
    c.translate(x,y)
    c.scale(side,1)
    c.rotate(lift*.32)
    shoeArt(c,paint,parts?.shoes??'trainers')
    c.restore()
  }
  const hip=pixel(p.torso.p)
  const head=pixel(p.head.p)
  const collar=pixel(point(p.torso,[0,p.height-.017,.02]))
  ellipse(c,hip[0],hip[1]+2,21,13,dark)
  line(c,head[0],head[1]+19,collar[0],collar[1]+7,18,paint.shade)
  const limbs=p.arms.map(arm=>{
    const project=(v:V):XY=>{
      const [x,y]=pixel(point(p.torso,v))
      // Flatten depth slightly for readable gestures in the drawing plane.
      return [.48*x+.52*(hip[0]+100*v[0]),y]
    }
    const from=project(arm.shoulder),elbow=project(arm.elbow),to=project(arm.wrist)
    from[0]-=arm.side*3
    const fill=arm.side===p.g?paint.edge:paint.top
    const len=Math.max(.01,Math.hypot(to[0]-elbow[0],to[1]-elbow[1]))
    const dx=(to[0]-elbow[0])/len,dy=(to[1]-elbow[1])/len
    limb(c,from,elbow,[to[0]-dx*7,to[1]-dy*7],16.5,fill)
    return {arm,dx,dy,to}
  })
  c.save()
  c.translate(...hip)
  c.rotate(-Math.atan2(p.torso.x[1],p.torso.x[0]))
  blouse(c,p,paint,parts?.top??(p.maya?'shirt':'hoodie'))
  c.restore()
  for(const {arm,dx,dy,to} of limbs){
    const cx=to[0]-dx*3,cy=to[1]-dy*3
    line(c,cx,cy,...to,9.5,paint.skin)
    line(c,cx-dy*6,cy+dx*6,cx+dy*6,cy-dx*6,5,paint.edge)
    hand(c,p,arm,to,paint,s[id])
  }
  c.save()
  c.translate(...head)
  if(!blank)c.rotate(-p.head.x[1]-.033*cos(p.beat*.8))
  face(c,p,paint,parts,blank)
  c.restore()
  c.restore()
}
