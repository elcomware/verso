import { period, angle } from './math.ts'
import { copper, dot, ellipse, ink, label, line, paper, tau, teal, type Frame } from './ink.ts'

export function pendulum({c,w,lesson,t,fr}:Frame){
  const {value,step}=lesson, compact=w<745
  const cycle=period(value)
  const text=step==='ask'?'?':cycle.toFixed(2).replace('.',fr?',':'.')
  const x=compact?w/2+24:w*.272, y=56, len=compact?272:322
  const a=angle(value,t),bx=x+Math.sin(a)*len,by=y+Math.cos(a)*len
  line(c,x-123,y-23,x+123,y-23,34,'#104943')
  line(c,x-123,y-29,x+123,y-29,24,'#28796E')
  for(const k of [-1,1]){
    dot(c,x+116*k,y-28,7,'#174C45')
    dot(c,x+116*k,y-29,5,'#F3CA72')
  }
  c.save()
  c.setLineDash([5,8])
  line(c,x,y,x,y+len+46,2,'#94A89D')
  for(const sign of [-1,1]){
    const arc=sign*Math.PI/18
    line(c,x,y,x+Math.sin(arc)*len,y+Math.cos(arc)*len,2,'#94A89D')
  }
  c.restore()
  for(let i=-16;i<=16;i++){
    const theta=i*Math.PI/90
    const tick=(rad:number)=>[x+Math.sin(theta)*rad,y+Math.cos(theta)*rad] as const
    const [u,v]=tick(len+55),[u2,v2]=tick(len+(i%5?62:72))
    line(c,u,v,u2,v2,i%5?2:4,i===0?ink:i%5?'#69948B':teal)
  }
  // A dimension line follows the reference position of the pendulum.
  const left=x-136
  line(c,left,y,left,y+len,2.5,teal)
  for(const yy of [y,y+len])line(c,left-10,yy,left+10,yy,3,teal)
  c.save();c.translate(left,y+len/2);c.rotate(-Math.PI/2)
  c.fillStyle=paper;c.fillRect(-69,-19,138,38)
  label(c,0,0,value+' cm',27)
  c.restore()
  // The trail samples previous points on the same analytic trajectory.
  for(let i=14;i>0;i--){
    const at=t-i*cycle/60
    if(at<0)continue
    const ghost=angle(value,at)
    dot(c,x+len*Math.sin(ghost),y+len*Math.cos(ghost),2+(14-i)*.38,'#CA752A')
  }
  line(c,x,y,bx,by,6,ink)
  dot(c,x,y,17,ink);dot(c,x,y,10,'#E2A344');dot(c,x-2,y-2,4,'#FFF3CA')
  const gold=c.createRadialGradient(bx-14,by-19,2,bx,by,45)
  ;['#FFFCD0','#FFE18A','#F3AC35','#BE5A13','#7D330D','#F6B347'].forEach((v,i)=>gold.addColorStop(i/5,v))
  dot(c,bx,by,46,'#994B19');dot(c,bx,by,45,gold)
  ellipse(c,bx-15,by-22,13,6,'#FFFFEDBA',-.58)
  if(compact){
    label(c,w/2,446,(fr?'Aller-retour':'One cycle')+'   ≈   '+text+' s',31)
    return
  }
  const leftPlot=w*.553,span=Math.min(w*.396,510),mid=leftPlot+span/2
  label(c,mid,74,fr?'Un aller-retour':'One full cycle',Math.min(w*.041,39))
  label(c,mid,155,'≈ '+text+' s',Math.min(64,w*.066),teal)
  const wave=(u:number)=>[leftPlot+span*u,306-68*Math.cos(tau*u)] as const
  line(c,leftPlot,306,leftPlot+span,306,2,'#B2C8BA')
  for(let k=0;k<=4;k++){
    const [x]=wave(k/4)
    line(c,x,233,x,379,1.8,'#CCDCD2')
  }
  function trace(until:number,color:string){
    c.beginPath();c.moveTo(...wave(0))
    for(let i=1;i<=64;i++)c.lineTo(...wave(i/64*until))
    c.strokeStyle=color;c.lineWidth=6;c.stroke()
  }
  const phase=t/cycle%1
  trace(1,'#94BEB0');trace(phase,teal)
  const [u,v]=wave(phase)
  dot(c,u,v,14,paper);dot(c,u,v,10,copper)
  label(c,mid,432,fr?'Temps →':'Time →',26,ink,false)
}
