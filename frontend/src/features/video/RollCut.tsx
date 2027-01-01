import {useEffect,useRef,useState} from 'react'
import {Popup} from '../canvas/CanvasView'
import type {Page} from '../projects/model'
import {rollChoices,rollCut} from './clipEdits'
import {clipKey,saveClip} from './motion'
import {localVideo,releaseVideo,seekVideo} from './clipPreview'
import {verifyClipIdentity} from './clipIdentity'
import {videoTime} from './videoTime'
import './rollCut.css'

type Props={project:string;left:Page;right:Page;boundary:number;fr:boolean;close:()=>void;apply:(delta:number)=>void;canApply:()=>boolean}
export function RollCut({project,left,right,boundary,fr,close,apply,canApply}:Props){
  const t=(en:string,french:string)=>fr?french:en, locale=fr?'fr':'en'
  const [original]=useState(()=>({left,right,project,scope:clipKey(project,'')}))
  const current=original.left===left&&original.right===right&&original.project===project&&original.scope===clipKey(project,'')
  const [delta,change]=useState('0'),[verified,verify]=useState(false),[readyAt,load]=useState<number>(),[error,fail]=useState('')
  const screens=useRef<(HTMLDivElement|null)[]>([]),videos=useRef<HTMLVideoElement[]>([])
  const choices=rollChoices(left,right),options=[0,...choices].sort((a,b)=>a-b)
  const valid=choices.length>0&&delta!==''&&options.includes(Number(delta)),amount=valid?Number(delta):0
  const ready=readyAt===amount
  const pair=valid?rollCut(left,right,amount):[left,right]
  const fps=left.timing?.fps??30
  useEffect(()=>{
    const controller=new AbortController(),signal=controller.signal
    verify(false);fail('')
    async function prepare(){
      for(const [i,page] of [left,right].entries()){
        const source=page.timing!.source!
        const file=await saveClip(clipKey(project,source.asset));signal.throwIfAborted()
        if(!file||!await verifyClipIdentity(file,source,locale))throw Error(t('Relink both original videos before rolling the cut.','Reliez les deux vidéos originales avant de déplacer la coupe.'))
        signal.throwIfAborted()
        const el=await localVideo(file,locale,signal)
        if(signal.aborted){releaseVideo(el);return}
        videos.current.push(el)
        if(Math.abs(el.duration-source.seconds)>.05)throw Error(t('The original source duration changed.','La durée de la source originale a changé.'))
        screens.current[i]?.replaceChildren(el)
      }
      if(!signal.aborted)verify(true)
    }
    prepare().catch(e=>{if(!signal.aborted)fail(e instanceof Error?e.message:t('Original video unavailable.','Vidéo originale indisponible.'))})
    return ()=>{controller.abort();for(const el of videos.current)releaseVideo(el);videos.current=[]}
  },[left,right,project,locale])
  useEffect(()=>{
    load(undefined)
    if(!verified||!current||!valid)return
    const controller=new AbortController(),signal=controller.signal
    async function frames(){
      const [a,b]=pair,ta=a.timing!,tb=b.timing!
      await seekVideo(videos.current[0],ta.start+Math.max(0,a.duration-1/fps)*ta.speed,locale,signal)
      await seekVideo(videos.current[1],tb.start,locale,signal)
      if(!signal.aborted)load(amount)
    }
    frames().catch(()=>{if(!signal.aborted)fail(t('Unable to show the selected source frames.','Impossible d’afficher les images source sélectionnées.'))})
    return ()=>controller.abort()
  },[verified,current,valid,amount,left,right,locale,fps])
  const previous=options.filter(n=>n<amount).at(-1),next=options.find(n=>n>amount)
  return <Popup title={t('Roll cut','Déplacer la coupe')} close={close}>
    <div className="vm-roll">
      <p>{t('Move the shared cut. The film length, other scenes, captions and audio tracks stay in place.','Déplacez la coupe commune. La durée du film, les autres scènes, les sous-titres et les pistes audio restent en place.')}</p>
      <div className="vm-roll-sources">{pair.map((page,i)=><section key={page.id}>
        <strong>{i?t('Incoming source','Source entrante'):t('Outgoing source','Source sortante')}</strong>
        <small title={page.timing?.source?.name}>{page.timing?.source?.name||t('Original video','Vidéo originale')}</small>
        <div className="vm-roll-screen" ref={el=>{screens.current[i]=el}} aria-label={i?t('First incoming source frame','Première image source entrante'):t('Last outgoing source frame','Dernière image source sortante')} />
        <div><time>{videoTime(page.timing!.start)}</time> – <time>{videoTime(page.timing!.start+page.duration*page.timing!.speed)}</time><b>{page.duration.toFixed(1)} s</b></div>
      </section>)}</div>
      <div className="vm-roll-change">
        <label>{t('Move cut (seconds)','Déplacement (secondes)')}<input type="number" step="0.1" min={options[0]} max={options.at(-1)} value={delta} onChange={e=>change(e.target.value)} aria-invalid={!valid||undefined}/></label>
        <div className="vm-roll-step"><button type="button" className="pe-btn outline" disabled={previous===undefined} onClick={()=>change(String(previous))}>{t('Earlier','Plus tôt')}</button><button type="button" className="pe-btn outline" disabled={next===undefined} onClick={()=>change(String(next))}>{t('Later','Plus tard')}</button></div>
        <output aria-live="polite">{t('Cut','Coupe')} {videoTime(boundary)} → {videoTime(boundary+amount)} · {t('Combined','Durée totale')} {(left.duration+right.duration).toFixed(1)} s</output>
      </div>
      {!current?<p role="alert">{t('The timeline changed. Reopen this cut.','La chronologie a changé. Rouvrez cette coupe.')}</p>:error?<p role="alert">{error}</p>:!valid?<p role="alert">{t('Choose a valid cut within both sources.','Choisissez une coupe valide dans les deux sources.')}</p>:<small role="status">{ready?t('Both original videos verified. Source frames shown before crop and effects.','Les deux vidéos originales ont été vérifiées. Images source avant recadrage et effets.'):t('Checking original videos…','Vérification des vidéos originales…')}</small>}
      <footer><button type="button" className="pe-btn outline" onClick={()=>change('0')}>{t('Reset','Réinitialiser')}</button><button type="button" className="pe-btn outline" onClick={close}>{t('Cancel','Annuler')}</button><button type="button" className="pe-btn black" disabled={!ready||!verified||!current||!valid||!amount||!!error||!canApply()} onClick={()=>apply(amount)}>{t('Apply roll','Appliquer la coupe')}</button></footer>
    </div>
  </Popup>
}
