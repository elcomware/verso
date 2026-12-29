import { useEffect, useRef, useState } from 'react'
import { Clapperboard, Play, Pause, StepBack, StepForward, X } from 'lucide-react'
import { useModalFocus } from '../../ui/useModalFocus'
import { formatInfo, type Page, type Project } from '../projects/model'
import { timeline } from './engine'
import { frameCount } from './timing'
import './scenePreview.css'

type Props={page:Page; project:Project; fr:boolean; selected:string}
type Transport={seek:(n:number)=>void;step:(n:number)=>void;toggle:()=>void}
export function ScenePreview(props:Props) {
  const [open,set]=useState(false)
  return <>
    <button data-access="motion.enabled" className="vf-adjust" type="button" onClick={()=>set(true)}>
      <Clapperboard/>{props.fr?'Aperçu de l’animation':'Preview animation'}
    </button>
    {open&&<Player {...props} close={()=>set(false)}/>}
  </>
}

function Player({page,project,fr,selected,close}:Props&{close:()=>void}) {
  const dialog=useModalFocus()
  const canvas=useRef<HTMLCanvasElement>(null)
  const slider=useRef<HTMLInputElement>(null)
  const clock=useRef<HTMLOutputElement>(null)
  const transport=useRef<Transport|undefined>(undefined)
  const [playing,play]=useState(false)
  const [error,report]=useState('')
  const clips=timeline(page,project)
  const t=(en:string,v:string)=>fr?v:en
  const [w,h]=formatInfo(project.format)
  const fps=page.timing?.fps??30
  const last=frameCount(page.duration,fps)-1
  const title=t('Verso Animation Engine','Moteur d’animation Verso')
  useEffect(()=>{
    let disposed=false,raf=0,busy=false,running=false
    let position=0,drawn=-1,origin=0
    let engine:ReturnType<typeof import('../video/motion').renderer>|undefined
    function fail(e:unknown) {
      if(!disposed){report(e instanceof Error?e.message:String(e));play(false);running=false}
    }
    async function setup() {
      const {renderer,retrieve,defaults}=await import('../video/motion')
      if(disposed)return
      engine=renderer()
      const current=engine
      const config=retrieve(project.id,page)??defaults
      const clip=timeline(page,project).get(selected)
      const seconds=(frame:number)=>(frame/fps).toFixed(2)
      async function render(){
        if(disposed||busy||position===drawn)return
        busy=true
        drawn=position
        try{
          await current.draw(canvas.current!,project,page,drawn/fps,config,Math.min(1,1320/Math.max(w,h)))
          if(!disposed){
            slider.current!.value=String(drawn)
            clock.current!.value=seconds(drawn)+' / '+page.duration.toFixed(2)+' s'
            canvas.current!.dataset.frame=String(drawn)
          }
        }catch(e){fail(e)}
        finally{
          busy=false
          if(disposed)current.dispose()
          else if(position!==drawn)void render()
        }
      }
      function pause(){
        running=false;play(false)
        cancelAnimationFrame(raf)
      }
      function seek(n:number){
        pause()
        position=Math.round(Math.max(0,Math.min(last,n)))
        void render()
      }
      function tick(now:number){
        if(disposed||!running)return
        position=Math.min(last,Math.max(0,Math.floor((now-origin)*fps/1000)))
        void render()
        if(position>=last)pause()
        else raf=requestAnimationFrame(tick)
      }
      transport.current={seek,step:by=>seek(position+by),toggle:()=>{
        if(running)return pause()
        if(position>=last)position=0
        origin=performance.now()-position/fps*1000
        running=true;play(true);raf=requestAnimationFrame(tick)
      }}
      seek(clip?(clip.start+Math.min(clip.end-clip.start,500)*.7)*fps/1000:0)
    }
    void setup().catch(fail)
    return ()=>{
      disposed=true
      cancelAnimationFrame(raf)
      transport.current=undefined
      if(!busy)engine?.dispose()
    }
  },[page,project,selected,w,h,last,fps])
  const action=playing?t('Pause','Pause'):t('Play','Lire')
  const label=t('Animation playhead','Tête de lecture')
  return <dialog className="va-preview" ref={dialog} aria-label={title} onCancel={close}
    onKeyDown={e=>{e.stopPropagation();if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();transport.current?.toggle()}}}>
    <header><Clapperboard/><strong>{title}</strong><span>{w} × {h} · {fps} {fr?'i/s':'fps'}</span>
      <button type="button" aria-label={t('Close preview','Fermer l’aperçu')} onClick={close}><X/></button>
    </header>
    <div className="va-stage">
      <div><canvas ref={canvas} style={{aspectRatio:w+'/'+h}}/>{error&&<p role="alert">{error}</p>}</div>
      <aside>
        <strong>{t('Scene timing','Durée de la scène')}</strong>
        {[...clips.values()].map(clip=>{
          const layer=page.layers?.find(l=>l.id===clip.id)
          const start=Math.max(0,clip.start),end=Math.min(page.duration*1000,clip.filled)
          return <button key={clip.id} type="button" aria-current={clip.id===selected}
            onClick={()=>transport.current?.seek(clip.start*fps/1000)}>
            <b>{layer?.name || layer?.kind}</b><small>{(clip.start/1000).toFixed(2)} – {(clip.filled/1000).toFixed(2)} s</small>
            <span><i style={{marginLeft:start/(page.duration*10)+'%',width:Math.max(0,end-start)/(page.duration*10)+'%'}}/></span>
          </button>
        })}
        <small>{t('Silent preview. Play with narration in Video.','Aperçu muet. Écoutez la narration dans Vidéo.')}</small>
      </aside>
    </div>
    <footer>
      <button type="button" aria-label={action} onClick={()=>transport.current?.toggle()}>{playing?<Pause/>:<Play/>}</button>
      <button type="button" aria-label={t('Previous frame','Image précédente')} onClick={()=>transport.current?.step(-1)}><StepBack/></button>
      <button type="button" aria-label={t('Next frame','Image suivante')} onClick={()=>transport.current?.step(1)}><StepForward/></button>
      <input type="range" min={0} max={last} step={1} defaultValue="0" ref={slider} aria-label={label}
        onInput={e=>transport.current?.seek(e.currentTarget.valueAsNumber)}/>
      <output ref={clock}/>
    </footer>
  </dialog>
}
