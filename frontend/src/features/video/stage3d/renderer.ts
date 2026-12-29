import {portraitLight} from './portraitLight'
import { smooth,materials,mesh,norm,mul, type Camera,type Lights,type Mesh,type V,type World } from './geometry'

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
  // Hair and tailored panels stay in local coordinates. The pose changes
  // their instance transforms. Upload immutable vertices once per context.
  const fixed=new WeakMap<Mesh,ReturnType<typeof geometry>>()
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
      if(!batch.length)continue
      const material=Math.floor((batch[15]-4)/2)
      if(typeof kind!=='string'&&(material===materials.indexOf('trousers')||material===materials.indexOf('sleeve'))){
        // surface() writes the first index in the second ring at position 2.
        grid=kind.indices[2]
        gl.uniform2f(locations.clothGrid,grid,kind.indices.length/(6*(grid-1)))
      }else if(grid){grid=0;gl.uniform2f(locations.clothGrid,0,0)}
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
      }else if(kind.fixed){
        buffer=fixed.get(kind)
        if(!buffer){buffer=geometry(kind);fixed.set(kind,buffer)}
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

// The CPU preview uses the broad light and face masks from characterLight.
// All calculations are per vertex. No per-pixel noise or texture lookups.
const FACE=materials.indexOf('face'),BEARD=materials.indexOf('beard'),SKIN=materials.indexOf('skin')
const HAIR=materials.indexOf('hair'),IRIS=materials.indexOf('iris')
const previewMaterials=materials.map((name,index)=>name==='framedFace'?FACE:name==='framedBeard'?BEARD:index)
function spot(u:number,v:number){
  // Compact falloff approximates exp(-r²) over the visible part of each mask.
  const f=Math.max(0,1-.2*(u*u+v*v)),g=f*f
  return g*g
}
function portraitVertex(out:Float32Array,i:number,batch:number[],base:number,mat:number,ink:boolean,
  x:number,y:number,z:number,nx:number,ny:number,nz:number,view:number,half:V){
  const head=mat===FACE||mat===BEARD,skin=head||mat===SKIN
  const key=-.543*nx+.558*ny+.628*nz
  const light=smooth((key+.56)/1.68)
  const diff=ink?light+(.13+.43*smooth((key+.01)/.16)+.39*smooth((key-.54)/.16)-light)*(skin?.69:.84):light
  const hemi=.5*ny+.5,bounce=Math.max(0,-ny)
  let ao=1,blush=0,beard=0
  if(head&&z>.005){
    const u=Math.abs(x)*1000,v=y*1000,front=smooth((z-.005)/.048)
    const socket=.19*spot((u-36)/28,(v-6)/15)+.18*spot((u-37)/22,(v-9)/6)
    const nose=.09*spot((u-13)/7,(v+24)/23)+.32*spot((u-5)/14,(v+44)/5)
    const lip=.17*spot(u/20,(v+84)/5)
    const hairline=.27*smooth((v+.32*u-42)/50)
    ao=Math.max(.38,1-front*(socket+nose+lip+hairline+.12*smooth((-v-81)/34)))
    blush=front*(spot((u-50)/22,(v+32)/18)+.63*spot((u-2)/14,(v+35)/9))
    if(mat===BEARD){
      const chin=smooth((.52*Math.max(0,u-28)-64-v)/18)
      beard=front*(chin+.86*spot((u-12)/25,(v+56)/8))*(1-spot((u-8)/23,(v+70)/10))
    }
  }
  const dye=mat===HAIR?.92:1
  const red=batch[base+12]*dye,green=batch[base+13]*dye,blue=batch[base+14]*dye
  // The halfway direction changes little across a face at preview size.
  let gloss=0
  if(head||mat===HAIR||mat===IRIS){
    const h=Math.max(0,half[0]*nx+half[1]*ny+half[2]*nz)
    const h4=h*h*h*h,h8=h4*h4,h16=h8*h8
    gloss=mat===HAIR?.115*h16:mat===IRIS?.034*h16*h16*h16*h16:.056*ao*h16*h16
  }
  if(mat===IRIS){
    const shade=.87+.12*smooth((.014-y)/.018)
    out[i]=255*(red*shade+gloss)
    out[i+1]=255*(green*shade+gloss)
    out[i+2]=255*(blue*shade+gloss)
    return
  }
  const edge=Math.max(0,-.70*nx+.50*ny-.51*nz),grazing=(1-view)*(1-view)*(1-view)
  const rim=edge*(.075*edge+.24*grazing)
  const shadow=skin?Math.max(0,1-Math.abs(key)*2.5)*(1-diff):0
  if(ink)gloss*=.42
  const outline=ink?.91*(1-smooth((view-.005)/(skin?.2:.305)))*(1-.66*edge):0
  const strength=255*(1-outline)
  const r=.39+.13*hemi+.605*diff+.18*bounce+(skin?.095:0)
  const g=.31+.22*hemi+.562*diff+.104*bounce+(skin?.067:0)
  const b=.30+.29*hemi+.515*diff+.071*bounce+(skin?.049:0)
  out[i]=strength*(red*ao*(1+.055*blush-.185*beard)*r+.047*shadow+gloss+rim*(ink?1:.76))+17*outline
  out[i+1]=strength*(green*ao*(1-.049*blush-.14*beard)*g+.014*shadow+.85*gloss+rim*(ink?.68:.84))+10*outline
  out[i+2]=strength*(blue*ao*(1-.046*blush-.106*beard)*b+.009*shadow+.72*gloss+rim*(ink?.37:1))+12*outline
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
  const half=l.finish?norm([-.543-c.front[0],.558-c.front[1],.628-c.front[2]]):key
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
      const invX=1/(ax*ax+bx*bx+cx*cx||1),invY=1/(ay*ay+by*by+cy*cy||1),invZ=1/(az*az+bz*bz+cz*cz||1)
      const finish=batch[base+15],shine=finish>=4?(finish-4)%2:finish
      const portrait=l.finish&&finish>=0,mat=portrait?previewMaterials[Math.floor(Math.max(0,finish-4)*.5)]:0
      // Reuse mesh and depth storage. Avoid object allocation in both hot loops.
      for(let i=0;i<vertices.length;i+=6){
        const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
        const dx=ax*x+ay*y+az*z+a0-c.eye[0],dy=bx*x+by*y+bz*z+b0-c.eye[1],dz=cx*x+cy*y+cz*z+c0-c.eye[2]
        const distance=dx*c.front[0]+dy*c.front[1]+dz*c.front[2]
        const depthInv=distance===0?0:1/distance,f=depthInv*H*c.zoom
        verts[i]=W*.5+f*(dx*c.right[0]+dy*c.right[1]+dz*c.right[2])
        verts[i+1]=H*.5-f*(dx*c.up[0]+dy*c.up[1]+dz*c.up[2])
        verts[i+2]=depthInv
        verts[i+3]=NaN
      }
      // Light a vertex when the first visible pixel needs it. Around half of
      // a character faces away or is covered, and never needs a colour.
      const light=(i:number)=>{
        const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
        const px=ax*x+ay*y+az*z+a0,py=bx*x+by*y+bz*z+b0,pz=cx*x+cy*y+cz*z+c0
        const u=vertices[i+3]*invX,v=vertices[i+4]*invY,r=vertices[i+5]*invZ
        const nx=ax*u+ay*v+az*r,ny=bx*u+by*v+bz*r,nz=cx*u+cy*v+cz*r
        const len=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
        if(portrait){
          const dx=px-c.eye[0],dy=py-c.eye[1],dz=pz-c.eye[2]
          const facing=Math.min(1,Math.max(0,-(dx*nx+dy*ny+dz*nz)*len/(Math.sqrt(dx*dx+dy*dy+dz*dz)||1)))
          portraitVertex(verts,i+3,batch,base,mat,l.finish==='ink',x,y,z,nx*len,ny*len,nz*len,facing,half)
          return
        }
        const lx=l.lamp[0]-px,ly=l.lamp[1]-py,lz=l.lamp[2]-pz,d2=lx*lx+ly*ly+lz*lz
        const power=l.power?(.15+Math.max(0,(nx*lx+ny*ly+nz*lz)*len/Math.sqrt(d2+.00001)))*l.power/(1+.53*d2):0
        const diffuse=Math.max(0,(nx*key[0]+ny*key[1]+nz*key[2])*len)*.8
        const ambient=.46+.18*ny*len
        for(let k=0;k<3;k++){
          const intensity=l.sky[k]*ambient+l.sun[k]*diffuse+power*(k===0?1.45:k===1?.87:.31)
          const lighting=intensity+(1-intensity)*Math.min(1,shine)
          verts[i+3+k]=255*batch[base+12+k]*lighting
        }
      }
      for(let tri=0;tri<indices.length;tri+=3){
        const a=indices[tri]*6,b=indices[tri+1]*6,d=indices[tri+2]*6
        const za=verts[a+2],zb=verts[b+2],zd=verts[d+2]
        if(za<=0||zb<=0||zd<=0)continue
        const x=verts[a],y=verts[a+1],u=verts[b]-x,v=verts[b+1]-y,r=verts[d]-x,s=verts[d+1]-y
        const det=u*s-v*r
        if(det>-.01)continue
        const left=Math.max(0,Math.ceil(x+Math.min(0,u,r))),right=Math.min(W-1,x+Math.max(0,u,r))
        if(left>right)continue
        const inv=1/det
        const bottom=Math.min(H-1,y+Math.max(0,v,s))
        let ready=kind==='shadow'
        for(let j=Math.max(0,Math.ceil(y+Math.min(0,v,s)));j<=bottom;j++){
          const jr=(j-y)*r,ju=(j-y)*u,row=j*W
          for(let i=left;i<=right;i++){
            const m=((i-x)*s-jr)*inv,n=(ju-(i-x)*v)*inv,o=1-m-n
            if(m<0||n<0||o<0)continue
            const k=row+i,z=za*o+zb*m+zd*n
            if(z<=depth[k])continue
            depth[k]=z
            if(!ready){
              // NaN marks a vertex no earlier triangle has lit.
              if(Number.isNaN(verts[a+3]))light(a)
              if(Number.isNaN(verts[b+3]))light(b)
              if(Number.isNaN(verts[d+3]))light(d)
              ready=true
            }
            const q=k*4
            if(kind==='shadow'){
              const shadow=1+shine*.56
              pixels[q]*=shadow;pixels[q+1]*=shadow;pixels[q+2]*=shadow
            }else{
              pixels[q]=verts[a+3]*o+verts[b+3]*m+verts[d+3]*n
              pixels[q+1]=verts[a+4]*o+verts[b+4]*m+verts[d+4]*n
              pixels[q+2]=verts[a+5]*o+verts[b+5]*m+verts[d+5]*n
              pixels[q+3]=255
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
