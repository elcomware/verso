import {mediaDatabase} from '../../adapters/creativeLibrary'
import {hash,parseJSON} from '../../ports/archiveCodec'
import {type Kit} from '../brand/kitProfile'
import {type KitEntry} from '../brand/kitShelf'
import {type Asset} from '../media/mediaStore'
import {type Creation} from '../media/recordingLibrary'
import {localSnapshotCreation,eligibleSnapshotImage} from './workspaceSnapshotEligibility'
import {checkPendingTarget,recordPendingAllocation,type PendingTarget} from './pendingRestore'
import {mediaPath,snapshotProjectKey,type SnapshotIndex,type MediaRef} from './workspaceSnapshot'
import {type prepareCurrentWorkspaceRestore} from './currentWorkspaceSnapshot'

type Prepared=Awaited<ReturnType<typeof prepareCurrentWorkspaceRestore>>
type Row={id:string}
function database(name:string,store:string){
  const req=indexedDB.open(name,1)
  req.onupgradeneeded=()=>req.result.createObjectStore(store,{keyPath:'id'})
  return req
}
function open(req:IDBOpenDBRequest){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result)
    req.onerror=req.onblocked=()=>reject(Error('Restore storage unavailable.'))
  })
}
async function rows<T extends Row>(openDB:()=>IDBOpenDBRequest,store:string,change:((s:IDBObjectStore)=>void)|undefined,guard:()=>void){
  const db=await open(openDB())
  try{
    guard()
    return await new Promise<T[]>((resolve,reject)=>{
      const tx=db.transaction(store,change?'readwrite':'readonly'),s=tx.objectStore(store)
      try{
        change?.(s)
        const all=s.getAll()
        tx.oncomplete=()=>resolve(all.result as T[])
        tx.onabort=()=>reject(tx.error??Error('Restore storage failed.'))
        all.onsuccess=()=>{try{guard()}catch{tx.abort()}}
      }catch(e){tx.abort();reject(e)}
    })
  }finally{db.close()}
}
async function stageRows<T extends Row>(target:PendingTarget,openDB:()=>IDBOpenDBRequest,store:string,items:T[]){
  if(!items.length)return []
  const check=()=>{checkPendingTarget(target)}
  const prior=await rows<T>(openDB,store,undefined,check)
  if(prior.length)throw Error('Independent workspace storage is not empty.')
  const saved=await rows<T>(openDB,store,s=>{for(const item of items)s.add(item)},check)
  recordPendingAllocation(target,()=>rows<T>(openDB,store,s=>{for(const item of items)s.delete(item.id)},()=>{}))
  check()
  if(saved.length!==items.length||items.some(i=>!saved.some(s=>s.id===i.id)))throw Error('Restore storage verification failed.')
  return saved
}
const blob=(files:Prepared['files'],r:MediaRef)=>new Blob([new Uint8Array(files[mediaPath(r)])],{type:r.type})
async function verifyBlob(bytes:Blob|undefined,r:MediaRef){
  if(!bytes||bytes.type!==r.type||await hash(new Uint8Array(await bytes.arrayBuffer()))!==r.sha256)
    throw Error('Restored media does not match its original.')
}
function dataUrl(value:Blob){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('Invalid preview.'))
    reader.onerror=()=>reject(Error('Invalid preview.'))
    reader.readAsDataURL(value)
  })
}
const formats:Record<string,string>={'image/png':'PNG','image/jpeg':'JPEG','image/webp':'WebP','image/svg+xml':'SVG'}
function setPreference(target:PendingTarget,key:string,value:unknown){
  checkPendingTarget(target)
  const saved=JSON.stringify(value)
  if(localStorage.getItem(key)!==null)throw Error('Independent workspace preferences are not empty.')
  localStorage.setItem(key,saved)
  recordPendingAllocation(target,async()=>{if(localStorage.getItem(key)===saved)localStorage.removeItem(key)})
  if(localStorage.getItem(key)!==saved)throw Error('Cannot verify restored preferences.')
}
// All files were decoded and validated during read-only preflight; recheck
// exact bytes after storage. No remote generation, provider or filesystem call.
export async function stageWorkspaceLibrary(target:PendingTarget,prepared:Prepared){
  const scope=checkPendingTarget(target),{index,files,projects}=prepared
  const check=()=>{checkPendingTarget(target)}
  const outputs:Creation[]=[],images:Asset[]=[],kits:KitEntry[]=[]
  const sources=new Map(index.media.map(m=>[m.id,m]))
  for(const m of index.media){
    check()
    if(m.source==='generated'){
      if(!m.generation||!localSnapshotCreation({engine:m.generation.engine}))throw Error('Unreviewed generation source.')
      const {engine,prompt,created,parent,pacing}=m.generation
      if(parent&&sources.get(parent)?.source!=='generated')throw Error('Invalid generation parent.')
      outputs.push({id:m.id,engine,prompt,created,credit:m.credit,file:new File([blob(files,m.original)],m.name,{type:m.original.type}),...(parent?{parent}:{}),...(pacing?{pacing}:{})})
    }
  }
  if(outputs.length>40||outputs.reduce((n,c)=>n+c.file.size,0)>128*1024*1024)throw Error('Generation library is too large.')
  const localIds=new Set(outputs.map(c=>c.id))
  for(const m of index.media){
    if(m.source==='generated')continue
    check()
    if(!m.preview||!['image/jpeg','image/png','image/webp'].includes(m.preview.type))throw Error('Missing raster preview.')
    const source=m.source==='upload'?'My uploads':'Generated',format=formats[m.vector?.type??m.original.type]
    const item:Asset={id:m.id,name:m.name,source,kind:m.kind==='photo'?'Photo':'Background',
      category:m.category,collection:m.collection,tags:m.tags,credit:m.credit,rights:m.rights,
      ...(m.creditNote?{creditNote:m.creditNote}:{}),...(m.origin?{origin:m.origin}:{}),
      ...(m.generatedFrom?{generatedFrom:m.generatedFrom}:{}),format,
      original:blob(files,m.original),src:await dataUrl(blob(files,m.preview)),digest:(m.vector??m.original).sha256,
      ...(m.vector?{vectorSource:new Blob([blob(files,m.vector)],{type:'application/octet-stream'})}:{})}
    if(!format||!eligibleSnapshotImage(item,localIds))throw Error('Unreviewed image source.')
    images.push(item)
  }
  for(const entry of index.brands){
    if(entry.kind==='default'){
      const v=parseJSON(files[entry.path])
      if(v.profile)setPreference(target,'studio-brand-palette-v1-'+scope,v.profile)
    }else kits.push({id:entry.id,revision:entry.revision,kit:parseJSON(files[entry.path]) as Kit})
  }
  const storedImages=await stageRows(target,()=>mediaDatabase(scope),'media',images)
  for(const item of storedImages){
    const m=sources.get(item.id)!
    await verifyBlob(item.original,m.original)
    if(m.vector){
      if(!item.vectorSource||item.vectorSource.type!=='application/octet-stream')throw Error('Unsafe restored SVG source.')
      await verifyBlob(new Blob([item.vectorSource],{type:'image/svg+xml'}),m.vector)
    }
    const expected=images.find(i=>i.id===item.id)!
    if(expected.src!==item.src||expected.digest!==item.digest)throw Error('Invalid restored preview.')
    check()
  }
  const storedOutputs=await stageRows(target,()=>database('studio-generation-v1-'+scope,'outputs'),'outputs',outputs)
  for(const item of storedOutputs){await verifyBlob(item.file,sources.get(item.id)!.original);check()}
  await stageRows(target,()=>database(scope+'.brand-kits','profiles'),'profiles',kits)
  const mappings=new Map(projects.map(p=>[snapshotProjectKey(p.source),p.entry.kind==='visual'?p.entry.project.id:'document:'+p.entry.article.id]))
  const map=(keys:string[])=>keys.map(k=>{const key=mappings.get(k);if(!key)throw Error('Missing recovered project.');return key})
  setPreference(target,scope+'.folders',index.folders.map(f=>({...f,items:map(f.items)})))
  setPreference(target,scope+'.stars',map(index.pins))
  setPreference(target,scope+'.studio-media-v1',{saved:index.mediaPins,collections:index.collections})
  check()
}
