import {canPrepareWhiteboard} from './whiteboard'
import {usePolicy} from '../../app/Policy'
import { createPortal } from 'react-dom'
import { fonts } from '../rendering/render'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft,ChevronRight,ImagePlus,Search,X } from 'lucide-react'
import { type Brand } from '../brand/brand'
import { Preview } from '../rendering/Preview'
import { MediaPicker } from '../media/Media'
import { Stock } from '../media/Stock'
import { included } from '../media/mediaStore'
import { id,type Project } from '../projects/model'
import { analyse } from '../../verso-agent/index.ts'
import { documentDraft,visual } from './outputs'
import { type Pick } from '../articles/Articles'
import { fitPhoto,imageStore,type Photo } from './storage'
import { check,source } from '../../verso-agent/index.ts'
import { Caption,FormatStrip,type DraftProps } from './Drafts'
import { Heading } from './Brief'
import { DraftSetReview } from './DraftSetReview'
import type { SavedDraft } from './draftSetApi'
import type { Kind } from '../../verso-agent/index.ts'

export type Handoff={project:Project}|{doc:Pick;kind:'book'|'article'}
export type ReviewProps=DraftProps&{
  workspace:string;brand?:Brand; send:(out:Handoff)=>void; ready:(fn:(()=>void)|undefined)=>void
  batch:{mode:'set'|'single';setMode:(value:'set'|'single')=>void;sourceId?:string;available:readonly Kind[];allowed:boolean;zone:string;guard:(allowBusy?:boolean)=>boolean;wait:(value:boolean)=>void;busy:boolean;singleBlocked:boolean;blockSingle:(value:boolean)=>void;open:(saved:SavedDraft&{currentRevision?:number})=>Promise<void>}
}
export function Review(props:ReviewProps){
  const {s,t,change,notice,workspace,brand,fr,pages,ready,send}=props
  const rights=usePolicy(),whiteboardAllowed=canPrepareWhiteboard(key=>rights.enabled(key))
  const setMode=props.batch.mode==='set'&&s.chosen.length>1
  const [loaded,loadedFonts]=useState(false)
  useEffect(()=>{let live=true;void Promise.resolve(fonts).then(()=>{if(live)loadedFonts(true)},()=>{if(live)notice(t('Could not load fonts.','Polices indisponibles.'))});return ()=>{live=false}},[])
  const [picker,show]=useState<'media'|'stock'>()
  const [picture,set]=useState<Omit<Photo,'alt'>>()
  const [busy,wait]=useState(false)
  const [index,select]=useState(0)
  const kind=s.active,v=s.variants[kind]
  const subject=useMemo(()=>analyse(s.brief),[s.brief])
  // Suggest matching local photographs by tags only. Never attach a guess.
  const suggestions=useMemo(()=>{
    const words=[...subject.keywords,...subject.subject.split(' ')]
    if(/school|école|scolaire|classroom/i.test(subject.subject))words.push('education')
    return included.filter(a=>words.some(w=>w.length>2&&a.tags.includes(w.toLowerCase()))).slice(0,3)
  },[subject])
  const [pendingAsset,pending]=useState(false)
  useEffect(()=>{
    const cover=s.cover
    if(setMode||!cover||picture)return
    let live=true
    pending(true)
    imageStore(workspace).then(result=>{
      if(!live)return
      if(!result||result.id!==cover.id)throw Error()
      set(result)
    }).catch(()=>{if(live)notice(t('The saved photo is unavailable. Choose another or remove it.',
      'Photo indisponible. Choisissez-en une autre ou retirez-la.'))}).finally(()=>{if(live)pending(false)})
    return ()=>{live=false}
  },[s.cover?.id,workspace,setMode])
  async function choose(url:string,credit?:string){
    show(undefined);wait(true)
    try{
      const image={...await fitPhoto(url,credit),id:id()}
      await imageStore(workspace,image)
      set(image)
      change({cover:{id:image.id,alt:''}})
      select(0)
    }catch{notice(t('Unable to keep this image. Check storage or choose a smaller photo.',
      'Impossible de conserver cette image. Vérifiez le stockage ou choisissez une image plus petite.'))}
    finally{wait(false)}
  }
  const [confirmed,confirm]=useState(false)
  const result=useMemo(():{output?:Handoff;error?:string}=>{
    if(!loaded||setMode)return {}
    if(kind==='video'&&s.brief.videoMode==='whiteboard'&&!whiteboardAllowed)return {error:t('Whiteboard drawing is unavailable in this workspace.','Le dessin est indisponible dans cet espace.')}
    if(!v||source(s)!==v.source)return {error:t('Return to Drafts to prepare this format.','Revenez aux brouillons pour préparer ce format.')}
    const error=check(v,kind,pages,fr)
    if(error)return {error}
    if(s.cover&&!picture)return {}
    if(s.cover&&!s.cover.alt.trim())return {error:t('Add a description for the selected photo.','Décrivez la photo sélectionnée.')}
    const photo=s.cover&&picture?{...picture,alt:s.cover.alt}:undefined
    try{
      return {output:kind==='article'||kind==='book'?
        {doc:documentDraft(v.copy,kind,s.brief,s.platform,photo),kind}:
        {project:visual(v.copy,kind,s.brief,s.platform,brand,photo)}}
    }catch(e){return {error:(e as Error).message}}
  },[loaded,v,s.brief,s.platform,s.cover,s.title,brand,picture,kind,fr,pages,setMode,whiteboardAllowed])
  const output=result.output
  const cannotUse=!!s.cover&&!confirmed
  const handoff=!setMode&&output&&!busy&&!pendingAsset&&!cannotUse&&!props.batch.singleBlocked?()=>send(output):undefined
  useEffect(()=>{
    ready(handoff)
    return ()=>ready(undefined)
  },[output,send,busy,pendingAsset,cannotUse,props.batch.singleBlocked,setMode])
  const p=output&&'project' in output?output.project:undefined
  const n=p?Math.min(index,p.pages.length-1):0
  return <>
    <div className="cw-review-head">
      <Heading title={setMode?t('Campaign review','Vérification de la campagne'):t('Review before opening','Vérifiez avant d’ouvrir')}
        sub={setMode?'':
          t('Open one format at a time. Your other drafts stay in the wizard.','Ouvrez un format à la fois. Les autres restent dans l’assistant.')}/>
      {s.chosen.length>1&&<div className="cw-review-mode" role="group" aria-label={t('Review mode','Mode de vérification')}>
        <button type="button" aria-pressed={setMode} disabled={busy||props.batch.busy} onClick={()=>props.batch.setMode('set')}>{t('Draft set','Ensemble')}</button>
        <button type="button" aria-pressed={!setMode} disabled={busy||props.batch.busy||props.batch.singleBlocked}
          title={props.batch.singleBlocked?t('Finish or leave the prepared review first.','Terminez ou quittez d’abord la vérification préparée.'):undefined}
          onClick={()=>props.batch.setMode('single')}>{t('Single draft','Brouillon unique')}</button>
      </div>}
    </div>
    {setMode&&<section className="cw-source-summary" aria-label={t('Shared brief','Sujet partagé')}>
      <div><small>{t('Shared brief','Sujet partagé')}</small><h3>{s.title}</h3>
        <p>{s.brief.topic}{s.brief.audience?' · '+s.brief.audience:''}</p></div>
      <div className="cw-source-meta"><span>{s.brief.lang==='fr'?t('French','Français'):t('English','Anglais')}</span>
        <span>{s.platform}</span><span>{s.chosen.length} {t('formats','formats')}</span>
        <span>{s.brief.facts.length} {s.brief.facts.length===1?t('key point','point clé'):t('key points','points clés')}</span></div>
      <button className="cw-link" disabled={props.batch.busy} onClick={()=>change({stage:3})}>{t('Edit draft copy','Modifier les brouillons')}</button>
    </section>}
    {!setMode&&<>
    <FormatStrip {...props}/>
    <div className="cw-review" inert={props.batch.busy}>
      <div className="cw-preview">
        {p&&<><Preview p={p.pages[n]} format={p.format} lang={p.locale} scale={.39} description={t('Page preview','Aperçu de la page')}/>
          {p.pages.length>1&&<div className="cw-row">
            <button disabled={!n} title={t('Previous page','Page précédente')} onClick={()=>select(n-1)}><ChevronLeft/></button>
            <span>{n+1} / {p.pages.length}</span>
            <button disabled={n>=p.pages.length-1} title={t('Next page','Page suivante')} onClick={()=>select(n+1)}><ChevronRight/></button>
          </div>}</>}
        {v&&output&&'doc' in output&&<article lang={s.brief.lang}>
          <h3>{v.copy.title}</h3>
          {picture&&<img alt={s.cover?.alt||''} src={picture.url}/>}
          {v.copy.sections.map((r,i)=><section key={i}><b>{r.title}</b><p>{r.body}</p></section>)}
        </article>}
        {result.error&&<p className="cw-issue" role="status">{result.error}</p>}
        {s.cover&&!picture&&<p>{pendingAsset?t('Loading photo…','Chargement…'):t('Choose a replacement photo or remove it.','Remplacez ou retirez la photo.')}</p>}
      </div>
      <div className="cw-adjust">
        <Caption key={s.active} {...props}/>
        <h3>{t('Campaign image','Image de la campagne')}</h3>
        {s.cover&&<div className="cw-photo">
          <div className="cw-row">{picture&&<img alt={s.cover.alt} src={picture.url}/>}
            <span>{picture?.credit||t('Selected for all formats','Pour tous les formats')}</span>
            <button title={t('Remove photo','Retirer la photo')} disabled={busy||pendingAsset} onClick={()=>{
              set(undefined);confirm(false);change({cover:undefined})
              void imageStore(workspace,null).catch(()=>notice(t('Photo removal failed.','Échec de la suppression.')))
            }}><X/></button></div>
          <input aria-label={t('Image description','Description de l’image')} value={s.cover.alt} maxLength={600}
            placeholder={t('Describe the image','Décrivez l’image')} onChange={e=>change({cover:{id:s.cover!.id,alt:e.target.value}})}/>
          <label><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>
            {t('I can use this image and its credit.','Je peux utiliser cette image et son crédit.')}</label>
        </div>}
        <div className="cw-sources">
          <button data-access="tool.media" disabled={busy||pendingAsset} onClick={()=>{confirm(false);show('media')}}><ImagePlus/>{t('Media library','Médiathèque')}</button>
          <button disabled={busy||pendingAsset} onClick={()=>{confirm(false);show('stock')}}><Search/>{t('Find free images','Images gratuites')}</button>
        </div>
        {!s.cover&&!!suggestions.length&&<div className="cw-row cw-suggestions"><small>{t('On device','Sur l’appareil')}</small>
          {suggestions.map(a=><button key={a.id} title={a.name} disabled={busy} onClick={()=>void choose(a.src,a.credit)}>
            <img src={a.src} alt={a.name}/></button>)}</div>}
        {kind==='video'&&<small>{t('Add your clips in Video, then adjust the scene timing.','Ajoutez vos clips dans Vidéo et réglez la durée des scènes.')}</small>}
      </div>
    </div></>}
    {s.chosen.length>1&&<div hidden={!setMode}><DraftSetReview {...props} loaded={loaded&&!busy&&!pendingAsset}/></div>}
    {!setMode&&picker==='media'&&createPortal(<MediaPicker workspace={workspace} choose={choose} close={()=>show(undefined)}/>,document.body)}
    {!setMode&&picker==='stock'&&createPortal(<Stock initialQuery={subject.keywords.slice(0,3).join(' ')} onOffline={()=>show('media')}
      onPick={choose} close={()=>show(undefined)}/>,document.body)}
  </>
}
