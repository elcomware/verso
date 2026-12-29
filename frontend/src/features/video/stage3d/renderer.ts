import {portraitLight} from './portraitLight'
import { materials,mesh,norm,mul, type Camera,type Lights,type Mesh,type V,type World } from './geometry'

const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 rx;
layout(location=3) in vec4 ry;
layout(location=4) in vec4 rz;
layout(location=5) in vec4 pigment;
uniform vec2 clothGrid;
uniform vec3 eye, right, up, front;
out vec3 world,N,local;
flat out vec4 base;
void main(){
  mat3 m=transpose(mat3(rx.xyz,ry.xyz,rz.xyz));
  world=m*position+vec3(rx.w,ry.w,rz.w);
  local=position;
  if(clothGrid.x>0.){
    float col=mod(float(gl_VertexID),clothGrid.x);
    float row=floor(float(gl_VertexID)/clothGrid.x);
    local=vec3(col/(clothGrid.x-1.)*.335,row/clothGrid.y*.69,0.);
  }
  N=normalize(m*(normal/max(vec3(.0000001),vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])))));
  base=pigment;
  vec3 d=world-eye;
  float z=dot(d,front);
  gl_Position=vec4(dot(d,right),dot(d,up),z*1.001-.10,z);
}`
const fs=`#version 300 es
precision highp float;
uniform vec3 eye, sun, sky, lamp, mist;
uniform float power;
uniform int portrait;
in vec3 world,N,local;
flat in vec4 base;
out vec4 frag;
${portraitLight}
void main(){
  if(base.w<0.) {
    frag=vec4(base.rgb,-base.w*(1.-smoothstep(.15,.5,length(local.xz))));
    return;
  }
  vec3 n=normalize(N),v=normalize(eye-world);
  if(portrait!=0){
    frag=vec4(characterLight(n,v,local,base,portrait),1.);
    return;
  }
  vec3 l=normalize(vec3(-.7,.86,.58)),b=normalize(vec3(.6,.65,-.8));
  vec3 light=lamp-world;
  float strength=power/(1.+dot(light,light)*.53);
  vec3 key=sky*(.43+.24*n.y)+sun*max(0.,dot(n,l))*.77;
  key+=vec3(.19,.105,.064)*max(0.,-n.y);
  key+=mix(sky,sun,.5)*max(0.,dot(n,b))*.46;
  key+=strength*(.15+max(0.,dot(n,normalize(light))))*vec3(1.45,.87,.31);
  float rim=pow(1.-abs(dot(n,v)),3.);
  vec3 col=base.rgb*key;
  float gloss=pow(max(0.,dot(n,normalize(l+v))),38.);
  col+=.34*gloss*sun+rim*(.11*sky+.29*sun*max(0.,dot(b,n)));
  col+=vec3(1.,.7,.31)*strength*pow(max(0.,dot(n,normalize(normalize(light)+v))),20.)*.42;
  if(base.w>=4.) {
    // Broad diffuse response for cloth and skin. Preserve the original
    // metal finish for mechanical actors and other sets.
    col=mix(base.rgb*key,col,.19);
    col=mix(col,base.rgb,min(1.,base.w-4.));
  } else {
    col=mix(col,base.rgb,min(1.,base.w));
    col+=max(base.w-1.,0.)*vec3(.7,.42,.15);
  }
  col=mix(col,mist,smoothstep(9.,42.,length(eye-world))*.62);
  frag=vec4(col,1.);
}`
type GL=WebGL2RenderingContext
function shader(gl:GL,type:number,source:string){
  const result=gl.createShader(type)!
  gl.shaderSource(result,source);gl.compileShader(result)
  if(!gl.getShaderParameter(result,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(result)??'Shader compilation failed')
  return result
}
function pipeline(){
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,depth:true})
  if(!gl)return null
  // CPU-backed GL can cost more than our small z-buffer on previews.
  // Only inspect this once per context. Full-resolution output retains
  // the shader and antialiasing when they are available.
  const rendererInfo=gl.getExtension('WEBGL_debug_renderer_info')
  const emulated=rendererInfo&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(
    gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL))
  // Lost contexts invalidate every program and VAO. Draw via the CPU until
  // the browser can recover, then build the pipeline again on the next shot.
  canvas.addEventListener('webglcontextlost', event=>event.preventDefault())
  canvas.addEventListener('webglcontextrestored', ()=>{ gpu=undefined },{once:true})
  const program=gl.createProgram()!
  gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vs))
  gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,fs))
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('3D lighting program unavailable')
  gl.useProgram(program)
  const buffers=new Map<string,ReturnType<typeof geometry>>()
  // One reusable VAO per sleeve topology. Only positions and normals
  // change as a character moves, never the grid or the shader.
  const skins=new Map<Uint16Array,ReturnType<typeof geometry>>()
  // bufferData copies its input. Reuse one growing upload array across
  // all instance batches instead of allocating a typed array for each draw.
  let instances=new Float32Array(0)
  const locations=Object.fromEntries(['eye','right','up','front','sky','sun','lamp','power','mist','portrait','clothGrid'].map(k=>[k,gl.getUniformLocation(program,k)]))
  function geometry({vertices,indices}:Mesh,dynamic=false){
    const vao=gl!.createVertexArray()!
    gl!.bindVertexArray(vao)
    const stream=gl!.createBuffer()!
    const surface=gl!.createBuffer()!
    gl!.bindBuffer(gl!.ARRAY_BUFFER,surface)
    if(!dynamic)gl!.bufferData(gl!.ARRAY_BUFFER,vertices,gl!.STATIC_DRAW)
    for(let i=0;i<2;i++){
      gl!.enableVertexAttribArray(i)
      gl!.vertexAttribPointer(i,3,gl!.FLOAT,false,24,12*i)
    }
    gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER,gl!.createBuffer())
    gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER,indices,gl!.STATIC_DRAW)
    gl!.bindBuffer(gl!.ARRAY_BUFFER,stream)
    for(let i=0;i<4;i++){
      gl!.enableVertexAttribArray(i+2)
      gl!.vertexAttribPointer(i+2,4,gl!.FLOAT,false,64,16*i)
      gl!.vertexAttribDivisor(i+2,1)
    }
    return {vao,stream,surface,count:indices.length}
  }
  return (ctx:CanvasRenderingContext2D,w:number,h:number,c:Camera,scene:World,l:Lights,detail=1)=>{
    if(gl.isContextLost()||(emulated&&l.finish&&h*detail<=540))return false
    const scale=Math.min(detail,Math.sqrt(4000000/(w*h)))
    const width=Math.ceil(w*scale),height=Math.ceil(h*scale)
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    gl.viewport(0,0,width,height)
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE)
    gl.depthMask(true);gl.disable(gl.BLEND)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    const {sun,sky,lamp,power,mist}=l
    const uniforms={eye:c.eye,right:mul(c.right,2*c.zoom*h/w),up:mul(c.up,2*c.zoom),front:c.front,sun,sky,lamp,mist}
    for(const [key,value] of Object.entries(uniforms))gl.uniform3fv(locations[key],value)
    gl.uniform1f(locations.power,power)
    gl.uniform1i(locations.portrait,l.finish==='ink'?1:l.finish==='portrait'?2:0)
    let grid=0
    gl.uniform2f(locations.clothGrid,0,0)
    for(const [kind,batch] of scene.draws()){
      const material=Math.floor((batch[15]-4)/2)
      if(typeof kind!=='string'&&(material===materials.indexOf('trousers')||material===materials.indexOf('sleeve'))){
        // surface() writes the first index in the second ring at position 2.
        grid=kind.indices[2]
        gl.uniform2f(locations.clothGrid,grid,kind.indices.length/(6*(grid-1)))
      }else if(grid){grid=0;gl.uniform2f(locations.clothGrid,0,0)}
      if(!batch.length)continue
      if(kind==='shadow'){
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)
      }
      let buffer
      if(typeof kind==='string'){
        const low=height<=320,key=kind+(low?'-preview':'')
        buffer=buffers.get(key)
        if(!buffer){buffer=geometry(mesh(kind,low));buffers.set(key,buffer)}
      }else{
        buffer=skins.get(kind.indices)
        if(!buffer){buffer=geometry(kind,true);skins.set(kind.indices,buffer)}
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer.surface)
        gl.bufferData(gl.ARRAY_BUFFER,kind.vertices,gl.STREAM_DRAW)
      }
      gl.bindVertexArray(buffer.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer.stream)
      if (instances.length<batch.length) instances=new Float32Array(2**Math.ceil(Math.log2(batch.length)))
      instances.set(batch)
      gl.bufferData(gl.ARRAY_BUFFER,instances,gl.STREAM_DRAW,0,batch.length)
      gl.drawElementsInstanced(gl.TRIANGLES,buffer.count,gl.UNSIGNED_SHORT,0,batch.length/16)
    }
    if (gl.isContextLost()) return false
    ctx.drawImage(canvas,0,0,w,h)
    return true
  }
}

// Rasterise the same meshes into a CPU z-buffer if hardware acceleration is
// unavailable, including headless export and devices losing their GL context.
const shapes=new Map<string,Mesh & {scratch:Float32Array}>()
let skinScratch=new Float32Array(0)
let software:HTMLCanvasElement|undefined
let cachedDepth=new Float32Array(0),cachedImage:ImageData|undefined
function raster(ctx:CanvasRenderingContext2D,w:number,h:number,c:Camera,scene:World,l:Lights,detail=1){
  const canvas=software??=document.createElement('canvas')
  const scale=Math.min(detail,Math.sqrt(4_000_000/(w*h)))
  const W=Math.ceil(w*scale),H=Math.ceil(h*scale)
  const surface=canvas.getContext('2d')!
  if(!cachedImage||canvas.width!==W||canvas.height!==H){
    canvas.width=W;canvas.height=H
    cachedDepth=new Float32Array(W*H)
    cachedImage=surface.createImageData(W,H)
  }
  const depth=cachedDepth,image=cachedImage,pixels=image.data
  depth.fill(0);pixels.fill(0)
  const key=norm([-.7,.86,.58])
  for(const [kind,batch] of scene.draws()){
    if(!batch.length)continue
    let data
    if(typeof kind==='string'){
      data=shapes.get(kind)
      if(!data){
        const shape=mesh(kind,true)
        data={...shape,scratch:new Float32Array(shape.vertices.length)}
        shapes.set(kind,data)
      }
    }else{
      if(skinScratch.length<kind.vertices.length)skinScratch=new Float32Array(kind.vertices.length)
      data={...kind,scratch:skinScratch}
    }
    const {indices,vertices,scratch:verts}=data
    for(let base=0;base<batch.length;base+=16){
      const ax=batch[base],ay=batch[base+1],az=batch[base+2],a0=batch[base+3]
      const bx=batch[base+4],by=batch[base+5],bz=batch[base+6],b0=batch[base+7]
      const cx=batch[base+8],cy=batch[base+9],cz=batch[base+10],c0=batch[base+11]
      const invX=1/(ax*ax+bx*bx+cx*cx),invY=1/(ay*ay+by*by+cy*cy),invZ=1/(az*az+bz*bz+cz*cz)
      const finish=batch[base+15],shine=finish>=4?(finish-4)%2:finish
      // Reuse mesh and depth storage. Avoid object allocation in both hot loops.
      for(let i=0;i<vertices.length;i+=6){
        const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
        const px=ax*x+ay*y+az*z+a0,py=bx*x+by*y+bz*z+b0,pz=cx*x+cy*y+cz*z+c0
        const dx=px-c.eye[0],dy=py-c.eye[1],dz=pz-c.eye[2]
        const depthInv=1/(dx*c.front[0]+dy*c.front[1]+dz*c.front[2]),f=depthInv*H*c.zoom
        verts[i]=W*.5+f*(dx*c.right[0]+dy*c.right[1]+dz*c.right[2])
        verts[i+1]=H*.5-f*(dx*c.up[0]+dy*c.up[1]+dz*c.up[2])
        verts[i+2]=depthInv
        const u=vertices[i+3]*invX,v=vertices[i+4]*invY,r=vertices[i+5]*invZ
        const nx=ax*u+ay*v+az*r,ny=bx*u+by*v+bz*r,nz=cx*u+cy*v+cz*r
        const len=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
        const lx=l.lamp[0]-px,ly=l.lamp[1]-py,lz=l.lamp[2]-pz,d2=lx*lx+ly*ly+lz*lz
        const power=l.power?(.15+Math.max(0,(nx*lx+ny*ly+nz*lz)*len/Math.sqrt(d2+.00001)))*l.power/(1+.53*d2):0
        const diffuse=Math.max(0,(nx*key[0]+ny*key[1]+nz*key[2])*len)*.8
        const ambient=.46+.18*ny*len
        for(let k=0;k<3;k++){
          const intensity=l.sky[k]*ambient+l.sun[k]*diffuse+power*(k===0?1.45:k===1?.87:.31)
          let lighting=intensity+(1-intensity)*Math.min(1,shine)
          if(l.finish==='ink'){
            const wash=Math.min(1,diffuse*6)
            const facing=Math.min(1,Math.abs(nx*c.front[0]+ny*c.front[1]+nz*c.front[2])*len*5.8)
            lighting=(.36*lighting+.64*(.6+.41*wash))*(.40+.6*facing)
          }
          verts[i+3+k]=255*batch[base+12+k]*lighting
        }
      }
      for(let tri=0;tri<indices.length;tri+=3){
        const a=indices[tri]*6,b=indices[tri+1]*6,d=indices[tri+2]*6
        if(verts[a+2]<=0||verts[b+2]<=0||verts[d+2]<=0)continue
        const x=verts[a],y=verts[a+1],u=verts[b]-x,v=verts[b+1]-y,r=verts[d]-x,s=verts[d+1]-y
        const det=u*s-v*r
        if(det>-.01)continue
        const inv=1/det
        const left=Math.max(0,Math.ceil(x+Math.min(0,u,r))),right=Math.min(W-1,x+Math.max(0,u,r))
        const bottom=Math.min(H-1,y+Math.max(0,v,s))
        for(let j=Math.max(0,Math.ceil(y+Math.min(0,v,s)));j<=bottom;j++){
          for(let i=left;i<=right;i++){
            const m=((i-x)*s-(j-y)*r)*inv,n=((j-y)*u-(i-x)*v)*inv,o=1-m-n
            if(m<0||n<0||o<0)continue
            const k=j*W+i,z=verts[a+2]*o+verts[b+2]*m+verts[d+2]*n
            if(z<=depth[k])continue
            depth[k]=z
            if(kind==='shadow'){
              for(let q=0;q<3;q++)pixels[k*4+q]*=1+shine*.56
            }else{
              for(let q=3;q<=5;q++)pixels[k*4+q-3]=verts[a+q]*o+verts[b+q]*m+verts[d+q]*n
              pixels[k*4+3]=255
            }
          }
        }
      }
    }
  }
  surface.putImageData(image,0,0)
  ctx.drawImage(canvas,0,0,w,h)
}
let gpu:ReturnType<typeof pipeline>|undefined
export function renderMeshes(ctx:CanvasRenderingContext2D,w:number,h:number,c:Camera,scene:World,l:Lights,detail=1,cpuPreview=false){
  if(cpuPreview||h<=200)return raster(ctx,w,h,c,scene,l,detail)
  if(gpu===undefined){
    try{gpu=pipeline()}catch{gpu=null}
  }
  if(!gpu?.(ctx,w,h,c,scene,l,detail))raster(ctx,w,h,c,scene,l,detail)
}
