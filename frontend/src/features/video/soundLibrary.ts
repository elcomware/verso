import type { AudioKind, PrimarySlot } from './audioMix'
import { localNamespace } from '../../adapters/platform'

// Only the application can create a bundled reference. Projects cannot supply URLs.
export const studioSounds = {
  'moon.voice.1': { slot:'voice', name:'Moon · English narration', url:new URL('../../../../assets/builtin/audio/moon/voice.mp3', import.meta.url).href },
  'moon.score.1': { slot:'soundtrack', name:'Moon · Instrumental', url:new URL('../../../../assets/builtin/audio/moon/score.mp3', import.meta.url).href },
} as const
export type Recording = keyof typeof studioSounds
export const builtinIDs: Record<PrimarySlot,Recording> = {voice:'moon.voice.1',soundtrack:'moon.score.1'}
const trusted = new WeakMap<File, Recording>()
export const builtinId=(file:File)=>trusted.get(file)
export async function studioFile(ref:Recording) {
  if (!Object.hasOwn(studioSounds,ref)) throw Error('This sound is unavailable in this build.')
  const {url,name} = studioSounds[ref]
  const response = await fetch(url)
  if (!response.ok) throw Error('Unable to load the included track.')
  const file = new File([await response.blob()],name+'.mp3',{type:'audio/mpeg'})
  trusted.set(file, ref)
  return file
}
export type PrivateAudio = { blob:Blob; name:string; refs:number; saved?:AudioKind; duration:number }
export type TrackFile = { name:string; asset?:string; builtin?:Recording; blob?:Blob }
export const prefix=(scope=localNamespace())=>'library:'+encodeURIComponent(scope)+':'
export async function fileRef(file:File, scope:string):Promise<TrackFile> {
  const builtin=builtinId(file)
  if (builtin) return {name:file.name,builtin}
  const key=crypto.subtle
    ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
    : Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  return {name:file.name,asset:prefix(scope)+key}
}

// Count references atomically. A saved recording survives removal from the project.
export function linkFile(store:IDBObjectStore,key:string,scope:string,next?:TrackFile,file?:File,duration=0,restore=false,linked?:()=>void) {
  const previous=store.get(key)
  previous.onsuccess=()=>{
    const prior=previous.result as TrackFile|undefined
    if(prior?.asset && !prior.asset.startsWith(prefix(scope))) {store.transaction.abort();return}
    if(prior?.asset!==next?.asset) {
      if(prior?.asset){
        const id=prior.asset
        const get=store.get(id)
        get.onsuccess=()=>{
          const old=get.result as PrivateAudio|undefined
          if(!old)return
          if(old.refs<=1&&!old.saved)store.delete(id)
          else store.put({...old,refs:Math.max(0,old.refs-1)},id)
        }
      }
      if(next?.asset&&file){
        const id=next.asset, asset=store.get(id)
        asset.onsuccess=()=>{
          const found=asset.result as PrivateAudio|undefined
          store.put(found?{...found,refs:found.refs+1}:
            {blob:new Blob([file],{type:file.type}),name:file.name,refs:1,duration},id)
        }
      }
    }
    const write=next ? store[restore?'add':'put'](next,key) : store.delete(key)
    // The asset reads above enqueue their reference-count writes before this
    // callback. A batch can now safely link a second copy of the same asset.
    if(linked)write.onsuccess=linked
  }
}
