// Footage-only framing, independent of scene overlays, source trims/audio and
// output size. Existing x/y values are normalized alignment anchors.
export type ClipFraming={x:number;y:number;zoom:number;rotation?:number;fit?:'fill'|'contain'}
export const defaultClipFraming:ClipFraming={x:.5,y:.5,zoom:1}

export function footageTransform(width:number,height:number,sourceWidth:number,sourceHeight:number,crop:ClipFraming=defaultClipFraming){
  const angle=(crop.rotation??0)*Math.PI/180
  const clean=(n:number)=>Math.abs(n)<1e-12?0:n
  const cos=clean(Math.cos(angle)),sin=clean(Math.sin(angle)),c=Math.abs(cos),s=Math.abs(sin)
  const contain=crop.fit==='contain'
  if(!angle&&!contain){
    // Exact historical drawImage calculation. Old projects retain their
    // pixel geometry and do not pick up a new centering/rounding path.
    const scale=Math.max(width/sourceWidth,height/sourceHeight)*crop.zoom
    const w=sourceWidth*scale,h=sourceHeight*scale
    const left=(width-w)*crop.x,top=(height-h)*crop.y
    return {angle,width:w,height:h,left,top,cx:left+w/2,cy:top+h/2,contain}
  }
  const boundWidth=sourceWidth*c+sourceHeight*s,boundHeight=sourceWidth*s+sourceHeight*c
  // For Fill, reverse-rotate the output corners: this is the actual minimum
  // source rectangle required to cover the destination, not merely its AABB.
  const requiredWidth=width*c+height*s,requiredHeight=width*s+height*c
  const scale=(contain?Math.min(width/boundWidth,height/boundHeight):
    Math.max(requiredWidth/sourceWidth,requiredHeight/sourceHeight))*crop.zoom
  const w=sourceWidth*scale,h=sourceHeight*scale
  let dx,dy
  if(contain){
    // Fit aligns the rotated bounding frame to available screen space.
    dx=(width-boundWidth*scale)*(crop.x-.5)
    dy=(height-boundHeight*scale)*(crop.y-.5)
  }else{
    // Translate along the source's rotated axes using only the available
    // margin. Even extreme alignment corners preserve full coverage.
    const x=(requiredWidth-w)*(crop.x-.5),y=(requiredHeight-h)*(crop.y-.5)
    dx=x*cos-y*sin;dy=x*sin+y*cos
  }
  const cx=width/2+dx,cy=height/2+dy
  return {angle,width:w,height:h,left:cx-w/2,top:cy-h/2,cx,cy,contain}
}
