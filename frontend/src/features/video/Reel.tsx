import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { blankPage, createProject, id, type Locale, type Project } from '../projects/model'
import { defaults } from '../animation/timing'
import { clips, sampleFile } from './sampleFiles'
import { localVideo, releaseVideo } from './clipPreview'
import { clipKey, saveClip } from './motion'
import { describeClip } from './clipIdentity'

type Props={ locale:Locale; name:string; open:(doc:Project)=>Promise<void>}

// Persist originals only when the editor takes ownership. If opening the
// project fails, remove just the files inserted by this attempt.
export async function startReel({open,name,locale}:Props,signal:AbortSignal) {
  const p=createProject()
  p.videoProject=true
  p.name=name
  p.locale=locale
  p.pages=[]
  const stored:string[]=[]
  try {
    for(const clip of clips){
      signal.throwIfAborted()
      const file=await sampleFile(clip)
      const video=await localVideo(file,locale,signal)
      const poster=document.createElement('canvas')
      const page=blankPage()
      try {
        poster.width=video.videoWidth
        poster.height=video.videoHeight
        poster.getContext('2d')!.drawImage(video,0,0)
        page.picture=poster.toDataURL('image/jpeg',.84)
        page.duration=3
        page.timing={...defaults,effect:'None',keys:[],source:await describeClip(file,id(),video.duration)}
      } finally {
        poster.width=0
        releaseVideo(video)
      }
      page.en.title=clip.en
      page.fr.title=clip.fr
      page.en.alt=clip.en
      page.fr.alt=clip.fr
      page.shade=0
      page.layers=[
        {id:'strip',kind:'box',name:'Title background',x:0,y:.866,w:1,h:.134,ink:'#0C1A22',opacity:.89},
        {id:'title',kind:'text',field:'title',x:.056,y:.902,w:.89,face:'Display',size:66,ink:'#FFF8EB'},
      ]
      const key=clipKey(p.id,page.timing.source!.asset)
      await saveClip(key,file,true)
      stored.push(key)
      p.pages.push(page)
    }
    signal.throwIfAborted()
    await open(p)
  } catch(error) {
    await Promise.allSettled(stored.map(key=>saveClip(key,null)))
    throw error
  }
}

// Use a still on the shelf so browsing a gallery never keeps MP4 decoders open.
export function ReelPoster({locale}:{locale:Locale}) {
  const poster=useRef<HTMLCanvasElement>(null)
  const [failed,fail]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    const canvas=poster.current!
    void sampleFile(clips[0]).then(file=>localVideo(file,locale,controller.signal)).then(video=>{
      try {
        if(controller.signal.aborted)return
        canvas.width=video.videoWidth
        canvas.height=video.videoHeight
        canvas.getContext('2d')!.drawImage(video,0,0)
        canvas.dataset.rendered='reel'
      } finally {releaseVideo(video)}
    }).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>{controller.abort();canvas.width=0}
  },[locale])
  return failed?<small>{locale==='fr'?'Aperçu indisponible':'Preview unavailable'}</small>:<canvas ref={poster}/>
}

export function ReelPreview({fr,locale,name,close,action}:{
  fr:boolean;locale:Locale;name:string;close:()=>void;action:React.ReactNode
}) {
  const [playing,play]=useState(false)
  const [index,select]=useState(0)
  const [failed,fail]=useState(false)
  const video=useRef<HTMLVideoElement>(null)
  useEffect(()=>{
    const el=video.current!
    let live=true
    fail(false)
    void sampleFile(clips[index]).then(file=>{
      if(live)el.src=URL.createObjectURL(file)
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false;releaseVideo(el)}
  },[index])
  useEffect(()=>{
    const el=video.current!
    if(!playing){el.pause();return}
    let live=true
    const start=()=>{void el.play().catch(()=>{if(live)play(false)})}
    if(el.readyState>=2)start()
    else el.addEventListener('loadeddata',start,{once:true})
    return ()=>{live=false;el.removeEventListener('loadeddata',start)}
  },[index,playing])
  return <Dialog title={name} close={close} closeLabel={fr?'Fermer':'Close'} width={730}>
    <div className="fs-preview fs-reel">
      <div className="fs-monitor">
        <video ref={video} muted playsInline preload="auto" onError={()=>{fail(true);play(false)}}
          onEnded={()=>{if(index===clips.length-1){play(false);select(0)}else select(index+1)}}/>
        <b>{clips[index][locale]}</b>
      </div>
      <div className="fs-panel">
        <div className="fs-transport">
          <button className="sb dark" type="button" disabled={failed} onClick={()=>play(!playing)}
            aria-label={playing?(fr?'Mettre en pause':'Pause preview'):(fr?'Lire l’aperçu':'Play preview')}>
            {playing?<Pause/>:<Play/>}
          </button>
          <small>MP4 · 0:09 · 1080 × 1350 px</small>
        </div>
        <div className="fs-list" role="group" aria-label={fr?'Séquences':'Clips'}>
          {clips.map((clip,i)=><button key={clip.en} type="button" aria-pressed={i===index}
            onClick={()=>{select(i);if(i===index&&video.current)video.current.currentTime=0}}>
            <span>0{i+1}</span><b>{clip[locale]}</b><small>3s</small>
          </button>)}
        </div>
        <small>{fr?'Montez trois séquences vidéo et modifiez leurs titres.':'Trim and reorder three video clips and edit their titles.'}</small>
        {failed&&<small role="alert">{fr?'Séquence indisponible.':'Clip unavailable.'}</small>}
        {action}
      </div>
    </div>
  </Dialog>
}
