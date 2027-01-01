const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
export const boardGap=24,boardPadding=24,boardCaption=38
export function boardZoom(value:number){return Number.isFinite(value)?clamp(value,.6,3):1}
export function boardGeometry(count:number,pageW:number,pageH:number,viewportW:number,viewportH:number){
  const total=Math.max(1,count),ratio=pageH/pageW
  const maxColumns=Math.min(total,viewportW<=520?2:8)
  let best={columns:1,width:116,height:116*ratio}
  for(let columns=1;columns<=maxColumns;columns++){
    const rows=Math.ceil(total/columns)
    const fitWidth=(viewportW-boardPadding*2-boardGap*(columns-1))/columns
    const fitHeight=(viewportH-boardPadding*2-boardGap*(rows-1)-boardCaption*rows)/rows/ratio
    const width=Math.floor(clamp(Math.min(fitWidth,fitHeight),116,360))
    // For large documents which cannot fit at the minimum legible size,
    // favour more columns, while allowing viewport scrolling.
    const horizontal=columns*width+boardGap*(columns-1)+boardPadding*2<=viewportW
    if(width>best.width||(width===best.width&&width===116&&horizontal&&columns>best.columns))
      best={columns,width,height:width*ratio}
  }
  return best
}
export function boardNext(index:number,total:number,columns:number,key:string){
  const next=({ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index-columns,ArrowDown:index+columns,Home:0,End:total-1} as Record<string,number>)[key]
  return next===undefined?undefined:clamp(next,0,Math.max(0,total-1))
}
