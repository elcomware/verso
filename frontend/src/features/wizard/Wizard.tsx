import { createPortal } from 'react-dom'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, FolderOpen, Plus, X } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { useModalFocus } from '../../ui/useModalFocus'
import type { WorkProps } from '../workspace/Workspace'
import { Board,type Pick } from '../articles/Articles'
import { features } from '../../app/release'
import { BriefPanel,FormatsPanel,TitlePanel,names,type Text } from './Brief'
import { Drafts } from './Drafts'
import { Review,type Handoff } from './Review'
import { read,storeDraft,imageStore,storageKey } from './storage'
import { versoAgent, approvalIssue, formats, type Campaign } from '../../verso-agent/index.ts'
import { useChecking } from '../spelling/preferences'
import { studioFetch, organisationZone } from '../../adapters/platform'
import {id,type Project} from '../projects/model'
import type { SavedDraft } from './draftSetApi'
import { GuidedWizard } from './GuidedWizard'
import type { Modes } from '../creation/CreationModes'
import './wizard.css'

// Wizard-host identity lives in the same workspace CAS save as the brief,
 // not in the independent agent contract or the published source snapshot.
type WorkspaceCampaign=Campaign&{draftSetSource?:string}
const sourceIdentity=(value:unknown)=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(value)
type Props={guided?:Modes;x:WorkProps;team:string;zone:string;close:()=>void}
export default function Wizard(props:Props){
  const {x,team,zone}=props
  const rights=usePolicy()
  const [doc,edit]=useState<{doc:Pick;kind:'article'|'book'}>()
  if (!rights.enabled('wizard')) return null
  return doc?<Board key={doc.kind} workspace={team} zone={zone} fr={rights.fr}
    initial={doc.doc} kind={doc.kind} onMotion={rights.enabled('video')?x.newVideo:undefined} close={props.guided?props.close:()=>edit(undefined)}/>:
    props.guided?<GuidedWizard {...props} modes={props.guided} edit={edit}/>:
    createPortal(<WorkspaceWizard {...props} edit={edit}/>,document.body)
}

function WorkspaceWizard({x,team,zone,close,edit}:Props&{edit:(out:{doc:Pick;kind:'article'|'book'})=>void}){
  const {workspace}=x
  const {fr,pages,can,enabled}=usePolicy()
  const t:Text=(en,f)=>fr?f:en
  const available=formats.filter(k=>{
    if(k==='article'||k==='book')return features.articles&&enabled(k+'s')&&can('projects.read')&&(can('articles.write')||can('jobs.write'))
    if(k==='video'&&!enabled('video'))return false
    return !['video','carousel'].includes(k)||pages>=3
  })
  const batchAllowed=enabled('wizard')&&can('projects.read')&&can('projects.write')
  const batchAvailable=available.filter(k=>batchAllowed&&(k==='article'||k==='book'?
    can('articles.write'):enabled('tool.graphics')&&enabled(k==='video'?'video':'create.'+(k==='post'?'poster':k))))
  const batchZone=organisationZone()||zone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
  const [initial]=useState(()=>read(workspace,fr?'fr':'en'))
  const [s,set]=useState<WorkspaceCampaign>(()=>{
    const saved=initial.state as WorkspaceCampaign
    const chosen=saved.chosen.filter(k=>available.includes(k))
    const active=chosen.includes(saved.active)?saved.active:chosen[0]??'post'
    return {...saved,draftSetSource:saved.draftSetSource===undefined?id():saved.draftSetSource,chosen,active,stage:approvalIssue(saved,fr)?0:!chosen.length?Math.min(1,saved.stage):saved.stage}
  })
  const expected=useRef(initial.text)
  const draft=useRef(s)
  const [issue,say]=useState('')
  const [storage,status]=useState<'ok'|'unavailable'|'invalid'|'conflict'>(initial.failed?'invalid':'ok')
  const [reset,confirm]=useState(false)
  const [opening,openingNow]=useState(false)
  const [singleBlocked,blockSingle]=useState(false)
  const [reviewMode,setReviewMode]=useState<'set'|'single'>(()=>s.chosen.length>1?'set':'single')
  const [handoff,allow]=useState<()=>void>()
  const ready=useCallback((run:(()=>void)|undefined)=>allow(()=>run),[])
  const root=useModalFocus()
  const labels=[t('Brief','Sujet'),t('Formats','Formats'),t('Headline','Titre'),t('Drafts','Brouillons'),t('Review','Aperçu')]
  const {stage,active}=s
  const send=useCallback((target:Handoff)=>{
    if('doc' in target){edit(target);return}
    if(x.openDraft){
      openingNow(true)
      void x.openDraft(target.project).catch(e=>say((e as Error).message)).finally(()=>openingNow(false))
    }else x.open(target.project)
  },[x.openDraft,x.open,edit])

  // A second tab may have revoked a point. Stop using the old library even
  // before the next autosave, and never merge an unsaved draft into a new one.
  const [stale,markStale]=useState(false)
  const currentLibrary=useCallback(()=>{
    try{
      if(localStorage.getItem(storageKey(workspace))===expected.current)return true
      markStale(true);status('conflict')
    }catch{status('unavailable')}
    return false
  },[workspace])
  useLayoutEffect(()=>{
    const refresh=(e:StorageEvent)=>{
      if(e.key===null||e.key===storageKey(workspace))currentLibrary()
    }
    window.addEventListener('storage',refresh)
    return ()=>window.removeEventListener('storage',refresh)
  },[currentLibrary,workspace])
  const flush=useCallback(()=>{
    if(initial.failed)return false
    const result=storeDraft(workspace,draft.current,expected.current)
    if(result.error){status(result.error);return false}
    expected.current=result.text;status('ok')
    return true
  },[workspace,initial])
  useLayoutEffect(()=>{
    draft.current=s
    if(s.brief.topic||s.prefs.facts.length||expected.current){
      const timer=setTimeout(flush,240)
      return ()=>clearTimeout(timer)
    }
  },[s,flush])
  useLayoutEffect(()=>{
    const save=()=>{if(draft.current.brief.topic||draft.current.prefs.facts.length||expected.current)flush()}
    window.addEventListener('pagehide',save)
    return ()=>{window.removeEventListener('pagehide',save);save()}
  },[flush])
  useLayoutEffect(()=>{
    const main=root.current?.querySelector<HTMLElement>('.cw-content')
    main?.scrollTo(0,0)
    if(stage===0&&!s.brief.topic)main?.querySelector('textarea')?.focus({preventScroll:true})
    else main?.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
  },[stage])
  useEffect(()=>{if(issue)root.current?.querySelector<HTMLElement>('.cw-warning')?.focus({preventScroll:true})},[issue])

  function change(patch:Partial<Campaign>){
    if(opening)return
    if(patch.stage!==undefined&&patch.stage!==4)blockSingle(false)
    if(patch.stage===4&&s.stage!==4)setReviewMode((patch.chosen??s.chosen).length>1?'set':'single')
    if((patch.selectedPoints?.length??0)>(s.selectedPoints?.length??0)&&!currentLibrary())return
    say('');confirm(false)
    set(value=>({...value,...patch}))
  }
  const checking=useChecking(workspace)
  const [override,setProofing]=useState<boolean>()
  const proofing=override??checking
  const props={s,t,change,pages,fr,notice:say,workspace,proofing,setProofing}
  const [discard,askDiscard]=useState(false)
  useLayoutEffect(()=>{
    if(reset||discard)root.current?.querySelector<HTMLButtonElement>('.cw-confirm button')?.focus({preventScroll:true})
  },[reset,discard])
  function cancelConfirmation(){
    confirm(false);askDiscard(false)
    root.current?.querySelector<HTMLButtonElement>(discard?'.cw-top button:last-child':'.cw-start')?.focus({preventScroll:true})
  }
  function leave(){
    if(opening)return
    if(!discard&&(s.brief.topic||s.prefs.facts.length)&&!flush()){askDiscard(true);return}
    close()
  }
  function batchGuard(allowBusy=false){
    if((opening&&!allowBusy)||reset||discard||stale||!batchAllowed||!sourceIdentity(s.draftSetSource)||!currentLibrary()||!flush())return false
    return true
  }
  async function openSaved(saved:SavedDraft&{currentRevision?:number}){
    if(opening||!can('projects.read'))return
    if(saved.kind==='article'||saved.kind==='book'){
      if(!features.articles||!enabled(saved.kind+'s'))return
      try{
        const response=await studioFetch('/api/articles/'+encodeURIComponent(saved.id),{cache:'no-store'})
        if(!response.ok)throw Error()
        const row=await response.json()
        if(row.id!==saved.id||row.kind!==saved.kind||row.revision!==(saved.currentRevision??saved.revision))throw Error()
        edit({doc:{row:saved.id},kind:saved.kind})
      }catch{say(t('The saved document changed or is unavailable. Review its current status.','Le document a changé ou est indisponible. Vérifiez son état actuel.'))}
      return
    }
    openingNow(true)
    try{
      const response=await studioFetch('/api/projects/'+encodeURIComponent(saved.id),{cache:'no-store'})
      if(!response.ok)throw Error()
      const doc=await response.json() as Project
      if(doc.id!==saved.id||doc.revision!==(saved.currentRevision??saved.revision))throw Error()
      x.open(doc)
    }catch{say(t('Saved project could not be opened. Find it in My projects.','Impossible d’ouvrir le projet enregistré. Retrouvez-le dans Mes projets.'))}
    finally{openingNow(false)}
  }
  function next(){
    if(stale||((s.prefs.facts.length||s.selectedPoints?.length)&&!currentLibrary()))return
    const issue=approvalIssue(s,fr)
    if(issue)return say(issue)
    if(stage<4){
      if(stage===3&&root.current?.querySelector('.cw-pending'))
        return say(t('Apply your changes to this draft first.','Appliquez les modifications au brouillon.'))
      const result=versoAgent.advance(s,{available,pages,language:fr?'fr':'en'})
      if(!result.ok)return say(result.message)
      change(result.state)
      const warning=result.warnings[result.state.active]
      if(warning)say(warning)
    }else if(handoff&&!singleBlocked&&reviewMode==='single'){
      if(!flush()&&!discard){askDiscard(true);return}
      handoff()
    }
  }
  const action=stage===4?active==='book'||active==='article'?t('Open in Write','Ouvrir dans Rédiger'):
    active==='video'?t('Open in Video','Ouvrir dans Vidéo'):t('Open in Design','Ouvrir dans Design'):
    [t('Choose formats','Choisir les formats'),t('Find a headline','Trouver un titre'),t('Create drafts','Créer les brouillons'),t('Review','Aperçu')][stage]
  const storageIssue=storage==='conflict'?t('This brief changed elsewhere. Your changes are unsaved.','Ce brouillon a changé ailleurs. Modifications non enregistrées.'):
    storage==='invalid'?t('Incompatible draft. The saved original is untouched.','Brouillon incompatible. L’original est préservé.'):
    storage==='unavailable'?t('Device storage unavailable. Changes are unsaved.','Stockage indisponible. Modifications non enregistrées.'):''
  return <dialog ref={root} className="cw-shell" aria-label={t('Content wizard','Assistant de contenu')}
    onCancel={e=>{e.preventDefault();e.stopPropagation();if(reset||discard)cancelConfirmation();else leave()}}>
    <header className="cw-top">
      <img width="27" height="27" alt="Verso" src="/verso.svg"/>
      <b>Verso Agent</b>
      <span className="cw-team">{team}</span>
      <button className="cw-start" onClick={()=>{confirm(true);askDiscard(false)}} disabled={opening}>
        <Plus/>{t('New brief','Nouveau sujet')}</button>
      <button title={t('Close wizard','Fermer l’assistant')} aria-label={t('Close wizard','Fermer l’assistant')} onClick={leave} disabled={opening}><X/></button>
    </header>
    <div className="cw-middle">
      <nav className="cw-progress" aria-label={t('Steps','Étapes')}>
        {labels.map((label,i)=><button key={i} aria-current={i===stage?'step':undefined} aria-label={label}
          disabled={i>=stage||opening} onClick={()=>change({stage:i})}><span>{i+1}</span><b>{label}</b>{i===stage&&<ChevronRight/>}</button>)}
        <div className="cw-info"><b>{t('On this device','Sur cet appareil')}</b>
          <small>{t('Offline writing · No AI','Rédaction locale · Sans IA')}</small></div>
      </nav>
      <div className="cw-content" key={stage}>
        <div className="cw-inner" data-stage={stage} lang={s.brief.lang}>
          {stale?<p role="alert">{t('Reopen the wizard to use the latest brief and approved points.',
            'Rouvrez l’assistant pour utiliser le sujet et les points approuvés à jour.')}</p>:<>
          {stage===0&&<BriefPanel {...props}/>}
          {stage===1&&<FormatsPanel {...props} available={available}/>}
          {stage===2&&<TitlePanel {...props}/>}
          {stage===3&&<Drafts key={active} {...props}/>}
          {stage===4&&<Review {...props} brand={x.kits.data.brand??undefined} send={send} ready={ready}
            batch={{mode:reviewMode,setMode:setReviewMode,sourceId:sourceIdentity(s.draftSetSource)?s.draftSetSource:undefined,available:batchAvailable,allowed:batchAllowed,zone:batchZone,guard:batchGuard,busy:opening,wait:openingNow,singleBlocked,blockSingle,open:openSaved}}/>}
          </>}
        </div>
      </div>
    </div>
    {(issue||storageIssue)&&<div className="cw-warning" tabIndex={-1} role="alert">{issue||storageIssue}</div>}
    {reset||discard?<div className="cw-confirm">
      <span>{discard?t('Leave without saving changes?','Quitter sans enregistrer ?'):
        t('Replace this brief and its drafts? Saved points and projects stay.','Remplacer ce sujet et ses brouillons ? Les points enregistrés et projets sont conservés.')}</span>
      <button onClick={cancelConfirmation}>{t('Cancel','Annuler')}</button>
      <button className="cw-primary" onClick={()=>{
        if(discard)return close()
        const blank={...versoAgent.start(s.brief.lang,s.prefs),draftSetSource:id()}
        if(initial.failed){cancelConfirmation();return}
        const result=storeDraft(workspace,blank,expected.current)
        if(result.error){status(result.error);cancelConfirmation();return}
        expected.current=result.text
        say('');confirm(false);blockSingle(false);setReviewMode('single');set(blank)
        if(stage===0)root.current?.querySelector('textarea')?.focus()
        void imageStore(workspace,null).catch(()=>say(t('Could not remove the old photo.','Impossible de retirer l’ancienne photo.')))
      }}>{discard?t('Leave','Quitter'):t('Start again','Recommencer')}</button>
    </div>:<footer className="cw-bottom">
      <span>{stage+1} / {labels.length} · {labels[stage]}</span>
      {stage===4&&!singleBlocked&&reviewMode==='single'&&<small><FolderOpen/>{names(t)[active]}</small>}
      <button disabled={opening} onClick={()=>stage?change({stage:stage-1}):leave()}>
        {stage>0&&<ArrowLeft/>}{stage?t('Back','Retour'):t('Close','Fermer')}</button>
      {!(stage===4&&(singleBlocked||reviewMode==='set'))&&<button className="cw-primary" onClick={next} disabled={opening||stale||stage===4&&!handoff}>
        {action}<ArrowRight/></button>}
    </footer>}
  </dialog>
}
