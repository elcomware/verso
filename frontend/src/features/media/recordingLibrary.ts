import { localNamespace } from '../../adapters/platform'
export type Kind = 'image'|'video'|'audio'|'voice'
export type Engine = {
  id:string
  kind:Kind
  provider:string
  model:string
  licence:string
  format:string
  language?:string
  expression?:boolean
  directionMode?:'chatterbox'|'qwen'|'gemini'|'fish'
  gender?:'female'|'male'
}
export type Pacing = { comma:number; sentence:number; line:number; speed:number; say:{word:string;as:string}[] }
export type Creation = {
  providerRights?: import('./mediaStore').ProviderRights
  id:string
  engine:Engine
  prompt:string
  created:number
  file:File
  credit:string
  parent?:string
  pacing?:Pacing
}
export type OnInsert = (item:Creation, layer:boolean)=>Promise<void>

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
export function decodeFile(data:string,type:string,kind:Kind){
  const ext:Record<string,string>={'image/jpeg':'jpg','image/png':'png','video/webm':'webm','video/mp4':'mp4','audio/flac':'flac','audio/ogg':'ogg','audio/wav':'wav','audio/mpeg':'mp3'}
  if(!ext[type]||!type.startsWith((kind==='voice'?'audio':kind)+'/')||!data||data.length>23*1024*1024)throw Error()
  const raw=atob(data)
  const bytes=new Uint8Array(raw.length)
  for(let n=0;n<bytes.length;n++)bytes[n]=raw.charCodeAt(n)
  return new File([bytes],'Verso-'+kind+'.'+ext[type],{type})
}
