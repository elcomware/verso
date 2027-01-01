import { strToU8, zipSync } from 'fflate'
import { hash } from '../../ports/archiveCodec.ts'
import type { Entry } from './backupStore.ts'
import { inventoryBytes, makeRecoveryInventory } from './backupInventory.ts'

// Contains independently sealed local recovery points, NOT the latest
// workspace state or an importable workspace. Ordinary .verso member files
// remain independently usable with the existing project copy workflow.
export async function makeRecoveryArchive(rows:readonly Entry[],load:(row:Entry)=>Promise<Blob>,guard:()=>void,now=Date.now()){
  const payload:Record<string,Uint8Array>={}
  const inventory=await makeRecoveryInventory(rows,async row=>{
    const blob=await load(row)
    guard()
    if(!(blob instanceof Blob)||blob.size!==row.size)throw Error('Invalid recovery archive member')
    const bytes=new Uint8Array(await blob.arrayBuffer())
    guard()
    payload['copies/'+row.key+'.verso']=bytes
    return blob
  },guard,now)
  const entries=inventory.entries.map(entry=>({...entry,path:'copies/'+entry.backupId+'.verso'}))
  // The actual payload must match the canonical inventory, not a later read.
  for(const entry of entries){
    if(await hash(payload[entry.path])!==entry.sha256)throw Error('Invalid recovery archive member')
    guard()
  }
  const manifest=strToU8(JSON.stringify({...inventory,format:'verso.recovery-archive',restoreSupported:false,entries}))
  if(manifest.length>512*1024)throw Error('Excessive recovery archive manifest')
  const checksum=strToU8(await hash(manifest))
  guard()
  // Store members without recompressing their already-sealed ZIP payloads.
  const zipped=zipSync({...payload,'manifest.json':manifest,'manifest.sha256':checksum},{level:0})
  if(zipped.byteLength>inventoryBytes+1024*1024)throw Error('Excessive recovery archive size')
  guard()
  return new Blob([new Uint8Array(zipped)],{type:'application/zip'})
}
