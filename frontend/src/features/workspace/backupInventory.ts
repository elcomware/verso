import type { Entry } from './backupStore.ts'

export const inventoryLimit=32
export const inventoryBytes=128*1024*1024
const safeId=/^[\w-]{1,64}$/
const safeKey=/^[0-9a-f]{32}$/
const bounded=(n:number,min:number,max:number)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const invalid=()=>Error('Invalid or excessive recovery inventory')

export function backupFilename(row:Pick<Entry,'name'|'revision'>) {
  return (row.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,64)||'Verso')+'-v'+row.revision+'.verso'
}

export function sameBackupEntry(a:Entry,b:Entry) {
  return a.key===b.key&&a.project===b.project&&a.kind===b.kind&&a.name===b.name&&a.revision===b.revision&&
    a.time===b.time&&a.automatic===b.automatic&&a.size===b.size&&a.count===b.count&&a.media===b.media
}

function valid(row:Entry) {
  return !!row&&typeof row.key==='string'&&safeKey.test(row.key)&&typeof row.project==='string'&&safeId.test(row.project)&&
    ['visual','article','book'].includes(row.kind)&&typeof row.name==='string'&&!!row.name.trim()&&row.name.length<=512&&
    !/[\p{Cc}]/u.test(row.name)&&typeof row.automatic==='boolean'&&bounded(row.revision,0,Number.MAX_SAFE_INTEGER)&&
    bounded(row.time,1,Number.MAX_SAFE_INTEGER)&&bounded(row.size,1,inventoryBytes)&&
    bounded(row.count,0,100000)&&bounded(row.media,0,1024)
}

// Validate selection before opening any local storage or allocating archive bytes.
export function checkRecoverySelection(rows:readonly Entry[]){
  if(!Array.isArray(rows)||rows.length<1||rows.length>inventoryLimit||
    !rows.every(valid)||new Set(rows.map(row=>row.key)).size!==rows.length)throw invalid()
  const totalBytes=rows.reduce((total,row)=>total+row.size,0)
  if(totalBytes>inventoryBytes)throw invalid()
  return totalBytes
}

// The reader supplied by the workspace validates the existing sealed .verso
// and current authorization. Hash one file at a time, never retain payloads.
// This receipt is not a backup archive, a proof of ownership, or a restore API.
export async function makeRecoveryInventory(rows:readonly Entry[],load:(row:Entry)=>Promise<Blob>,guard:()=>void,now=Date.now()) {
  guard()
  if(!bounded(now,1,Number.MAX_SAFE_INTEGER))throw invalid()
  const totalBytes=checkRecoverySelection(rows)
  const entries=[]
  for(const row of rows){
    guard()
    const file=await load(row)
    guard()
    if(!(file instanceof Blob)||file.size!==row.size)throw invalid()
    const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
    guard()
    entries.push({backupId:row.key,projectId:row.project,kind:row.kind,name:row.name,
      // Writing portable files do not encode the source revision; this is the
      // local backup record, not an independently authenticated writing revision.
      recordedRevision:row.revision,createdAt:row.time,automatic:row.automatic,
      filename:backupFilename(row),bytes:row.size,sha256:Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''),
      contentCount:row.count,mediaCount:row.media})
  }
  guard()
  return {format:'verso.recovery-inventory',version:1,scope:'selected-local-project-backups',verifiedAt:now,totalBytes,entries}
}
