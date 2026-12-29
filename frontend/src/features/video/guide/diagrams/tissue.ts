import { dot, ease, ellipse, ink, label, line, ramp, teal, type Frame, type Pen } from './ink.ts'

// One continuous edge is shared by neighbouring cells once they settle.
function edge(i:number){return Math.sin(i*2.43)*.035}
function cell(c:Pen,i:number,w:number,h:number,now:number){
  const r=w*.5,top=h*-.5,bottom=h*.5,dy=edge(i)*h
  const next=edge(i+1)*h
  c.beginPath()
  c.moveTo(-r,top+dy+9)
  c.quadraticCurveTo(-r,top+dy,-r+8,top+dy)
  c.bezierCurveTo(-r*.35,top+dy-7,r*.38,top+next-7,r-8,top+next)
  c.quadraticCurveTo(r,top+next,r,top+next+9)
  c.bezierCurveTo(r*(1+edge(i+1)*3),-h*.14,r*(1-edge(i+1)*3),h*.14,r,bottom-8)
  c.quadraticCurveTo(r,bottom,r-8,bottom)
  c.lineTo(-r+8,bottom); c.quadraticCurveTo(-r,bottom,-r,bottom-8)
  c.bezierCurveTo(-r*(1+edge(i)*3),h*.14,-r*(1-edge(i)*3),-h*.14,-r,top+dy+9)
  const colours=['#AEEDDB','#96D8CE','#80CCC4']
  c.fillStyle=ramp(c.createLinearGradient(0,top,0,bottom),'#EDFFEC',colours[i%3],'#5EB9B0')
  c.fill();c.lineWidth=2.5;c.strokeStyle='#196C69';c.stroke()
  c.save();c.clip()
  for(let j=0;j<22;j++){
    const x=Math.sin(j*2.5+i)*r*.82,y=Math.cos(j*7.6+i)*h*.425
    dot(c,x,y,r*(.028+.018*(j%3)),j%2?'#F7FFFFAC':'#10605E42')
  }
  // Stylised organelles in the cytoplasm.
  for(let j=0;j<3;j++){
    c.save()
    c.translate(r*[-.52,.4,.44][j],h*[-.23,-.32,.35][j]+Math.sin(i+j+now)*.87)
    c.rotate(i+j*2)
    ellipse(c,0,0,w*.093,w*.044,'#B35129')
    ellipse(c,0,0,w*.082,w*.033,'#F8AF56')
    line(c,-w*.032,-w*.028,0,w*.007,1.9,'#B35129')
    line(c,w*.03,w*.028,w*.017,0,1.9,'#B35129')
    c.restore()
  }
  const nx=r*.12*Math.sin(i),ny=h*(.05+.04*Math.cos(i*2.53)),rad=w*.26
  const blue=ramp(c.createRadialGradient(nx-rad*.42,ny-rad*.48,0,nx,ny,rad*1.12),
    '#D5CCF4','#A09BDE','#625BA6','#343775')
  ellipse(c,nx,ny,rad,rad*1.13,blue,.1*Math.cos(i))
  dot(c,nx+rad*.24,ny+rad*.06,rad*.34,'#493774')
  dot(c,nx+rad*.16,ny-rad*.04,rad*.16,'#7968B3')
  for(let j=0;j<12;j++)dot(c,nx+rad*.75*Math.cos(j*1.56),ny+rad*.67*Math.sin(j*1.8),rad*.058,'#E9DFFA99')
  c.restore()
}
export function tissue({c,w,lesson,p,t,fr}:Frame){
  const {value:n,step}=lesson
  const unit=Math.min(157,w*.812/n), height=Math.min(225,unit*1.54+55)
  const joined=step==='ask'?0:step==='check'?1:ease((p-.045)/.665)
  const spacing=unit*(1.155-.155*joined)
  const y=236
  // All cells remain visible for counting. The lower band marks the base.
  c.save();c.globalAlpha=joined
  const inset=(w-unit*n)/2, base=y+height/2+7
  line(c,inset,base,w-inset,base,8,'#356B74')
  line(c,inset,base+8,w-inset,base+8,4,'#88BBB6')
  c.restore()
  const selected=Math.floor(n*.36)
  let leaderX=0,leaderY=0
  for(let i=0;i<n;i++){
    const x=w/2+(i-(n-1)/2)*spacing
    const cy=y+(1-joined)*height*(.106*Math.cos(2.91*i)+.027*Math.sin(t*1.5+i))
    c.save();c.translate(x,cy)
    cell(c,i,unit,height,t)
    c.restore()
    if(i===selected){leaderX=x;leaderY=cy-height*.5+10}
  }
  line(c,leaderX,69,leaderX,leaderY,2.5,ink);dot(c,leaderX,leaderY,5,ink)
  label(c,leaderX,41,fr?'Cellule':'Cell',32)
  const lower=y+height/2+36
  c.save()
  c.globalAlpha=ease((joined-.55)/.45)
  line(c,inset,lower,w-inset,lower,2.5,teal)
  for(const x of [inset,w-inset])line(c,x,lower-12,x,lower,2.5,teal)
  line(c,w/2,lower,w/2,408,2.5,teal)
  label(c,w/2,439,fr?'Tissu de revêtement':'Lining tissue',31,teal)
  c.restore()
}
