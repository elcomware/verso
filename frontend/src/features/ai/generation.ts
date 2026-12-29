import { studioFetch } from '../../adapters/platform'
import { id } from '../projects/model'

import { decodeFile, type Engine, type Creation, type Pacing } from '../media/recordingLibrary'
export * from '../media/recordingLibrary'
const api='/api/media/generation/'
export async function engines() {
  const res=await studioFetch(api+'engines',{cache:'no-store'})
  if(!res.ok)throw Error()
  return res.json() as Promise<{engines:Engine[];configurationError:boolean}>
}

export function builtins(fr:boolean):Engine[]{
  const provider=fr?'Verso · sans IA':'Verso · non-AI'
  const licence=fr?'Création procédurale sur cet appareil':'Procedural media created on this device'
  const image={id:'local.texture',kind:'image' as const,provider,model:fr?'Papier découpé':'Cut paper',licence,format:'PNG'}
  const sound={id:'local.noise',kind:'audio' as const,provider,model:fr?'Ambiance naturelle':'Nature ambience',licence,format:'WAV · 12 s'}
  const video={id:'local.motion',kind:'video' as const,provider,model:fr?'Papier en mouvement':'Moving paper',licence,format:'MP4 · 4 s'}
  return typeof VideoEncoder!=='undefined'?[image,video,sound]:[image,sound]
}
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
async function localModel(engine:Engine,prompt:string,signal:AbortSignal,pacing?:Pacing){
  signal.throwIfAborted()
  // Wait for the short job ticket even after closing, so cancellation can
  // release exactly this job without touching another local workflow.
  const start=await studioFetch(api+'render',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({engine:engine.id,prompt,confirm:true,pacing}),
  })
  if(!start.ok)throw Error(start.status===429?'busy':'failed')
  const job=(await start.json()).id
  if(!/^[a-zA-Z0-9_-]+$/.test(job))throw Error()
  const route=api+'render/'+job
  let delivered=false
  try{
    for(let n=0;n<620;n++){
      signal.throwIfAborted()
      const res=await studioFetch(route,{cache:'no-store',signal})
      signal.throwIfAborted()
      if(!res.ok)throw Error()
      const result=await res.json()
      if(result.state==='ready'){
        delivered=true
        return decodeFile(result.data,result.type,engine.kind)
      }
      if(result.state!=='running')throw Error(result.problem||'')
      await wait(1000)
    }
    throw Error()
  }finally{
    if(!delivered)void studioFetch(route+'/cancel',{method:'POST'}).catch(()=>{})
  }
}
export async function generate(engine:Engine,prompt:string,signal:AbortSignal,parent?:string,pacing?:Pacing):Promise<Creation>{
  const builtin=engine.id.startsWith('local.')
  const file=builtin?await (await import('./localMaterials')).createMaterial(engine.kind,prompt,signal):await localModel(engine,prompt,signal,pacing)
  signal.throwIfAborted()
  return {
    id:id(),engine,prompt,parent,pacing,file,created:Date.now(),
    credit:builtin?'':'AI · '+engine.provider+' · '+engine.model,
  }
}
