import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { localNamespace, subscribeToSync, syncForProject } from '../../adapters/platform'

// Keep a project open across mode changes. A new device only fetches media
// for an opted-in, current document with access to account originals.
export function useAccountAudio(id:string, enabled:boolean, write:boolean, fr:boolean, notify:(s:string)=>void) {
  const status=useSyncExternalStore(subscribeToSync,()=>syncForProject(id))
  const scope=localNamespace()
  const key=enabled && status==='synced'?JSON.stringify([id,scope]):''
  const [checked,done]=useState('')
  const [revision,reload]=useState(0)
  const [progress,report]=useState('')
  const timers=useRef(new Map<string,number>())
  const message=useRef(notify)
  message.current=notify
  useEffect(()=>{
    if(!key){done('');return}
    let live=true
    const alive=()=>live&&scope===localNamespace()&&syncForProject(id)==='synced'
    const failure=()=>{
      if(alive())message.current(fr?'Audio local conservé. Vérifiez la synchronisation du projet.':
        'Local audio kept. Open Sync project to review or retry audio transfer.')
    }
    const run=async()=>{
      done('')
      report('')
      try {
        const {openAccountAudio}=await import('./accountAudio')
        if(!alive())return
        const restored=await openAccountAudio(id,scope,value=>{if(alive())report(value)},alive,write)
        if(restored&&alive())reload(n=>n+1)
      }catch{ failure() }
      finally{if(live){done(key);report('')}}
    }
    void run()
    window.addEventListener('online',run)
    return ()=>{live=false;window.removeEventListener('online',run)}
  },[key,write])
  function edited(){
    if(!key||!write)return
    clearTimeout(timers.current.get(key))
    // Coalesce rapid slider moves. The local write finishes first and remains
    // dirty through offline edits or concurrent account changes.
    timers.current.set(key,window.setTimeout(async()=>{
      timers.current.delete(key)
      if(localNamespace()!==scope||syncForProject(id)!=='synced')return
      try{
        const {saveAccountSettings}=await import('./accountAudio')
        await saveAccountSettings(id,scope)
      }catch{
        if(localNamespace()===scope)message.current(fr?'Mixage local conservé. Vérifiez la synchronisation du projet.':
          'Mix saved on this device. Open Sync project to review or retry.')
      }
    },350))
  }
  return {busy:!!key&&checked!==key,progress,revision,edited}
}
