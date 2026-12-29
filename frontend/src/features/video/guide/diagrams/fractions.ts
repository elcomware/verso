import { wedge } from './math.ts'
import { dot, ease, ellipse, ink, label, line, ramp, tau, teal, type Frame, type Pen } from './ink.ts'

// Draw the food once at the final pixel size. The moving wedges are cut from
// the same surface so toppings always meet when the slices come together.
// Keep thumbnail sampling independent of the monitor resolution. Each
// surface renders the same source pixels after resizing or scrubbing.
const baked=new WeakMap<Pen,HTMLCanvasElement>()
function pizza(ctx:Pen,pixels:number){
  const size=Math.max(96,Math.ceil(pixels))
  const current=baked.get(ctx)
  if(current?.width===size)return current
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')!
  c.scale(canvas.width/400,canvas.width/400)
  c.translate(200,200)
  const crust=c.createRadialGradient(-4,-6,153,0,0,200)
  crust.addColorStop(0,'#893914');crust.addColorStop(.52,'#EC9131')
  crust.addColorStop(.7,'#FFCB6E');crust.addColorStop(.94,'#D56A1A');crust.addColorStop(1,'#8D3A13')
  dot(c,0,0,200,crust)
  // The seeded texture belongs to the illustration, never to clock time.
  let seed=37
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let i=0;i<170;i++){
    const a=tau*random(),r=174+23*random()
    ellipse(c,r*Math.cos(a),r*Math.sin(a),.65+2*random(),1+random()*6,
      i%4?'#7C210B68':'#FFF1AE91',a)
  }
  dot(c,0,0,174,'#C24517')
  c.beginPath()
  for(let i=0;i<96;i++){
    const a=i*tau/96,r=164+random()*10
    c.lineTo(Math.cos(a)*r,Math.sin(a)*r)
  }
  c.closePath()
  c.fillStyle=ramp(c.createLinearGradient(-84,-110,66,183),'#FFDD82','#FFBC45','#F5A229')
  c.fill()
  for(let i=0;i<190;i++){
    const a=tau*random(),r=Math.sqrt(random())*158
    ellipse(c,r*Math.cos(a),r*Math.sin(a),random()*13,random()*7,i%3?'#FFF4AC88':'#CF451848',a)
  }
  for(let i=0;i<15;i++){
    const a=(i<10?i/10:(i+.3)/5)*tau+.13
    const r=(i<10?124:59)+14*random()
    const x=r*Math.cos(a),y=r*Math.sin(a)
    dot(c,x+1,y+4,22,'#9D380F77')
    dot(c,x,y,22,'#B22E16')
    dot(c,x,y-1,20,ramp(c.createLinearGradient(x-17,y-14,x+9,y+14),'#FF752A','#E84519','#CB2615'))
    dot(c,x,y,14,'#BE3116')
    for(let j=0;j<5;j++){
      const s=tau*j/5+a
      ellipse(c,x+10*Math.cos(s),y+10*Math.sin(s),5,2,'#FFAA57',s+.45)
    }
    const b=a+.24,rad=r-10
    dot(c,Math.cos(b)*rad,Math.sin(b)*rad,13,'#FFF2C4')
    dot(c,Math.cos(b)*rad-4,Math.sin(b)*rad-5,6,'#FFFFEC')
  }
  for(let i=0;i<13;i++){
    const a=i*2.4+.51,r=Math.sqrt(i/13)*145
    c.save()
    c.translate(r*Math.cos(a),r*Math.sin(a))
    c.rotate(3*a)
    c.beginPath()
    c.moveTo(0,20);c.bezierCurveTo(-17,7,-10,-13,1,-19)
    c.bezierCurveTo(12,-6,15,9,0,20)
    c.fillStyle=ramp(c.createLinearGradient(-7,0,7,0),'#4D8F2A','#74AB3C','#1F612B')
    c.fill()
    line(c,0,-15,-1,20,1.4,'#DAE985')
    c.restore()
  }
  for(let i=0;i<170;i++){
    const a=random()*tau,r=Math.sqrt(random())*165
    ellipse(c,Math.cos(a)*r,Math.sin(a)*r,1,random()*4,i%3?'#66300888':'#14471CA6',a*8)
  }
  baked.set(ctx,canvas)
  return canvas
}
function sector(c:Pen,start:number,end:number,r:number){
  c.beginPath();c.moveTo(0,0);c.arc(0,0,r,start,end);c.closePath()
}
export function fractions({c,w,lesson,scale,fr,p}:Frame){
  const {step,value,total}=lesson
  const compact=w<730, r=compact?144:184, x=compact?w/2:w/2-Math.min(w*.167,206)
  const y=compact?184:232
  const food=pizza(c,r*2*scale)
  c.save()
  c.translate(x,y)
  dot(c,3,10,r*1.22,'#27483821')
  dot(c,0,3,r*1.22,'#40625F')
  dot(c,0,0,r*1.22,ramp(c.createLinearGradient(-r,-r,r,r),'#FAFCED','#BFDCCA','#69A89F'))
  dot(c,0,0,r*1.18,'#297970')
  dot(c,0,0,r*1.164,'#EDF2DA')
  dot(c,0,0,r*1.135,ramp(c.createLinearGradient(0,-r,0,r),'#8ABEB0','#F7F8E7','#FFFFFF'))
  const progress=step==='check'?1:ease(p/.72)
  const shown=step==='ask'?value:Math.min(value,Math.floor(progress*value+.5))
  for(let i=0;i<total;i++){
    const {start,end}=wedge(i,total),a=(start+end)/2
    const highlighted=i<value
    const rise=highlighted?(step==='ask'?.67+.33*ease(p/.8):ease(progress*value-i)):0
    const spread=r*(.025+rise*.078)
    c.save()
    c.translate(Math.cos(a)*spread,Math.sin(a)*spread)
    c.save()
    c.translate(0,3+rise*4)
    sector(c,start,end,r);c.fillStyle='#99421D';c.fill()
    c.restore()
    c.save()
    sector(c,start,end,r);c.clip()
    c.drawImage(food,-r,-r,r*2,r*2)
    if(!highlighted || rise<1){
      c.fillStyle='rgba(250,247,238,'+(.76*(1-rise))+')'
      c.fillRect(-r,-r,r*2,r*2)
    }
    c.restore()
    sector(c,start,end,r)
    c.strokeStyle=highlighted&&rise>.38?'#7D3211':'#A68253'
    c.lineWidth=1.2
    c.stroke()
    c.restore()
  }
  c.restore()
  const top=step==='ask'?'?':String(shown)
  if(compact){
    const count=(total.toString().length+top.length-2)*10
    label(c,w/2-33-count,428,top,53,teal)
    line(c,w/2-12,451,w/2+12,403,4,ink)
    label(c,w/2+33+count,428,String(total),53)
  }else{
    const xx=w/2+Math.min(w*.305,307)
    const font=Math.min(102,w*.127)
    label(c,xx,63,fr?'Parts choisies':'Chosen slices',Math.min(32,w*.036),teal)
    label(c,xx,164,top,font,teal)
    line(c,xx-font*.74,230,xx+font*.74,230,6,ink)
    label(c,xx,306,String(total),font)
    label(c,xx,405,fr?'Parts au total':'Total slices',Math.min(32,w*.036))
  }
}
