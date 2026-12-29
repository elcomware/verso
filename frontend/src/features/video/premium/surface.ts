// Compact depth buffer for curved, UV-mapped surfaces. Only rasterise the
// local patch, regardless of the export resolution or WebGL availability.
export type Pen=CanvasRenderingContext2D
export type Vertex={x:number;y:number;z:number;u:number;v:number;light:number}
export function surface(w:number,h:number,read=false){
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  return el.getContext('2d',{willReadFrequently:read})!
}
export function path(c:Pen,d:string,colour:string|CanvasGradient,stroke?:string,width=1){
  const p=new Path2D(d)
  c.fillStyle=colour;c.fill(p)
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
}
export function oval(c:Pen,x:number,y:number,rx:number,ry:number,colour:string|CanvasGradient){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=colour;c.fill()
}
export function gradient(c:Pen,x:number,y:number,w:number,h:number,...colours:string[]){
  const g=c.createLinearGradient(x,y,x+w,y+h)
  colours.forEach((v,i)=>g.addColorStop(i/(colours.length-1),v))
  return g
}

export function raster(width:number,height:number){
  const ctx=surface(width,height,true),out=ctx.createImageData(width,height)
  const colour=out.data,depth=new Float32Array(width*height)
  return (texture:ImageData,nx:number,ny:number,vertex:(u:number,v:number)=>Vertex)=>{
    const src=texture.data,w=texture.width,h=texture.height
    colour.fill(0);depth.fill(-1e5)
    function triangle(a:Vertex,b:Vertex,c:Vertex){
      const x1=b.x-a.x,x2=c.x-a.x,y1=b.y-a.y,y2=c.y-a.y
      const det=x1*y2-x2*y1
      if(Math.abs(det)<.001)return
      const minX=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),maxX=Math.min(width-1,Math.max(a.x,b.x,c.x))
      const minY=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))),maxY=Math.min(height-1,Math.max(a.y,b.y,c.y))
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const i=((x-a.x)*y2-(y-a.y)*x2)/det
        const j=((y-a.y)*x1-(x-a.x)*y1)/det,k=1-i-j
        if(i<-.00001||j<-.00001||k<-.00001)continue
        const z=a.z*k+b.z*i+c.z*j,offset=y*width+x
        if(depth[offset]>=z)continue
        const u=a.u*k+b.u*i+c.u*j,v=a.v*k+b.v*i+c.v*j
        if(u<0||v<0||u>=w-1||v>=h-1)continue
        const q=((u|0)+(v|0)*w)*4,fx=u-(u|0),fy=v-(v|0)
        const l00=(1-fx)*(1-fy),l10=fx*(1-fy),l01=(1-fx)*fy,l11=fx*fy
        const intensity=a.light*k+b.light*i+c.light*j,p=offset*4
        const alpha=src[q+3]*l00+src[q+7]*l10+src[q+w*4+3]*l01+src[q+w*4+7]*l11
        if(alpha<1)continue
        colour[p+3]=alpha
        for(let n=0;n<3;n++){
          const r=q+n
          colour[p+n]=(src[r]*l00+src[r+4]*l10+src[r+w*4]*l01+src[r+w*4+4]*l11)*intensity
        }
        depth[offset]=z
      }
    }
    const row:Vertex[]=[]
    for(let y=0;y<=ny;y++){
      let left:Vertex|undefined
      for(let x=0;x<=nx;x++){
        const top=row[x],v=vertex(x/nx,y/ny)
        if(x&&y&&left){triangle(left,top,v);triangle(left,row[x-1],v)}
        row[x]=v;left=top
      }
    }
    ctx.putImageData(out,0,0)
    return ctx.canvas
  }
}
