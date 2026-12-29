import {sleeve} from './body'
import type {Character} from '../characters/parts'
import {ramp,type Pose,type Point} from './motion'
import {gradient,oval,path,surface,type Pen} from './surface'
import {tint} from './materials'

// Texture coordinates for two separate grips. Fingers occlude the covers,
// palms ride the bottom edges, elbows follow the moving wrist anchors.
export function grips(frame:HTMLImageElement,person:Character){
  const c=surface(880,320,true)
  c.clip(new Path2D('M173 74 L186 98 Q316 93 312 131 Q400 136 369 189 L257 253 Q188 291 150 254 Q62 205 131 99ZM424 133 Q419 89 485 116 Q500 86 550 113 Q647 183 710 122 Q708 55 744 57 Q777 104 777 171 Q817 317 710 291 L579 272 L491 209Z'))
  c.drawImage(frame,0,0,880,320)
  tint(c,person,'hands')
  return c.canvas
}
const {sin,cos,PI}=Math
export function book(c:Pen,person:Character,p:Pose,fabric:HTMLCanvasElement,hands:HTMLCanvasElement){
  const x=417+15*sin(p.t*1.43)-30*p.lift+17*p.draw+(p.wave?25*sin(6*p.t)*p.raise:0)
  const y=798-95*p.raise-41*p.open-4*p.breathe-5*p.beat+(p.wave?22*sin(p.t*4)*p.raise:0)
  const angle=.85+.47*p.open+.022*sin(2.3*p.t)
  const w=249*sin(angle),h=236*cos(angle)
  const left=x-w-9,right=x+w-50
  const ly=y+96-h*.39,ry=y+105-h*.32
  sleeve(c,fabric,person,p,[234,519,0],[left-16,ly+3,288],-1)
  sleeve(c,fabric,person,p,[629,508,0],[right+12,ry+8,294],1)
  c.save();c.translate(x,y)
  const cover=(s:number)=>{
    c.save();c.scale(s,1)
    const edges=gradient(c,0,0,w,-h,'#18352f','#315347','#22443d','#0d302f')
    path(c,'M0 0 L'+w+' -'+h+'l-12 141 L0 146Z',edges,'#112e27',3)
    path(c,'M8 7 L'+(w-6)+' '+(-h+11)+'l-1 3 L8 9Z','#ddb974')
    c.save()
    c.transform(1,-h/w,0,1,w*.46,60-h*.46)
    c.scale(w/235,.86)
    c.strokeStyle='#d7b570b0';c.lineWidth=1.5
    for(const r of [29,36]){
      c.beginPath();c.arc(0,0,r,0,2*PI);c.stroke()
    }
    for(let n=0;n<24;n++){
      c.rotate(PI/12)
      c.stroke(new Path2D(n%3===0?'M0 -29V-38':'M0 -31V-34'))
    }
    path(c,'M0 -25 L5 -6 L21 0 L5 4 L0 25 L-4 5 L-21 0 L-4 -5Z','#ddc282')
    c.restore()
    path(c,'M0 -3 Q'+(.62*w)+' '+(-h*.68-15)+' '+(w-6)+' '+(-h-9)+' l6 10 L0 4Z',gradient(c,0,0,w,0,'#cbb798','#fff3d4','#f5dcae'))
    for(let i=0;i<4;i++){
      c.strokeStyle='#76543a78';c.lineWidth=.75
      c.stroke(new Path2D('M0 '+(i-3)+' Q'+(.4*w)+' '+(-h*.41-9+i)+' '+(w-7)+' '+(-h-9+2*i)))
    }
    c.restore()
  }
  cover(-1);cover(1)
  path(c,'M-12 1Q0 7 12 1V148Q0 154 -12 148Z',gradient(c,-12,0,24,0,'#122824','#536459','#0b211e'))
  c.fillStyle='#d3ae70';c.fillRect(-10,20,20,3);c.fillRect(-10,27,20,1)
  // Each page turns around the spine, the free corners curling after it.
  for(let n=0;n<4;n++){
    const a=ramp(p.f,.425+n*.042,.56+n*.042)
    if(!a||a===1||p.open<.3)continue
    const phase=angle*(1-2*a),ex=230*sin(phase),ey=-220*cos(phase)
    const curl=50*sin(a*PI)
    c.beginPath();c.moveTo(0,-3)
    c.quadraticCurveTo(ex*.5+curl,ey*.5-40,ex,ey)
    c.quadraticCurveTo(ex*.82,ey+40,ex*.86,ey+64)
    c.quadraticCurveTo(ex*.5+curl,ey*.5-12,0,-3)
    c.fillStyle=gradient(c,0,0,ex,ey,'#ad8660','#fff7df','#ffeab0')
    c.fill()
  }
  c.restore()
  c.save()
  c.shadowColor='#100c09ac';c.shadowBlur=8;c.shadowOffsetY=5
  c.drawImage(hands,0,0,400,320,left-56,ly-86,200,160)
  c.drawImage(hands,400,0,480,320,right-190,ry-99,240,160)
  c.restore()
  c.save()
  c.translate(left+43,ly)
  c.strokeStyle='#629885';c.lineWidth=8
  c.stroke(new Path2D('M0 12 Q-9 -30 5 '+(-ly+y-h*.88)))
  c.restore()
  return [x,y-5]
}

function stylusGrip(c:Pen,actor:Character){
  const ink='#542819'
  const fill=actor.skin==='deep'?['#602e23','#884936','#ab674b']:actor.skin==='light'?['#b4694e','#eaa57f','#f8c8a2']:['#934b36','#b86f4d','#d9956a']
  const skin=gradient(c,12,0,90,-68,...fill)
  path(c,'M5 19 Q32 12 45 -10 Q64 -32 81 -34 L110 -30 Q118 -47 98 -63 L55 -76 Q38 -70 27 -50 L-12 -26 Q-10 5 5 19Z',skin,ink,2)
  c.save()
  c.translate(73,-51);c.rotate(.71)
  path(c,'M-130 -1 L-112 -6 H103 Q112 0 103 6 H-112Z',gradient(c,0,-6,0,12,'#548d85','#e7fff8','#87cebf'),'#224f49',1.5)
  path(c,'M-132 0 L-119 -3 V3Z','#17473f')
  c.restore()
  path(c,'M-18 -19 Q22 -52 36 -74 L87 -86 Q94 -87 103 -78 L124 -48 Q128 -39 117 -38 Q109 -40 90 -60 L75 -56 L104 -45 Q117 -27 105 -17 Q97 -6 85 -15 Q80 -5 66 -8 L49 -11 Q21 27 -7 15Z',skin,ink,2.2)
  for(const [x,y] of [[90,-61],[106,-36],[91,-18]]){
    c.save();c.translate(x,y)
    path(c,'M0 0Q-35 1 -43 -10Q-36 2 0 2Z',ink)
    c.restore()
  }
  path(c,'M20 -15 Q44 -63 92 -76 Q52 -76 39 -69Z','#ffe1bf30')
}

export function pen(c:Pen,person:Character,p:Pose,fabric:HTMLCanvasElement){
  const gesture=ramp(p.f,.25,.43)
  const arc=gesture*2*PI
  const x=254+83*p.raise+88*p.draw*cos(arc)-202*p.lift+13*sin(p.t*2.4)+(p.wave?pWave(p):0)
  const y=771-99*p.raise-78*p.draw*sin(arc)-150*p.lift+8*p.breathe-13*p.beat-(p.wave?240*p.raise:0)
  const angle=.26-.32*p.raise-.79*p.lift+.10*sin(p.t*3.65)-.19*p.draw*sin(arc)+(p.wave?-.91*p.raise:0)
  const wrist:Point=[x,y,330]
  sleeve(c,fabric,person,p,[295,482,0],wrist,-1)
  c.save()
  c.translate(x,y)
  oval(c,7,-12,21,20,person.skin==='deep'?'#754332':person.skin==='warm'?'#a25f43':'#c9916a')
  c.rotate(angle);stylusGrip(c,person)
  c.restore()
  const dx=73-132*cos(.71),dy=-51-132*sin(.71)
  return [x+dx*cos(angle)-dy*sin(angle),y+dy*cos(angle)+dx*sin(angle)]
}
function pWave(p:Pose){return p.raise*(-104+54*sin(p.t*5))}
