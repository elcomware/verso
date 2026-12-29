import { localNamespace, studioFetch } from '../../adapters/platform'
import type { Project } from '../projects/model'
import { maxAudioBytes, maxAudioSeconds, readMix, slots, type Slot } from '../video/audioMix'
import {
  accountMixState, acknowledgeAccountMix, installAccountMix, readAccountControls,
  readAccountMix, requireApproval, type AccountTrack,
} from '../video/motionAudio'
import {
  checksum, chunk, receive, send, sourceName, sourcePath, sourceSlot, SourceFailure, transfer,
  type Meta, type Progress,
} from './sourceTransfer'

type RemoteTrack = Meta & {slot:string}
type Manifest = {version:string; published:boolean; tracks:RemoteTrack[]}
type SourceProject = Pick<Project,'id'|'locale'>
const conflict = 'Audio changed on another device. Open Sync project to review both mixes.'
const changed = 'Audio changed during transfer. Review the tracks and retry.'
const interrupted = 'Transfer interrupted. Your existing audio is safe.'
const bySlot = new Map(slots.map(slot => [sourceSlot(slot),slot]))
export function localSlot(id:string):Slot {
  const slot=bySlot.get(id)
  if(!slot)throw Error('Unrecognised audio track.')
  return slot
}
function checkScope(scope:string) {
  if (scope!==localNamespace()) throw Error('Workspace changed. Reopen the project.')
}
async function manifest(id:string, update?:{version:string;tracks:RemoteTrack[]}):Promise<Manifest> {
  const res=await studioFetch(sourcePath(id,'mix')+'0',update ? {
    method:'PUT',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...update,shareAudio:true}),
  } : {cache:'no-store'})
  if([401,403,413].includes(res.status))throw new SourceFailure(res.status)
  if(res.status===409)throw Error(conflict)
  if(res.status===400||res.status===404)throw Error('Check that both Verso and the account server support audio mixes.')
  if(!res.ok)throw Error(interrupted)
  const m:Manifest=await res.json()
  if(!/^[0-9a-f]{64}$/.test(m.version)||typeof m.published!=='boolean'||!Array.isArray(m.tracks)||
    m.tracks.length>slots.length||new Set(m.tracks.map(t=>t.slot)).size!==m.tracks.length)throw Error(interrupted)
  for(const track of m.tracks){
    localSlot(track.slot)
    readMix(track,maxAudioSeconds)
    if(!Number.isInteger(track.size)||track.size<=0||track.size>maxAudioBytes||
      !/^[0-9a-f]{64}$/.test(track.hash)||!track.mime.startsWith('audio/'))throw Error(interrupted)
  }
  return m
}

export async function accountInventory(id:string) {
  const remote=await manifest(id)
  const local=await accountMixState(id)
  const status = !remote.published?'separate':local.version!==remote.version?'changed':local.dirty?'local':'synced'
  return {published:remote.published,slots:remote.tracks.map(t=>localSlot(t.slot)),status} as const
}

// Start with an immutable, workspace-scoped selection. No source data is
// sent by review. The user sees which files will replace which account copy.
export async function reviewAudio(p:SourceProject, upload:boolean) {
  const scope=localNamespace()
  const local=await readAccountMix(p.id)
  if(upload){
    for(const {slot,mix} of local.tracks)requireApproval(mix,slot,p.locale==='fr')
    if(!local.tracks.length&&!local.version)throw Error(p.locale==='fr'?'Ajoutez une piste audio.':'Add a track in Audio first.')
  }
  checkScope(scope)
  const remote=await manifest(p.id)
  if(!upload&&!remote.published&&!remote.tracks.length)
    throw Error(p.locale==='fr'?'Aucune piste dans le compte.':'No audio has been uploaded for this project.')
  return {scope,id:p.id,upload,local,remote}
}
export type AudioReview=Awaited<ReturnType<typeof reviewAudio>>
const originalMatches=(a:Meta|undefined,b:Meta)=>a?.hash===b.hash&&a?.size===b.size&&a?.mime===b.mime

// Upload changed files to temporary slots. The account keeps its last complete
// mix through network failures, quota errors and competing device saves.
export async function uploadAudio(id:string, review:AudioReview, progress:Progress) {
  const {local,remote,scope}=review
  if(!review.upload||review.id!==id)throw Error(changed)
  const check=()=>checkScope(scope)
  const unchanged=async()=>{
    check()
    if((await accountMixState(id)).generation!==local.generation)throw Error(changed)
  }
  await unchanged()
  const tracks:RemoteTrack[]=[]
  for(const [i,{slot,file,mix}] of local.tracks.entries()){
    requireApproval(mix,slot)
    const key=sourceSlot(slot)
    const report=(n:string)=>progress((i+1)+' / '+local.tracks.length+' · '+n)
    report('0%')
    const meta:Meta={...mix,name:sourceName(file),mime:file.type.split(';')[0].toLowerCase(),
      size:file.size, hash:await checksum(file)}
    check()
    if(!originalMatches(remote.tracks.find(t=>t.slot===key),meta)){
      const path=sourcePath(id,'pending-'+key)
      const pending=await transfer(path,-1)
      await send(path,file,mix,pending,report,meta,check)
    }
    tracks.push({...meta,slot:key})
    report('100%')
  }
  await unchanged()
  const saved=await manifest(id,{version:remote.version,tracks})
  if(!saved.published)throw Error(interrupted)
  await acknowledgeAccountMix(id,saved.version,local.generation,scope,local.version)
}

async function install(id:string,scope:string,remote:Manifest,generation:number,progress:Progress,alive:()=>boolean) {
  const check=()=>{
    if(!alive())throw Error(interrupted)
    checkScope(scope)
  }
  check()
  const local=await readAccountMix(id)
  if(generation!==local.generation) throw Error(changed)
  const tracks:AccountTrack[]=[]
  for(const [i,meta] of remote.tracks.entries()){
    check()
    const slot=localSlot(meta.slot)
    const report=(n:string)=>progress((i+1)+' / '+remote.tracks.length+' · '+n)
    report('0%')
    const here=local.tracks.find(t=>t.slot===slot)?.file
    let file:File
    if(here&&here.size===meta.size&&here.type===meta.mime&&await checksum(here)===meta.hash){
      file=!meta.name||here.name===meta.name?here:new File([here],meta.name,{type:meta.mime})
    }else{
      file=await receive(sourcePath(id,meta.slot),{...meta,next:Math.ceil(meta.size/chunk)},report,check)
    }
    tracks.push({slot,file,mix:readMix(meta,maxAudioSeconds)})
    report('100%')
  }
  check()
  // Even an empty mix (a deliberate deletion) needs a fresh version check.
  if((await manifest(id)).version!==remote.version)throw Error(conflict)
  check()
  await installAccountMix(id,tracks,remote.version,generation,scope)
}

export async function restoreAudio(id:string,review:AudioReview,progress:Progress) {
  if(review.upload||review.id!==id)throw Error(changed)
  return install(id,review.scope,review.remote,review.local.generation,progress,()=>true)
}

// Only previously shared, still-approved tracks can follow the editor's
// automatic saves. Only settings are submitted, never the audio bytes.
async function pushSettings(id:string,scope:string) {
  checkScope(scope)
  const local=await readAccountControls(id)
  if(!local.version||!local.dirty||local.filesChanged||local.tracks.some(t=>!t.mix.approved))return
  checkScope(scope)
  const remote=await manifest(id)
  if(!remote.published||remote.tracks.length!==local.tracks.length)throw Error(conflict)
  const tracks=remote.tracks.map(t=>{
    const edit=local.tracks.find(item=>item.slot===localSlot(t.slot))
    if(!edit||!t.approved)throw Error(conflict)
    return {...t,...edit.mix}
  })
  checkScope(scope)
  if((await accountMixState(id)).generation!==local.generation)return
  // A lost acknowledgement is harmless. A different remote edit needs review.
  if(remote.version!==local.version){
    if(remote.tracks.some((t,i)=>JSON.stringify(readMix(t,maxAudioSeconds))!==JSON.stringify(readMix(tracks[i],maxAudioSeconds))))throw Error(conflict)
    // Compare originals too before accepting a newer account version.
    const here=await readAccountMix(id)
    for(const t of remote.tracks){
      const file=here.tracks.find(row=>row.slot===localSlot(t.slot))?.file
      if(!file||sourceName(file)!==t.name||file.type!==t.mime||await checksum(file)!==t.hash)throw Error(conflict)
    }
  }
  checkScope(scope)
  const saved=remote.version===local.version?await manifest(id,{version:local.version,tracks}):remote
  await acknowledgeAccountMix(id,saved.version,local.generation,scope,local.version)
}

const sending=new Map<string, Promise<void>>()
export function saveAccountSettings(id:string,scope:string){
  const key=JSON.stringify([scope,id])
  const task=(sending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>pushSettings(id,scope))
  sending.set(key,task)
  const done=()=>{if(sending.get(key)===task)sending.delete(key)}
  task.then(done,done)
  return task
}

export async function openAccountAudio(id:string,scope:string,progress:Progress,alive:()=>boolean,write:boolean) {
  checkScope(scope)
  const state=await accountMixState(id)
  if(!alive())return false
  if(state.dirty){
    if(write&&state.version&&!state.filesChanged)await saveAccountSettings(id,scope)
    return false
  }
  checkScope(scope)
  const remote=await manifest(id)
  if(!alive()||!remote.published||remote.version===state.version)return false
  await install(id,scope,remote,state.generation,progress,alive)
  return true
}
