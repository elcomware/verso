import { useEffect, useRef, useState } from 'react'
import { Bookmark, FolderOpen, RefreshCw, Upload } from 'lucide-react'
import { builtinId, builtinIDs, studioFile, studioSounds, type Recording } from './soundLibrary'
import { forgetAudio, rememberAudio, savedAudio, shoreline, type Soundtrack, type SavedAudio } from './motionAudio'
import { audioKind, type Slot } from './audioMix'

type Props={
  slot:Slot; sound?:Soundtrack; busy:boolean; fr:boolean; playing:boolean
  pick:()=>void; stop:()=>void; choose:(file:File,slot:Slot)=>Promise<boolean>
}

function PrivatePlayer({blob,name}:{blob:Blob;name:string}){
  const [src,set]=useState<string>()
  useEffect(()=>{
    const url=URL.createObjectURL(blob)
    set(url)
    return ()=>URL.revokeObjectURL(url)
  },[blob])
  return <audio controls preload="none" aria-label={name} src={src}/>
}

// The installed app permits media playback from blob URLs only. Preview the
// same verified built-in file that will be placed on the timeline.
function IncludedAudio({recording,fr,disabled,label,use}:{
  recording: Recording; fr: boolean; disabled: boolean; label: string; use: (file:File)=>void
}){
  const [file,setFile]=useState<File>()
  const [failed,fail]=useState(false)
  useEffect(()=>{
    let live=true
    void studioFile(recording).then(sound=>{ if(live)setFile(sound) }).catch(()=>{ if(live)fail(true) })
    return ()=>{live=false}
  },[recording])
  if(failed)return <small role="alert">{fr?'Son inclus indisponible.':'The included recording is unavailable.'}</small>
  return <>
    {file&&<PrivatePlayer blob={file} name={studioSounds[recording].name}/>}
    <button type="button" disabled={disabled||!file} data-access={'audio.'+recording} onClick={()=>file&&use(file)}>{label}</button>
  </>
}

function Ambience({label,disabled,use}:{label:string;disabled:boolean;use:(file:File)=>void}){
  const [file]=useState(shoreline)
  return <>
    <PrivatePlayer blob={file} name={label}/>
    <button type="button" disabled={disabled} data-access="audio.shoreline" onClick={()=>use(file)}>{label}</button>
  </>
}

export function AudioLibrary({slot,sound,busy,fr,playing,stop,choose,pick}:Props){
  const [open,toggle]=useState(false), [replacing,replace]=useState(false), [saving,wait]=useState(false)
  const [items,setItems]=useState<SavedAudio[]>([]),[error,say]=useState('')
  const area=useRef<HTMLDivElement>(null)
  const pause=(except?:EventTarget)=>area.current?.querySelectorAll('audio').forEach(a=>{if(a!==except)a.pause()})
  useEffect(()=>{if(playing)pause()},[playing])
  useEffect(()=>{ replace(false);toggle(false) },[sound?.file])
  const kind=audioKind(slot),ref=kind==='effects'?undefined:builtinIDs[kind]
  const entry=ref&&studioSounds[ref]
  const t=(a:string,b:string)=>fr?b:a
  const useLabel=sound?t('Replace track','Remplacer la piste'):kind==='voice'?t('Use voiceover','Utiliser la voix'):
    kind==='effects'?t('Use sound effect','Utiliser cet effet'):t('Use music','Utiliser la musique')
  const disabled=busy||saving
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
    {sound&&<>
      <b>{sound.file.name}</b>
      <PrivatePlayer blob={sound.file} name={t('Listen to original','Écouter l’original')}/>
      <button type="button" disabled={disabled} data-access="audio.replace" aria-expanded={replacing} onClick={()=>{pause();replace(!replacing)}}>
        <RefreshCw/>{replacing?t('Cancel replacement','Annuler le remplacement'):t('Replace audio','Remplacer le son')}
      </button>
      {!builtinId(sound.file)&&<button type="button" disabled={disabled}
        data-access="audio.save" onClick={()=>void run(async()=>{await rememberAudio(sound,slot);await refresh();toggle(true)})}>
        <Bookmark/>{t('Save to My audio','Enregistrer dans mes enregistrements')}</button>}
    </>}
    {(!sound||replacing)&&<>
      <button type="button" data-access="audio.import" className="pm-import-audio" disabled={disabled} onClick={()=>{stop();pause();pick()}}>
        <Upload/>{kind==='voice'?t('Import audio for voiceover','Importer une voix off'):t('Import audio','Importer un son')}
      </button>
      <div className="pm-recording">
        <b>{entry?(fr?(kind==='voice'?'Lune · Narration en anglais':'Lune · Instrumental'):entry.name):t('Shoreline','Bord de mer')}</b>
        <small>{t('Included with Verso','Inclus dans Verso')} · {entry?'3 min':'32 s'}</small>
        {entry&&ref?<IncludedAudio key={ref} recording={ref} fr={fr} disabled={disabled} label={useLabel}
          use={file=>void run(()=>add(file))}/>:<Ambience label={t('Shoreline ambience','Ambiance marine')} disabled={disabled} use={file=>void run(()=>add(file))}/>}
      </div>
    </>}
    <button type="button" disabled={saving} data-access="audio.library" aria-expanded={open} onClick={()=>{
      toggle(!open)
      if(!open)void run(refresh)
    }}><FolderOpen/>{t('My audio','Mes enregistrements')}</button>
    {open&&<>
      <small>{t('Private to this workspace on this device.','Privé dans cet espace sur cet appareil.')}</small>
      {!items.length&&<small>{t('Import a recording, then choose Save to My audio to reuse it here.','Importez un enregistrement, puis conservez-le ici avec Enregistrer.')}</small>}
      {items.map(item=><div key={item.id} className="pm-recording">
        <b>{item.name}</b>
        <PrivatePlayer blob={item.blob} name={item.name}/>
        <button type="button" disabled={disabled} data-access="audio.library" onClick={()=>void run(()=>add(new File([item.blob],item.name,{type:item.blob.type})))}>{useLabel}</button>
        <button type="button" disabled={disabled} data-access="audio.library" onClick={()=>void run(async()=>{await forgetAudio(item.id);await refresh()})}>
          {t('Remove from My audio','Retirer de mes enregistrements')}</button>
      </div>)}
    </>}
    {error&&<small role="alert">{error}</small>}
  </div>
}
