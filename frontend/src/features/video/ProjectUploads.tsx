import { useState, useEffect } from 'react'
import { AudioLines, Film, Plus, ListVideo, Upload } from 'lucide-react'
import type { Project } from '../projects/model'
import { clipKey, saveClip } from './motion'
import { savedAudio, type Soundtrack } from './motionAudio'
import { slots, type Slot } from './audioMix'
import { builtinId } from './soundLibrary'

export type InputFile={file:File;asset?:string}
type Row = InputFile & {seconds:number; slot?:Slot; index?:number}
function Player({file,video}:{file:File;video:boolean}){
  const [url,set]=useState<string>()
  useEffect(()=>{
    const link=URL.createObjectURL(file)
    set(link)
    return ()=>URL.revokeObjectURL(link)
  },[file])
  if(!url)return null
  return video?<video controls preload="metadata" playsInline src={url}/>:<audio controls preload="metadata" src={url}/>
}
export function ProjectUploads({project,tracks,pickVideo,pickAudio,use,select,fr,busy,canReadAudio}:{
  project:Project;tracks:Partial<Record<Slot,Soundtrack>>
  pickVideo:()=>void;pickAudio:()=>void;use:(files:InputFile[])=>void
  select:(index:number|Slot)=>void;fr:boolean;busy:boolean;canReadAudio:boolean
}){
  const [list,set]=useState<Row[]>(),[order,sequence]=useState<Row[]>([]),[failure,warn]=useState(false)
  const msg=(en:string,french:string)=>fr?french:en
  useEffect(()=>{
    let live=true
    async function load(){
      const rows:Row[]=[],seen=new Set<string>()
      for(const [index,scene] of project.pages.entries()){
        const source=scene.timing?.source
        if(!source||seen.has(source.asset))continue
        seen.add(source.asset)
        const file=await saveClip(clipKey(project.id,source.asset))
        if(file)rows.push({file,...source,index})
        else if(live)warn(true)
      }
      if(canReadAudio){
        for(const slot of slots){
          const s=tracks[slot]
          if(!s||builtinId(s.file))continue
          rows.push({file:s.file,seconds:s.buffer.duration,slot})
        }
        for(const a of await savedAudio()){
          if(!rows.some(r=>r.file.name===a.name&&r.file.size===a.blob.size))
            rows.push({file:new File([a.blob],a.name,{type:a.blob.type}),seconds:a.duration})
        }
      }
      if(live)set(rows)
    }
    load().catch(()=>{if(live)warn(true)})
    return ()=>{live=false}
  },[project,tracks,canReadAudio])
  return <div className="pm-uploads" onPlayCapture={e=>e.currentTarget.querySelectorAll<HTMLMediaElement>('video,audio').forEach(el=>{if(el!==e.target)el.pause()})}>
    <div>
      <button onClick={pickVideo} disabled={busy} data-access="video.import"><Upload/>{msg('Upload video','Importer une vidéo')}</button>
      <button onClick={pickAudio} disabled={busy} data-access="audio.import"><AudioLines/>{msg('Upload audio','Importer un son')}</button>
    </div>
    {failure&&<small role="alert">{msg('Some files are unavailable on this device.','Certains fichiers sont indisponibles sur cet appareil.')}</small>}
    {!list&&!failure&&<small>{msg('Loading…','Chargement…')}</small>}
    {list&&!list.length&&<small>{msg('Upload one or more clips to start your timeline.','Importez un ou plusieurs clips pour commencer.')}</small>}
    {list?.map((row,n)=>{
      const {file,asset,slot,index,seconds}=row
      const pos=order.indexOf(row)
      return <article key={n}>
        <div><b title={file.name}>{asset?<Film/>:<AudioLines/>}{file.name}</b><small>{seconds.toFixed(1)} s</small></div>
        <Player file={file} video={!!asset}/>
        <div>
          {(slot||index!==undefined)&&<button onClick={()=>select(slot??index!)}>{msg('Locate','Afficher')}</button>}
          {asset&&<button data-access="video.join" aria-pressed={pos>=0} onClick={()=>sequence(pos>=0?order.filter(v=>v!==row):[...order,row])}>
            <ListVideo/>{pos>=0?'#'+(pos+1):msg('Queue','Sélectionner')}</button>}
          <button disabled={busy} data-access={asset?'video.import':'audio.import'} onClick={()=>use([row])}><Plus/>{msg('Add','Ajouter')}</button>
        </div>
      </article>
    })}
    {!!order.length&&<div className="pm-queue">
      <button onClick={()=>sequence([])}>{msg('Clear','Effacer')}</button>
      <button disabled={busy} data-access="video.join" onClick={()=>use(order)}>{msg('Join clips','Joindre les clips')} ({order.length})</button>
    </div>}
  </div>
}
