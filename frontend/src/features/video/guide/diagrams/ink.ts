import type { Lesson } from '../lesson.ts'

export type Pen=CanvasRenderingContext2D
export type Frame={c:Pen; w:number; lesson:Lesson; fr:boolean; scale:number; t:number; p:number}
export const ink='#123734', teal='#087668', paper='#FAF7EE', copper='#A44324', tau=2*Math.PI
export const limit=(n:number)=>Math.min(1,Math.max(0,n))
export function ease(x:number){
  const t=limit(x)
  return t*t*(3-2*t)
}
export function ellipse(c:Pen,x:number,y:number,rx:number,ry:number,color:string|CanvasGradient,angle=0){
  c.beginPath()
  c.ellipse(x,y,rx,ry,angle,0,tau)
  c.fillStyle=color
  c.fill()
}
export function dot(c:Pen,x:number,y:number,r:number,color:string|CanvasGradient){
  ellipse(c,x,y,r,r,color)
}
export function line(c:Pen,x:number,y:number,x2:number,y2:number,width:number,color:string){
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(x2,y2)
  c.lineWidth=width
  c.strokeStyle=color
  c.stroke()
}
export function label(c:Pen,x:number,y:number,text:string,size:number,color=ink,strong=true){
  c.fillStyle=color
  c.font=(strong?'700 ':'400 ')+size+'px DM, sans-serif'
  c.fillText(text,x,y)
}
export function ramp(gradient:CanvasGradient,...colours:string[]){
  colours.forEach((color,i)=>gradient.addColorStop(i/(colours.length-1),color))
  return gradient
}
