import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Pause, Play } from 'lucide-react'
import { blankPage, createProject, id, type Locale, type Project } from '../projects/model'
import { defaults } from '../animation/timing'
import { clips, sampleFile } from './sampleFiles'
import { localVideo, releaseVideo } from './clipPreview'
import { clipKey, saveClip } from './motion'

type Props={fr:boolean; locale:Locale; name:string; open:(doc:Project)=>Promise<void>}

// Persist originals only when the editor takes ownership. If opening the
// project fails, remove just the files inserted by this attempt.
async function start({open,name,locale}:Props,signal:AbortSignal) {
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
        page.timing={...defaults,effect:'None',keys:[],source:{asset:id(),seconds:video.duration}}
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

export function Reel(props:Props) {
  const {name,fr}=props
  const [playing,play]=useState(false)
  const [index,select]=useState(0)
  const [busy,wait]=useState(false)
  const [failed,fail]=useState(false)
  const video=useRef<HTMLVideoElement>(null)
  const job=useRef<AbortController|null>(null)
  useEffect(()=>()=>job.current?.abort(),[])
  useEffect(()=>{
    const el=video.current!
    let url='', live=true
    void sampleFile(clips[index]).then(file=>{
      if(!live)return
      el.src=url=URL.createObjectURL(file)
      if(playing) void el.play().catch(()=>{if(live)play(false)})
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false;if(url)releaseVideo(el)}
  },[index,playing])
  async function edit(){
    if(job.current)return
    const controller=job.current=new AbortController()
    wait(true);play(false);fail(false)
    try {await start(props,controller.signal)}
    catch {if(!controller.signal.aborted)fail(true)}
    finally {job.current=null;wait(false)}
  }
  return <article className="fs-card fs-reel">
    <button className="fs-art" aria-label={(playing?(fr?'Arrêter ':'Stop '):(fr?'Lire ':'Preview '))+name}
      onClick={()=>{select(0);play(!playing)}} disabled={busy}>
      <video ref={video} muted playsInline preload="auto" onError={()=>{fail(true);play(false)}}
        onEnded={()=>{if(index===clips.length-1){play(false);select(0)}else select(index+1)}}/>
      <span data-preview={playing?(fr?"Arrêter":"Stop"):(fr?"Lire":"Preview")}>{playing?<Pause size={14}/>:<Play size={14}/>} 0:09</span>
    </button>
    <div className="fs-caption"><div><h3>{name}</h3><small>3 {fr?'séquences':'clips'} · MP4</small></div>
      <button className="sb" disabled={busy} aria-label={(fr?'Utiliser ':'Use ')+name} onClick={edit}>
        {busy?'…':fr?'Utiliser':'Use'}<ArrowRight size={16}/>
      </button>
    </div>
    {failed&&<small role="alert">{fr?'Impossible de charger les séquences. Réessayez.':'Could not load these clips. Try again.'}</small>}
  </article>
}
