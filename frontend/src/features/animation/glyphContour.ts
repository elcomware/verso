import {distance,type InkContour,type InkPoint} from './strokeMeasure.ts'

// Marching squares. Each pair names the entry and exit edges of a cell,
// clockwise from the top. Keep both sides of a disconnected cell separate.
const cases=[
  [], [0,3], [1,0], [1,3],
  [2,1], [0,3,2,1], [2,0], [2,3],
  [3,2], [0,2], [1,0,3,2], [1,2],
  [3,1], [0,1], [3,0], [],
]

// Raster has a transparent gutter so each contour closes, including counters,
// accents and detached marks. Locate edge crossings at half coverage instead
// of snapping to the nearest pixel, then convert back to design coordinates.
export function alphaContours(
  pixels:Uint8ClampedArray,width:number,height:number,scale:number,x0:number,y0:number,
):InkContour[] {
  const links=new Map<number,number>()
  const alpha=(i:number)=>pixels[i*4+3]
  for(let y=0;y<height-1;y++)for(let x=0;x<width-1;x++){
    const i=y*width+x
    const mask=+(alpha(i)>=128)+2*+(alpha(i+1)>=128)+4*+(alpha(i+1+width)>=128)+8*+(alpha(i+width)>=128)
    if(!mask||mask===15)continue
    // Horizontal and vertical edges share identifiers across adjacent cells.
    const edge=[i*2,(i+1)*2+1,(i+width)*2,i*2+1]
    const pairs=cases[mask]
    for(let j=0;j<pairs.length;j+=2)links.set(edge[pairs[j]],edge[pairs[j+1]])
  }
  function point(edge:number):InkPoint {
    const i=edge>>1,vertical=edge&1,a=alpha(i),b=alpha(i+(vertical?width:1))
    const t=(127.5-a)/(b-a)
    return {
      x:(i%width+.5+(vertical?0:t))/scale-x0,
      y:(Math.floor(i/width)+.5+(vertical?t:0))/scale-y0,
    }
  }
  const paths:InkContour[]=[]
  for(const start of links.keys()){
    let at=start,length=0
    const points=[point(start)]
    while(links.has(at)){
      const next=links.get(at)!
      links.delete(at)
      const target=point(next)
      length+=distance(points[points.length-1],target)
      points.push(target)
      at=next
    }
    if(length>0)paths.push({points,length})
  }
  return paths.sort((a,b)=>b.length-a.length)
}
