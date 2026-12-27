import type { Kind } from './generation'

export const palettes = [
  ['#EBD5B8','#D88756','#A84423','#6B291C','#262B26'],
  ['#F0E7D0','#84B7B0','#327776','#144E54','#152F35'],
  ['#F3D5B5','#D7A2A3','#A66579','#61425A','#261F3C'],
]
export const shapes = ['1:1','4:5','9:16','16:9'] as const
export const sounds = ['Shore','Rain','Wind']
export function specification(palette:number,shape:string,seed:number){
  return JSON.stringify({palette,shape,seed})
}
function ambience(sound:string){
  const sr=44100,n=sr*12
  const bytes=new ArrayBuffer(44+n*2),v=new DataView(bytes)
  function tag(offset:number,text:string){
    for(let i=0;i<text.length;i++)v.setUint8(offset+i,text.charCodeAt(i))
  }
  tag(0,'RIFF');tag(8,'WAVEfmt ');tag(36,'data')
  v.setUint32(4,bytes.byteLength-8,true);v.setUint32(16,16,true)
  v.setUint16(20,1,true);v.setUint16(22,1,true)
  v.setUint32(24,sr,true);v.setUint32(28,sr*2,true)
  v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,n*2,true)
  let low=0,mid=0,gust=0
  for(let j=0;j<n;j++){
    const t=j/sr,white=Math.random()*2-1
    low+=(white-low)*0.012;mid+=(white-mid)*0.2;gust+=(white-gust)*0.001
    const tide=.48+.32*Math.cos(t*1.63+.8*Math.sin(t*.54))
    const sample=sound==='Rain'?.2*white+.24*mid:
      sound==='Wind'?(1.4*low+gust)*(.56+.33*Math.sin(t*1.25+Math.cos(t*.71))):
      .82*low+mid*tide*tide*.51
    const gain=Math.min(1,t*2,(12-t)*2)
    v.setInt16(44+2*j,Math.max(-32767,Math.min(32767,32767*gain*sample)),true)
  }
  return new File([bytes],sound+'.wav',{type:'audio/wav'})
}
function paint(canvas:HTMLCanvasElement,palette:string[],seed:number,phase:number){
  const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height
  const angle=phase+seed*.65
  const sky=ctx.createLinearGradient(0,0,w,h)
  sky.addColorStop(0,palette[0]);sky.addColorStop(1,palette[1])
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h)
  const x=w*(.55+.16*Math.sin(seed*12.3)+.025*Math.sin(phase)),y=h*(.37+.025*Math.cos(phase))
  ctx.beginPath();ctx.arc(x,y,Math.min(w,h)*.19,0,2*Math.PI);ctx.fillStyle='#fff4d9';ctx.fill()
  ctx.save()
  for(let i=0;i<4;i++){
    const base=h*(.46+i*.125)
    const ridge=(n:number)=>base+.09*h*Math.cos(seed+i*2+n*3+.23*Math.sin(phase))+.07*h*Math.sin(n*4+i*2+seed*3+.22*Math.cos(angle))
    ctx.beginPath();ctx.moveTo(-w*.1,h*1.2)
    for(let n=-.1;n<=1.12;n+=.012)ctx.lineTo(n*w,ridge(n))
    ctx.lineTo(w*1.2,h*1.2);ctx.closePath()
    ctx.fillStyle=palette[i+1]
    ctx.shadowBlur=w*.032;ctx.shadowOffsetY=-h*.008;ctx.shadowColor='rgba(28,12,8,.25)'
    ctx.fill()
  }
  ctx.restore()
}
export async function createMaterial(kind:Kind,prompt:string,signal:AbortSignal){
  if(kind==='audio')return ambience(prompt)
  const {palette,shape,seed}=JSON.parse(prompt)
  const dims:Record<string,number[]>={'1:1':[1080,1080],'4:5':[1080,1350],'9:16':[1080,1920],'16:9':[1920,1080]}
  const [width,height]=dims[shape]
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  if(kind==='image'){
    paint(canvas,palettes[palette],seed,0)
    const blob=await new Promise<Blob>((ok,bad)=>canvas.toBlob(blob=>blob?ok(blob):bad(),'image/png'))
    return new File([blob],'Cut-paper.png',{type:blob.type})
  }
  const {Muxer,ArrayBufferTarget}=await import('mp4-muxer')
  const fps=24,frames=fps*4
  const config={codec:'avc1.42002a',width,height,framerate:fps,bitrate:3200000}
  if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('codec')
  const target=new ArrayBufferTarget()
  const mux=new Muxer({target,video:{codec:'avc',width,height,frameRate:fps},fastStart:'in-memory'})
  let error:Error|undefined
  const encoder=new VideoEncoder({output:(chunk,meta)=>mux.addVideoChunk(chunk,meta),error:e=>{error=e}})
  try{
    encoder.configure(config)
    const t=(n:number)=>Math.round(1e6*n/fps)
    for(let j=0;j<frames;j++){
      signal.throwIfAborted()
      if(error)throw error
      paint(canvas,palettes[palette],seed,2*Math.PI*j/frames)
      const frame=new VideoFrame(canvas,{timestamp:t(j),duration:t(j+1)-t(j)})
      try{encoder.encode(frame,{keyFrame:j%fps===0})}finally{frame.close()}
      if(j%4===3)await encoder.flush()
    }
    await encoder.flush()
    if(error)throw error
    mux.finalize()
    return new File([target.buffer],'Moving-paper.mp4',{type:'video/mp4'})
  }finally{
    if(encoder.state!=='closed')encoder.close()
  }
}
