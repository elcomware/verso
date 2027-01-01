import type { Handoff, HostCall } from './host.ts'

// Base64 plus JSON envelope stays below the Wails 512 KiB threshold.
export const chunkSize=360*1024

// Guard the selected local operation at every asynchronous boundary, notably
// the native save picker and immediately before committing the temporary file.
export async function saveNativeFile(blob:Blob,filename:string,invoke:HostCall,guard:()=>void,base64:(part:Blob)=>Promise<string>):Promise<Handoff>{
  guard()
  if(!(await invoke<boolean>('Begin',filename,blob.size)))return 'cancelled'
  try{
    guard()
    for(let offset=0;offset<blob.size;offset+=chunkSize){
      const data=await base64(blob.slice(offset,offset+chunkSize))
      guard()
      await invoke<void>('Append',offset,data)
      guard()
    }
    guard()
    return await invoke<Handoff>('Finish')
  }catch(error){
    await invoke<void>('Abort').catch(()=>undefined)
    throw error
  }
}
