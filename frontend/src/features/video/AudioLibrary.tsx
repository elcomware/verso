import { useEffect, useRef, useState } from 'react'
import {Music, Mic, Bookmark} from 'lucide-react'
import { builtinId, builtinIDs, studioFile, studioSounds } from './soundLibrary'
import { forgetAudio, rememberAudio, savedAudio, type Soundtrack, type SavedAudio } from './motionAudio'
import type { Slot } from './audioMix'

type Props={
  slot:Slot; sound?:Soundtrack; busy:boolean; fr:boolean; playing:boolean
  stop:()=>void; choose:(file:File,slot:Slot)=>Promise<boolean>
}

function PrivatePlayer({blob}:{blob:Blob}){
  const [src,set]=useState<string>()
  useEffect(()=>{
    const url=URL.createObjectURL(blob)
    set(url)
    return ()=>URL.revokeObjectURL(url)
  },[blob])
  return <audio controls preload="none" src={src}/>
}

export function AudioLibrary({slot,sound,busy,fr,playing,stop,choose}:Props){
  const [open,toggle]=useState(false),[saving,wait]=useState(false)
  const [items,setItems]=useState<SavedAudio[]>([]),[error,say]=useState('')
  const area=useRef<HTMLDivElement>(null)
  const pause=(except?:EventTarget)=>area.current?.querySelectorAll('audio').forEach(a=>{if(a!==except)a.pause()})
  useEffect(()=>{if(playing)pause()},[playing])
  const music=slot==='soundtrack',ref=builtinIDs[slot],entry=studioSounds[ref]
  const t=(a:string,b:string)=>fr?b:a
  const label=music?t('Background music','Musique de fond'):t('Voiceovers','Voix off')
  const useLabel=music?(sound?t('Replace soundtrack','Remplacer la musique'):t('Use music','Utiliser la musique')):
    (sound?t('Replace voiceover','Remplacer la voix'):t('Use voiceover','Utiliser la voix'))
  async function run(action:()=>Promise<unknown>){
    wait(true);say('')
    try{ await action() }
    catch(e){say(e instanceof Error?e.message:t('Could not load audio.','Son indisponible.'))}
    finally{wait(false)}
  }
  async function refresh(){setItems(await savedAudio())}
  async function add(file:File){
    pause();stop()
    if(await choose(file,slot))toggle(false)
  }
  return <div className="pm-library-audio" ref={area} onPlayCapture={e=>{stop();pause(e.target)}}>
    <button type="button" disabled={saving} aria-expanded={open} onClick={()=>{
      toggle(!open)
      if(!open)void run(refresh)
    }}>{music?<Music/>:<Mic/>}{label}</button>
    {open&&<>
      <div className="pm-recording">
        <b>{entry.name}</b>
        <small>{t('Included with Verso','Inclus dans Verso')} · 3 min</small>
        <audio controls preload="metadata" src={entry.url} aria-label={entry.name}/>
        <button type="button" disabled={busy||saving} onClick={()=>void run(async()=>add(await studioFile(ref)))}>{useLabel}</button>
      </div>
      <b>{t('My audio','Mes enregistrements')}</b>
      <small>{t('Private to this workspace on this device.','Privé dans cet espace sur cet appareil.')}</small>
      {!items.length&&<small>{t('Import a recording, then choose Save to My audio to reuse it here.','Importez un enregistrement, puis conservez-le ici avec Enregistrer.')}</small>}
      {items.map(item=><div key={item.id} className="pm-recording">
        <b>{item.name}</b>
        <PrivatePlayer blob={item.blob}/>
        <button type="button" disabled={busy||saving} onClick={()=>void run(()=>add(new File([item.blob],item.name,{type:item.blob.type})))}>{useLabel}</button>
        <button type="button" disabled={busy||saving} onClick={()=>void run(async()=>{await forgetAudio(item.id);await refresh()})}>
          {t('Remove from My audio','Retirer de mes enregistrements')}</button>
      </div>)}
    </>}
    {sound&&!builtinId(sound.file)&&<button type="button" disabled={busy||saving}
      onClick={()=>void run(async()=>{await rememberAudio(sound,slot);await refresh();toggle(true)})}>
      <Bookmark/>{t('Save to My audio','Enregistrer dans mes enregistrements')}</button>}
    {error&&<small role="alert">{error}</small>}
  </div>
}
