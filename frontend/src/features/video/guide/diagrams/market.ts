import { quantity } from './math.ts'
import { copper, dot, ease, ellipse, ink, label, line, paper, ramp, teal, type Frame, type Pen } from './ink.ts'

function orange(c:Pen,x:number,y:number,r:number){
  if(!r)return
  ellipse(c,x,y+r*.82,r*.81,r*.21,'#8F4E2026')
  dot(c,x,y,r,ramp(c.createRadialGradient(x-r*.46,y-r*.55,0,x,y,r),'#FFE581','#FFB22C','#F78B0C','#DB550C'))
  ellipse(c,x+r*.3,y-r,r*.47,r*.20,'#2D7452',-.46)
  ellipse(c,x-r*.35,y-r*.56,r*.26,r*.10,'#FFF3BA',-.57)
}
export function market({c,w,lesson,p,fr}:Frame){
  const compact=w<785, {total,value:price,step}=lesson
  const qty=quantity(price,total)
  const left=compact?w*.18:w*.118, span=compact?w*.755:w*.466
  const height=compact?242:332, y=40+height, x=left+span*qty/total,mark=y-height*price/total
  const across=step==='check'?1:ease((p-.03)/.3)
  const down=step==='ask'?0:step==='check'?1:ease((p-.33)/.3)
  const reveal=step==='check'?1:step==='ask'?0:ease((p-.62)/.15)
  for(let i=1;i<=total;i++){
    const xx=left+span*i/total,yy=y-height*i/total
    line(c,xx,40,xx,y,1.5,'#BDD1C67F')
    line(c,left,yy,left+span,yy,1.5,'#BDD1C67F')
    if(i%2===0){
      if(Math.abs(xx-x)>37||!reveal)label(c,xx,y+27,String(i),22)
      if(Math.abs(yy-mark)>30)label(c,left-27,yy,String(i),22)
    }
  }
  line(c,left,y,left+span+10,y,3,ink)
  line(c,left,y,left,28,3,ink)
  label(c,left-24,y+25,'0',22)
  line(c,left,40,left+span,y,8,teal)
  const x1=left+(x-left)*across
  c.save();c.setLineDash([7,7])
  line(c,left,mark,x1,mark,4,copper)
  if(down)line(c,x,mark,x,mark+(y-mark)*down,4,copper)
  c.restore()
  dot(c,left-26,mark,20,copper)
  label(c,left-26,mark,String(price),24,'#FFFFFF')
  dot(c,x1,mark,14,paper);dot(c,x1,mark,9,copper)
  if(reveal){
    dot(c,x,y+27,20,copper)
    label(c,x,y+27,String(qty),24,'#FFFFFF')
  }
  c.save();c.translate(left-62,40+height/2);c.rotate(-Math.PI/2)
  label(c,0,0,fr?'Prix':'Price',26); c.restore()
  label(c,left+span/2,y+64,fr?'Quantité':'Quantity',26)
  const cx=compact?w/2:w*.795,cy=compact?423:240
  if(!compact){
    label(c,cx,87,fr?'Quantité demandée':'Quantity demanded',Math.min(w*.031,33))
    label(c,cx,172,reveal?String(qty):'?',76,copper)
  }
  const unit=compact?Math.min(51,w*.085):Math.min(70,w*.074)
  const columns=compact?10:5
  for(let i=0;i<total;i++){
    const x=cx+(i%columns-(columns-1)/2)*unit
    const yy=cy+(compact?0:30+Math.floor(i/5)*unit*1.1)
    dot(c,x,yy,unit*.412,'#D9E6DC')
    if(i<qty&&reveal)orange(c,x,yy,unit*.412*ease(reveal*2-i/qty))
  }
}
