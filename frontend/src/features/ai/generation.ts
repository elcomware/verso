import { studioFetch, localNamespace } from '../../platform'
import { id } from '../../model'

export type Kind = 'image'|'video'|'audio'|'voice'
export type Engine = {
  id:string
  kind:Kind
  provider:string
  model:string
  licence:string
  format:string
}
export type Creation = {
  id:string
  engine:Engine
  prompt:string
  created:number
  file:File
  credit:string
  parent?:string
}
export type OnInsert = (item:Creation, layer:boolean)=>Promise<void>

const api='/api/media/generation/'
export async function engines() {
  const res=await studioFetch(api+'engines',{cache:'no-store'})
  if(!res.ok)throw Error()
  return res.json() as Promise<{engines:Engine[];configurationError:boolean}>
}

export function builtins(fr:boolean):Engine[]{
  const provider=fr?'Studio · sans IA':'Studio · non-AI'
  const licence=fr?'Création procédurale sur cet appareil':'Procedural media created on this device'
  const image={id:'local.texture',kind:'image' as const,provider,model:fr?'Papier découpé':'Cut paper',licence,format:'PNG'}
  const sound={id:'local.noise',kind:'audio' as const,provider,model:fr?'Ambiance naturelle':'Nature ambience',licence,format:'WAV · 12 s'}
  const video={id:'local.motion',kind:'video' as const,provider,model:fr?'Papier en mouvement':'Moving paper',licence,format:'MP4 · 4 s'}
  return typeof VideoEncoder!=='undefined'?[image,video,sound]:[image,sound]
}
export function labelFor(item:Creation,fr:boolean){
  return item.engine.provider==='Wikimedia Commons'?item.prompt:
    item.engine.model+' · '+new Date(item.created).toLocaleTimeString(fr?'fr':'en',{hour:'2-digit',minute:'2-digit'})
}

// Personal results live in a private per-workspace browser/desktop profile.
// No account credentials, model files or arbitrary executable settings.
export function library(change?:Creation|string):Promise<Creation[]>{
  const scope=localNamespace()
  return new Promise((resolve,reject)=>{
    if(!scope||scope.includes('.pending.'))return reject(Error())
    const open=indexedDB.open('studio-generation-v1-'+scope,1)
    open.onupgradeneeded=()=>open.result.createObjectStore('outputs',{keyPath:'id'})
    open.onerror=open.onblocked=()=>reject(Error())
    open.onsuccess=()=>{
      const db=open.result
      try{
        const tx=db.transaction('outputs',change?'readwrite':'readonly')
        const store=tx.objectStore('outputs')
        if(typeof change==='string')store.delete(change)
        else if(change)store.add(change)
        const get=store.getAll()
        get.onsuccess=()=>{
          const rows=get.result as Creation[]
          // Never evict old results or partially insert a new one.
          if(change&&typeof change!=='string'&&(rows.length>40||rows.reduce((n,item)=>n+item.file.size,0)>128*1024*1024))tx.abort()
        }
        tx.oncomplete=()=>{db.close();resolve((get.result as Creation[]).sort((a,b)=>b.created-a.created))}
        tx.onabort=()=>{db.close();reject(Error())}
      }catch{db.close();reject(Error())}
    }
  })
}
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
export function decodeFile(data:string,type:string,kind:Kind){
  const ext:Record<string,string>={'image/jpeg':'jpg','image/png':'png','video/webm':'webm','video/mp4':'mp4','audio/flac':'flac','audio/ogg':'ogg','audio/wav':'wav','audio/mpeg':'mp3'}
  if(!ext[type]||!type.startsWith((kind==='voice'?'audio':kind)+'/')||!data||data.length>23*1024*1024)throw Error()
  const raw=atob(data)
  const bytes=new Uint8Array(raw.length)
  for(let n=0;n<bytes.length;n++)bytes[n]=raw.charCodeAt(n)
  return new File([bytes],'Studio-'+kind+'.'+ext[type],{type})
}
async function localModel(engine:Engine,prompt:string,signal:AbortSignal){
  signal.throwIfAborted()
  // Wait for the short job ticket even after closing, so cancellation can
  // release exactly this job without touching another local workflow.
  const start=await studioFetch(api+'render',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({engine:engine.id,prompt,confirm:true}),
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
      if(result.state!=='running')throw Error()
      await wait(1000)
    }
    throw Error()
  }finally{
    if(!delivered)void studioFetch(route+'/cancel',{method:'POST'}).catch(()=>{})
  }
}
export async function generate(engine:Engine,prompt:string,signal:AbortSignal,parent?:string):Promise<Creation>{
  const builtin=engine.id.startsWith('local.')
  const file=builtin?await (await import('./localMaterials')).createMaterial(engine.kind,prompt,signal):await localModel(engine,prompt,signal)
  signal.throwIfAborted()
  return {
    id:id(),engine,prompt,parent,file,created:Date.now(),
    credit:builtin?'':'AI · '+engine.provider+' · '+engine.model,
  }
}
