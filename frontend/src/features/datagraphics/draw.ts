import type {Item} from '../rendering/scene.ts'
import type {Chart,Block,Connector} from './model.ts'
import type {Point} from './route.ts'

type Pen=CanvasRenderingContext2D
function chart(c:Pen,g:Chart,w:number,h:number,ink:string,fr:boolean){
  if(g.showLabels!==undefined||g.axisTicks!==undefined||g.axisMax!==undefined||g.labelSize!==undefined)
    return styledChart(c,g,w,h,ink,fr)
  const column=g.layout==='columns'
  const max=Math.max(1,...g.rows.map(r=>r.value))
  const fmt=new Intl.NumberFormat(fr?'fr':'en',{maximumFractionDigits:3})
  const step=(column?w:h)/g.rows.length
  const font=Math.min(28,step*.35,w*.038,h*.105)
  c.font='500 '+font+'px Inter,sans-serif'
  c.textBaseline='middle'
  const left=column?0:w*.25
  const length=column?h-font*3:w-left-(g.values?w*.16:0)
  if(g.grid){
    c.save()
    c.fillStyle=ink
    c.globalAlpha*=.19
    for(let i=0;i<=4;i++){
      if(column)c.fillRect(0,h-font*1.5-length*i/4,w,1.5)
      else c.fillRect(left+length*i/4,0,1.5,h)
    }
    c.restore()
  }
  g.rows.forEach(({label,value,colour},i)=>{
    const middle=(i+.5)*step
    const bar=length*value/max
    c.fillStyle=colour
    if(column){
      const bottom=h-font*1.5
      c.fillRect(middle-step*.32,bottom-bar,step*.64,bar)
      c.fillStyle=ink
      c.textAlign='center'
      c.fillText(label,middle,h-font*.65,step*.92)
      if(g.values)c.fillText(fmt.format(value),middle,bottom-bar-font*.72,step*.94)
    }else{
      c.fillRect(left,middle-step*.33,bar,step*.66)
      c.fillStyle=ink
      c.textAlign='left'
      c.fillText(label,0,middle,left-font*.4)
      if(g.values)c.fillText(fmt.format(value),left+bar+font*.35,middle,w*.15)
    }
  })
}
// The original chart geometry is intentionally retained for existing projects.
// Explicit presentation options use a plot safe area with real numeric ticks.
function styledChart(c:Pen,g:Chart,w:number,h:number,ink:string,fr:boolean){
  const column=g.layout==='columns',labels=g.showLabels!==false,ticks=!!g.axisTicks
  const max=g.axisMax??Math.max(1,...g.rows.map(r=>r.value))
  const fmt=new Intl.NumberFormat(fr?'fr':'en',{maximumFractionDigits:3})
  const tickFormat=new Intl.NumberFormat(fr?'fr':'en',{notation:'compact',maximumFractionDigits:1})
  const font=Math.max(1,Math.min(g.labelSize??28,(column?w:h)/g.rows.length*.30,w*.055,h*.115))
  const left=column?(ticks?Math.min(w*.23,font*4):0):(labels?w*.25:font*.35)
  const right=column?w:Math.max(left+1,w-(g.values?w*.16:font*.55))
  const top=column?(g.values?font*1.4:font*.35):0
  const bottom=Math.max(top+1,h-(column?(labels?font*1.5:font*.35):(ticks?font*1.85:0)))
  const length=column?bottom-top:right-left,step=(column?right-left:bottom-top)/g.rows.length
  c.font='500 '+font+'px Inter,sans-serif';c.textBaseline='middle';c.fillStyle=ink
  for(let i=0;i<=4;i++){
    const fraction=i/4,x=left+length*fraction,y=bottom-length*fraction
    if(g.grid){c.save();c.globalAlpha*=.19;if(column)c.fillRect(left,y,right-left,1.5);else c.fillRect(x,top,1.5,bottom-top);c.restore()}
    if(ticks){
      c.font='500 '+font*.85+'px Inter,sans-serif';c.fillStyle=ink
      if(column){c.textAlign='right';c.fillText(tickFormat.format(max*fraction),left-font*.3,y,Math.max(1,left-font*.5))}
      else {c.textAlign=i===0?'left':i===4?'right':'center';c.fillText(tickFormat.format(max*fraction),x,bottom+font*.8,Math.max(1,length/4))}
      c.font='500 '+font+'px Inter,sans-serif'
    }
  }
  g.rows.forEach(({label,value,colour},i)=>{
    const middle=(column?left:top)+(i+.5)*step,bar=length*value/max
    c.fillStyle=colour
    if(column){
      c.fillRect(middle-step*.32,bottom-bar,step*.64,bar);c.fillStyle=ink;c.textAlign='center'
      if(labels)c.fillText(label,middle,bottom+font*.85,step*.92)
      if(g.values)c.fillText(fmt.format(value),middle,bottom-bar-font*.65,step*.94)
    }else{
      c.fillRect(left,middle-step*.33,bar,step*.66);c.fillStyle=ink;c.textAlign='left'
      if(labels)c.fillText(label,0,middle,Math.max(1,left-font*.4))
      if(g.values)c.fillText(fmt.format(value),left+bar+font*.25,middle,Math.max(1,w-right-font*.25))
    }
  })
}
function block(c:Pen,g:Block,w:number,h:number,ink:string){
  c.beginPath()
  if(g.shape==='decision'){
    c.moveTo(w/2,0);c.lineTo(w,h/2);c.lineTo(w/2,h);c.lineTo(0,h/2)
  }else if(g.shape==='data'){
    c.moveTo(.12*w,0);c.lineTo(w,0);c.lineTo(.88*w,h);c.lineTo(0,h)
  }else c.roundRect(0,0,w,h,g.shape==='terminal'?h/2:Math.min(9,h/5))
  c.closePath()
  c.fillStyle=ink
  c.fill()
  const rgb=parseInt(ink.slice(1),16)
  c.fillStyle=.299*(rgb>>16)+.587*(rgb>>8&255)+.114*(rgb&255)>147?'#10271f':'#ffffff'
  c.textBaseline='middle'
  c.textAlign='center'
  c.font='600 '+Math.min(g.labelSize??32,h*.36,w*.17)+'px Inter,sans-serif'
  c.fillText(g.label,w/2,h/2,w*(g.shape==='decision'?.62:.75))
}

function edge(c:Pen,g:Connector,points:Point[],ink:string){
  if(points.length<2)return
  const width=g.lineWidth??4
  c.lineWidth=width
  if(g.lineStyle==='dashed')c.setLineDash([width*3,width*2])
  else if(g.lineStyle==='dotted'){c.setLineDash([0,width*2.5]);c.lineCap='round'}
  c.strokeStyle=c.fillStyle=ink
  c.lineJoin='round'
  c.beginPath()
  points.forEach(p=>c.lineTo(p.x,p.y))
  c.stroke()
  if(g.lineStyle==='dashed'||g.lineStyle==='dotted')c.setLineDash([])
  const arrow=(p:Point,other:Point)=>{
    c.save()
    c.translate(p.x,p.y)
    c.rotate(Math.atan2(p.y-other.y,p.x-other.x))
    c.beginPath()
    const length=Math.max(15,width*2.4),half=Math.max(8,width*1.3)
    c.moveTo(0,0);c.lineTo(-length,-half);c.lineTo(-length,half)
    c.fill()
    c.restore()
  }
  if(g.arrow!=='none')arrow(points.at(-1)!,points.at(-2)!)
  if(g.arrow==='both')arrow(points[0],points[1])
  if(g.label){
    let x=(points[0].x+points.at(-1)!.x)/2,y=(points[0].y+points.at(-1)!.y)/2
    if(g.fromPort||g.toPort||g.avoidShapes){
      // Label follows the real route, including a user-selected elbow.
      const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y))
      let distance=lengths.reduce((sum,v)=>sum+v,0)/2
      for(let i=0;i<lengths.length;i++){
        if(distance<=lengths[i]&&lengths[i]>0){const q=points[i],r=points[i+1],f=distance/lengths[i];x=q.x+(r.x-q.x)*f;y=q.y+(r.y-q.y)*f;break}
        distance-=lengths[i]
      }
    }
    const font=g.labelSize??22
    c.font='600 '+font+'px Inter,sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    const size=Math.min(160,c.measureText(g.label).width+16)
    c.fillStyle='#ffffff'
    const boxHeight=g.labelSize===undefined?30:font+8
    c.fillRect(x-size/2,y-boxHeight/2,size,boxHeight)
    c.fillStyle='#10271f'
    c.fillText(g.label,x,y,size-12)
  }
}
export function drawGraphic(c:Pen,item:Item){
  const {l,w,h,ink}=item,g=l.visual!
  if(g.kind==='chart')chart(c,g,w,h,ink,item.language==='fr')
  else if(g.kind==='block')block(c,g,w,h,ink)
  else edge(c,g,item.route??[],ink)
}
