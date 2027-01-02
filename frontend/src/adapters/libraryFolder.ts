import { base64 } from './blob.ts'
import { desktop } from './wails.ts'
import { hash } from '../ports/nativeFiles.ts'

type HostDirectory={host:'desktop';id:string;name:string;free:number;capacity?:number}
export type Directory=FileSystemDirectoryHandle|HostDirectory
type Picker={showDirectoryPicker?:(args:{mode:'readwrite'})=>Promise<FileSystemDirectoryHandle>}
export const folderPicker=()=>desktop||!!(window as Picker).showDirectoryPicker
type Disk={folder:string;projects:number;free:number;capacity?:number;files?:unknown}
async function host<T>(payload?:object,params?:URLSearchParams):Promise<T>{
  if(!desktop)throw Error('Desktop only')
  const {studioFetch}=await import('./platform.ts')
  const path='/api/device-library'+(params?'?'+params:'')
  const response=await studioFetch(path,payload?
    {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:
    {cache:'no-store'})
  if(!response.ok)throw Error('Folder unavailable')
  return response.json()
}
export const diskUsage=async()=>desktop?host<Disk>():undefined

export async function chooseDirectory():Promise<Directory|undefined>{
  if(!desktop)return (window as Picker).showDirectoryPicker!({mode:'readwrite'})
  const folder=await host<HostDirectory&{cancel?:boolean}>({op:'choose'})
  if(folder.cancel)return
  return {...folder,host:'desktop'}
}

// File System Access does not disclose the selected volume's free space.
// Every host verifies all writes before activating the destination.
export async function allocate(parent:Directory,bytes:number):Promise<Directory>{
  if('host' in parent){
    if(bytes>parent.free)throw Error('Insufficient space')
    const result=await host<{name:string}>({op:'create',id:parent.id,total:bytes})
    return {...parent,name:result.name}
  }
  return parent.getDirectoryHandle('Verso-'+crypto.randomUUID(),{create:true})
}
// A saved directory handle can outlive its permission or removable disk.
export async function accessible(dir:Directory){
  try{
    if('host' in dir)return await host<boolean>(undefined,new URLSearchParams({id:dir.id,check:'1'}))
    if('keys' in dir&&typeof dir.keys==='function')await dir.keys().next()
    else if('queryPermission' in dir&&typeof dir.queryPermission==='function')return (await dir.queryPermission())==='granted'
    return true
  }catch{return false}
}
export async function readOriginal(dir:Directory,key:string):Promise<Blob>{
  if(!('host' in dir))return (await dir.getFileHandle(key)).getFile()
  const parts:BlobPart[]=[]
  let offset=0,total=0
  do{
    const query=new URLSearchParams({id:dir.id,digest:key,offset:String(offset)})
    const answer=await host<{data:string;total:number}>(undefined,query)
    if(!offset)total=answer.total
    if(!Number.isSafeInteger(total)||answer.total!==total||total<=0||total>512*1024*1024)throw Error()
    const bytes=Uint8Array.from(atob(answer.data),c=>c.charCodeAt(0))
    if(!bytes.length||offset+bytes.length>total)throw Error()
    parts.push(bytes)
    offset+=bytes.length
  }while(offset<total)
  return new Blob(parts)
}
export async function verify(blob:Blob,key:string) {
  if (!blob || (await hash(new Uint8Array(await blob.arrayBuffer()))) !== key)
    throw Error('Missing or corrupt original')
}
async function save(dir:Directory,key:string,blob:Blob) {
  if('host' in dir) {
    for(let offset=0;offset<blob.size;){
      const end=Math.min(offset+320*1024,blob.size)
      const written=await host<number>({op:'write',id:dir.id,digest:key,offset,total:blob.size,
        data:await base64(blob.slice(offset,end))})
      if(written!==end&&written!==blob.size)throw Error()
      offset=written
    }
    return
  }
  const handle=await dir.getFileHandle(key,{create:true})
  if((await handle.getFile()).size)return
  const writer=await handle.createWritable()
  try{
    await writer.write(blob)
    await writer.close()
  }catch(error){
    await writer.abort().catch(()=>{})
    throw error
  }
}
export async function copy(dir:Directory,blobs:Map<string,Blob>,guard:()=>void) {
  for(const [key,blob] of blobs){
    guard()
    await verify(blob,key)
    await save(dir,key,blob)
    await verify(await readOriginal(dir,key),key)
  }
}
