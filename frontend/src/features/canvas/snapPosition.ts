import type { Guides } from './GuideSettings'

type Box={x:number;y:number;w:number;h:number}
type Alignment={position:number;marker?:number}

function nearest(origin:number,extent:number,total:number,targets:number[],radius:number):Alignment {
  let best=radius
  let result:Alignment={position:origin}
  for(const coordinate of targets){
    if(coordinate<0||coordinate>total)continue
    for(const offset of [extent/2,0,extent]){
      const position=coordinate-offset
      const distance=Math.abs(position-origin)
      if(distance>=best||position<0||position+extent>total)continue
      best=distance
      result={position,marker:coordinate/total}
    }
  }
  return result
}

// Work in design pixels. A fixed attraction distance in display pixels
// keeps fine positioning predictable at every zoom level.
export function snapPosition(box:Box,others:Box[],width:number,height:number,scale:number,g:Guides){
  const x=g.vertical.map(n=>n*width),y=g.horizontal.map(n=>n*height)
  x.push(...g.layout.vertical.map(n=>n*width),width/2,0,width)
  y.push(...g.layout.horizontal.map(n=>n*height),height/2,0,height)
  if(g.grid)for(let n=1;n<=9;n++){x.push(width*n/10);y.push(height*n/10)}
  for(const item of others){
    x.push(item.x,item.x+item.w/2,item.x+item.w)
    y.push(item.y,item.y+item.h/2,item.y+item.h)
  }
  return {
    x:nearest(box.x,box.w,width,x,6/scale),
    y:nearest(box.y,box.h,height,y,6/scale),
  }
}
