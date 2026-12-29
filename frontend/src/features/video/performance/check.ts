// A preview test, never a claim about export speed or a hardware fingerprint.
export type VideoMode = 'edit'|'doodle'|'animate'|'3d'
export type DeviceSample =
  | {kind:'timed'; width:number; height:number; ms:number; cpuMs?:number}
  | {kind:'unknown'|'unavailable'}

export function assessPreview(mode:VideoMode, sample:DeviceSample|undefined, fps:number) {
  if(mode==='edit') return 'idle'
  if(!sample) return 'checking'
  if(sample.kind!=='timed') return sample.kind
  return sample.ms > 1000/fps ? 'slow' : 'ready'
}

function paintTurn(signal:AbortSignal) {
  return new Promise<boolean>(resolve=>{
    if(signal.aborted) return resolve(false)
    const frame=requestAnimationFrame(()=>{
      signal.removeEventListener('abort',stop)
      resolve(!signal.aborted)
    })
    function stop(){
      cancelAnimationFrame(frame)
      resolve(false)
    }
    signal.addEventListener('abort',stop,{once:true})
  })
}

function draw2D(c:CanvasRenderingContext2D, doodle:boolean, time:number) {
  c.fillStyle='#f4f3ed'
  c.fillRect(0,0,640,360)
  c.fillStyle='#123834'
  c.fillText('Verso',18,28)
  c.lineCap='round'
  c.lineWidth=2.5
  c.strokeStyle='#126556'
  for(let i=0;i<40;i++){
    c.save()
    c.translate(46+(i%8)*76,66+Math.floor(i/8)*58)
    c.rotate(Math.sin(i+time)*.25)
    c.beginPath()
    if(doodle){
      c.moveTo(-24,6)
      for(let j=0;j<5;j++) c.quadraticCurveTo(-20+10*j,-18, -14+10*j,6)
      c.setLineDash([65+time*8,140])
      c.stroke()
    }else{
      c.globalAlpha=.65+.3*Math.sin(time+i)
      c.ellipse(0,0,23,15,0,0,2*Math.PI)
      c.fill()
      c.stroke()
    }
    c.restore()
  }
}

const stageSample=async()=>{
  const {renderStage}=await import('../stage3d')
  return (c:CanvasRenderingContext2D,t:number,cpu=false)=>renderStage(c,512,288,
    {setting:'workshop',camera:'pair',move:'dolly',pip:'wave',nori:'look'},t,5,1,cpu)
}

// Yield between small frames. One warm-up excludes fonts and shader setup.
// Never allocate another WebGL context just to detect a driver. The stage
// itself uses the same fallback as a normal project on this device.
export async function checkPreview(mode:Exclude<VideoMode,'edit'>,signal:AbortSignal,loadStage=stageSample,fps=30):Promise<DeviceSample> {
  const stage=mode==='3d'
  const canvas=document.createElement('canvas')
  const width=canvas.width=stage?512:640, height=canvas.height=stage?288:360
  try {
    if(!await paintTurn(signal)) return {kind:'unknown'}
    const ctx=canvas.getContext('2d')
    if(!ctx) return {kind:'unavailable'}
    const draw=stage ? await loadStage() : (c:CanvasRenderingContext2D,t:number)=>draw2D(c,mode==='doodle',t)
    const times:number[]=[]
    const start=performance.now()
    for(let i=0;i<4;i++){
      if(!await paintTurn(signal)) return {kind:'unknown'}
      const before=performance.now()
      draw(ctx,1+i/24)
      // Synchronise queued drawing. Privacy restrictions on canvas readback
      // must never lock creators out of an otherwise working editor.
      ctx.getImageData(width/2,height/2,1,1)
      const end=performance.now()
      if(i) times.push(end-before)
      if(i && end-start>500) break
    }
    times.sort((a,b)=>a-b)
    const middle=(times.length-1)/2
    const ms=(times[Math.floor(middle)]+times[Math.ceil(middle)])/2
    const result:DeviceSample={kind:'timed',width,height,ms}
    // Software WebGL can be slower than Verso's own small rasteriser.
    // Compare the same shot locally only if the usual path has missed budget.
    if(stage && loadStage===stageSample && ms>1000/fps && !signal.aborted){
      const samples:number[]=[]
      for(let i=0;i<3;i++){
        if(!await paintTurn(signal))return result
        const before=performance.now()
        draw(ctx,1+i/24,true)
        ctx.getImageData(width/2,height/2,1,1)
        const elapsed=performance.now()-before
        if(elapsed>150)break
        if(i)samples.push(elapsed)
      }
      if(samples.length===2)result.cpuMs=Math.max(...samples)
    }
    return result
  } catch {
    return {kind:'unknown'}
  } finally {
    canvas.width=canvas.height=0
  }
}
