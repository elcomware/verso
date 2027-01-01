import {useRef,useState,useEffect} from 'react'
import {usePolicy} from '../../app/Policy'
import {canPrepareWhiteboard} from './whiteboard'
import { CheckCircle2, CircleAlert, ChevronLeft, ChevronRight, ChevronDown, FolderOpen, Layers, Image, GalleryHorizontalEnd, ChartNoAxesCombined, Network, Film, Newspaper, BookOpen } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import { id } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { fonts } from '../rendering/render'
import { prepareDraftSet } from './draftSet'
import { verifyReviewedVisuals } from './reviewedProof'
import { submitDraftSet,DraftSetError,readDraftSetSource,type DraftSetReceipt,type DraftSetManifest,type ManifestOutput } from './draftSetApi'
import {updateJournal,prepareJournal,attemptJournal,commitJournal,discoverJournal,restoreCandidate,draftFingerprint,type DraftSetJournal} from './draftSetJournal'
import { names } from './Brief'
import type { ReviewProps } from './Review'
import { approvalIssue,versoAgent,type Kind } from '../../verso-agent/index.ts'

const kindIcons={post:Image,carousel:GalleryHorizontalEnd,infographic:ChartNoAxesCombined,diagram:Network,video:Film,article:Newspaper,book:BookOpen}

type Props=Pick<ReviewProps,'s'|'t'|'pages'|'brand'|'workspace'|'batch'> & {loaded:boolean}
export function DraftSetReview({s,t,pages,brand,workspace,batch,loaded}:Props){
  const sourceId=batch.sourceId
  const rights=usePolicy(),whiteboardAllowed=canPrepareWhiteboard(key=>rights.enabled(key))
  const pending=useRef(false)
  const [journal,setJournal]=useState<DraftSetJournal>()
  const [hashed,setFingerprint]=useState<{key:string;digest:string}>()
  const [checked,setChecked]=useState(false)
  const [manifest,setManifest]=useState<DraftSetManifest>()
  const [older,setOlder]=useState<DraftSetManifest>()
  const [revision,setRevision]=useState('')
  const [receipt,setReceipt]=useState<DraftSetReceipt>()
  const [selected,select]=useState<Kind>()
  const [page,setPage]=useState(0)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [refreshToken,refresh]=useState(0)
  // Hash locally; never store raw private library notes. Approval changes
  // are represented by selected point status, not private source links.
  const key=JSON.stringify([workspace,s.brief,s.title,s.keep,s.platform,s.chosen,s.variants,s.cover,
    s.selectedPoints,s.prefs.facts.map(({lang,text,category,status})=>({lang,text,category,status})),brand,pages,batch.available,batch.zone,batch.allowed,whiteboardAllowed])
  const fingerprint=hashed?.key===key?hashed.digest:''
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  const scope=useRef({key,fingerprint,sourceId,workspace,batch,loaded})
  scope.current={key,fingerprint,sourceId,workspace,batch,loaded}
  const scopeUnchanged=()=>{
    const now=scope.current
    return alive.current&&now.key===key&&now.fingerprint===fingerprint&&now.sourceId===sourceId&&now.workspace===workspace&&now.batch.allowed&&now.loaded
  }
  const stillCurrent=()=>scopeUnchanged()&&scope.current.batch.guard(true)
  useEffect(()=>{
    let live=true
    setFingerprint(undefined)
    void draftFingerprint(key).then(value=>{if(live)setFingerprint({key,digest:value})},()=>{if(live)fail(t('Could not verify the prepared source.','Impossible de vérifier la source préparée.'))})
    return ()=>{live=false}
  },[key])
  useEffect(()=>{
    let live=true
    setChecked(false)
    setJournal(undefined);setManifest(undefined);setOlder(undefined);setReceipt(undefined);setRevision('')
    if(!sourceId)return
    void (async()=>{
      try{
        let j=await updateJournal(workspace,sourceId)
        if(live)setJournal(j)
        // Recover an uncertain attempted revision first, then reconcile the
        // latest committed source. 404 means no record, not permission to
        // silently create a new request or throw away an attempted payload.
        const remembered=restoreCandidate(j)
        let exact:DraftSetManifest|undefined
        if(j.pending?.attempted&&remembered){
          try{exact=await readDraftSetSource(sourceId,studioFetch,remembered.source.revision)}
          catch(e){
            // Exact absence after an uncertain request only permits an
            // explicit identical retry; committed/historical failures
            // remain errors and never grant a new source revision.
            if(!(e instanceof DraftSetError&&e.status===404&&!j.pending.committed))throw e
          }
        }
        const latest=await readDraftSetSource(sourceId,studioFetch)
        if(j.pending?.committed&&!exact)throw Error('A stored receipt could not be verified.')
        if(exact)j=await updateJournal(workspace,sourceId,prev=>discoverJournal(prev,exact.receipt))
        if(latest)j=await updateJournal(workspace,sourceId,prev=>discoverJournal(prev,latest.receipt))
        if(!live)return
        setJournal(j);setManifest(latest??exact)
        if(exact&&restoreCandidate(j)?.id===exact.receipt.id)setReceipt(exact.receipt)
        else if(latest&&restoreCandidate(j)?.id===latest.receipt.id)setReceipt(latest.receipt)
        if(exact&&latest&&exact.receipt.id!==latest.receipt.id)setOlder(exact)
        setChecked(true);fail('')
      }catch{
        if(live){setChecked(false);fail(t('Saved draft history could not be checked. Retry recovery before preparing a new set.','Impossible de vérifier l’historique. Relancez la récupération avant une nouvelle préparation.'))}
      }
    })()
    return ()=>{live=false}
  },[workspace,sourceId,refreshToken])
  const candidate=journal?restoreCandidate(journal):undefined
  const current=journal?.pending?.fingerprint===fingerprint&&fingerprint?candidate:undefined
  const attempted=!!journal?.pending?.attempted
  const saved=current&&receipt?.id===current.id?receipt:undefined
  const activeManifest=older??manifest
  const unresolved=attempted&&!journal?.pending?.committed
  useEffect(()=>{
    select(current?.outputs[0]?.kind);setPage(0)
    batch.blockSingle(s.chosen.length>1&&!!sourceId&&(!checked||!!current||!!unresolved))
  },[current?.id,unresolved,checked,s.chosen.length,sourceId])
  if(s.chosen.length<2&&!activeManifest&&!unresolved)return null
  const labels=names(t)
  async function build(){
    if(pending.current||!sourceId||!journal||!checked||!fingerprint||unresolved||!batch.allowed||!loaded||!batch.guard())return
    pending.current=true;wait(true);batch.wait(true);fail('')
    try{
      // The canonical renderer owns real type measurement. Wait for its
      // fonts, then recheck the exact reviewed inputs and host workspace.
      await fonts
      if(!stillCurrent())throw Error('Review source changed.')
      const materialized=prepareDraftSet(s,{id:id(),sourceId,sourceRevision:journal.sequence+1,available:batch.available,pages,zone:batch.zone,brand,whiteboardAllowed})
      const next=await verifyReviewedVisuals(materialized,()=>!scopeUnchanged())
      if(!next||!stillCurrent())throw Error('Review source changed.')
      const stored=await updateJournal(workspace,sourceId,prev=>{
        if(!alive.current||scope.current.key!==key||scope.current.fingerprint!==fingerprint)throw Error('Review source changed.')
        return prepareJournal(prev,next,fingerprint)
      })
      setJournal(stored);setReceipt(undefined);setOlder(undefined);select(next.outputs[0]?.kind);setPage(0);batch.blockSingle(true)
    }catch{fail(t('Could not prepare these drafts. Check the reviewed brief and saved source.','Impossible de préparer ces brouillons. Vérifiez le sujet et la source enregistrée.'))}
    finally{pending.current=false;wait(false);batch.wait(false)}
  }
  function returnToSingle(){
    if(pending.current||attempted||!sourceId||!journal?.pending)return
    const body=journal.pending.body
    pending.current=true;wait(true);batch.wait(true)
    void updateJournal(workspace,sourceId,prev=>{
      if(!prev.pending||prev.pending.body!==body||prev.pending.attempted)throw Error('Prepared source changed.')
      return {...prev,pending:undefined}
    }).then(next=>{setJournal(next);setReceipt(undefined);select(undefined);setPage(0);fail('');batch.blockSingle(false);batch.setMode('single')},
      ()=>fail(t('Could not discard the unsent preview.','Impossible de retirer l’aperçu non envoyé.')))
      .finally(()=>{pending.current=false;wait(false);batch.wait(false)})
  }
  async function save(){
    if(pending.current||!sourceId||!journal?.pending||!current?.batchReady||saved||journal.pending.committed||!checked||!batch.allowed||!batch.guard())return
    pending.current=true;wait(true);batch.wait(true);batch.blockSingle(true);fail('')
    try{
      const body=journal.pending.body
      // Persist exact prepared bytes and the attempted marker BEFORE sending.
      const staged=await updateJournal(workspace,sourceId,prev=>attemptJournal(prev,body))
      setJournal(staged)
      if(!stillCurrent())throw Error('Review source changed.')
      const result=await submitDraftSet(current,studioFetch,body)
      setReceipt(result)
      window.dispatchEvent(new Event('studio:articleschanged'))
      const committed=await updateJournal(workspace,sourceId,prev=>commitJournal(prev,result))
      setJournal(committed)
      const verified=await readDraftSetSource(sourceId,studioFetch,result.sourceRevision)
      if(verified){setManifest(verified);setOlder(undefined)}
    }catch(e){
      fail(e instanceof DraftSetError&&e.status===409?
        t('This exact set conflicts with a saved revision. Do not prepare a replacement; recover the saved set.','Cet ensemble est en conflit avec une révision enregistrée. Ne créez pas de remplacement ; récupérez l’ensemble.'):
        t('Saving could not be confirmed. Retry this exact set without creating duplicates.','Enregistrement non confirmé. Réessayez le même ensemble sans créer de doublons.'))
    }finally{pending.current=false;wait(false);batch.wait(false)}
  }
  async function reviewRevision(){
    if(!sourceId||busy)return
    const n=Number(revision)
    if(!Number.isSafeInteger(n)||n<1)return
    wait(true);fail('')
    try{
      const found=await readDraftSetSource(sourceId,studioFetch,n)
      if(!found){fail(t('No saved set exists at that revision.','Aucun ensemble enregistré à cette révision.'));return}
      const next=await updateJournal(workspace,sourceId,prev=>discoverJournal(prev,found.receipt))
      setJournal(next);setOlder(found)
    }catch{fail(t('This saved revision is unavailable.','Cette révision enregistrée est indisponible.'))}
    finally{wait(false)}
  }
  async function openExisting(row:ManifestOutput,sourceRevision:number){
    if(!sourceId||busy||!['current','stale'].includes(row.state))return
    wait(true);fail('')
    try{
      const latest=await readDraftSetSource(sourceId,studioFetch,sourceRevision)
      const slot=latest?.outputs.find(o=>o.id===row.id&&o.slotId===row.slotId&&o.kind===row.kind)
      if(!latest||!slot||!['current','stale'].includes(slot.state)||!slot.currentRevision)throw Error()
      if(older?.receipt.id===latest.receipt.id)setOlder(latest);else setManifest(latest)
      await batch.open(slot)
    }catch{fail(t('This saved output is no longer available. Refresh its status.','Cette création enregistrée est indisponible. Actualisez son état.'))}
    finally{wait(false)}
  }
  const output=current?.outputs.find(o=>o.kind===selected)??current?.outputs[0]
  const project=output&&'project' in output?output.project:undefined
  const document=output&&'document' in output?output.document:undefined
  const n=project?Math.min(page,project.pages.length-1):0
  const plan=s.chosen.map(kind=>{
    const v=s.variants[kind]
    const allowed=batch.available.includes(kind)
    const valid=!!v&&v.source===versoAgent.source(s)&&!versoAgent.check(v,kind,pages,s.brief.lang==='fr')&&!approvalIssue({...s,active:kind},s.brief.lang==='fr')
    return {kind,sections:v?.copy.sections.length??0,ready:allowed&&valid&&!s.cover,allowed,valid}
  })
  return <section className="cw-draft-set" data-dedicated="true" aria-label={t('Selected draft set','Ensemble de brouillons sélectionnés')}>
    <header>
      <div><h3><Layers/>{older?t('Saved drafts','Brouillons enregistrés'):t('Selected drafts','Brouillons sélectionnés')} · {older?.outputs.length??s.chosen.length}</h3>
        <p>{t('Native editable drafts · Nothing is published.','Brouillons natifs modifiables · Rien n’est publié.')}</p></div>
      {current&&!older&&<div className="cw-draft-set-status">
        <p role="status">{saved?t('Saved drafts: ','Brouillons enregistrés : ')+saved.outputs.length:
          t('Ready for review: ','Prêts pour vérification : ')+current.outputs.length+' / '+current.source.requestedKinds.length}</p>
        <small>{saved?t('Saved source revision ','Révision source enregistrée ')+saved.sourceRevision:
          t('Source revision ','Révision source ')+current.source.revision}</small>
      </div>}
      {!older&&!current&&!unresolved&&s.chosen.length>1&&<button className="cw-primary" disabled={!loaded||!batch.allowed||busy||!checked||!fingerprint} onClick={()=>void build()}>{t('Prepare selected drafts','Préparer les brouillons sélectionnés')}</button>}
    </header>
    {!checked&&sourceId&&error&&<button className="cw-link" disabled={busy} onClick={()=>refresh(n=>n+1)}>{t('Retry saved-set recovery','Relancer la récupération')}</button>}
    {!checked&&sourceId&&!error&&<p role="status">{t('Checking saved source…','Vérification de la source enregistrée…')}</p>}
    {unresolved&&!current&&<p role="status">{t('A previous save is unresolved. Restore the reviewed source or recover that exact saved revision before preparing another set.','Un enregistrement précédent reste incertain. Rétablissez la source vérifiée ou récupérez cette révision exacte avant de préparer un autre ensemble.')}</p>}
    {unresolved&&current&&<p>{t('The exact prepared request is retained on this device. Retry only when you are ready.','La demande préparée exacte est conservée sur cet appareil. Réessayez lorsque vous êtes prêt.')}</p>}
    {!batch.allowed&&<p>{t('Saving a draft set is unavailable with the current workspace permissions.','L’enregistrement d’un ensemble est indisponible avec les autorisations actuelles.')}</p>}
    {!current&&!older&&!unresolved&&<>
      {s.cover&&<p role="status">{t('This brief includes an image. Use Single draft to review or explicitly remove it before preparing a set.','Ce sujet contient une image. Vérifiez-la dans Brouillon unique ou retirez-la explicitement avant de préparer un ensemble.')}</p>}
      <div className="cw-draft-plan-summary" aria-label={t('Selected copy readiness','État des textes sélectionnés')}>
        <p>{plan.filter(row=>row.ready).length} / {plan.length} {t('drafts ready to prepare','brouillons prêts à préparer')}</p>
        {plan.map(row=>{
          const Icon=kindIcons[row.kind]
          return <div key={row.kind} className="cw-draft-plan-row">
            <span><Icon aria-hidden="true"/><strong>{labels[row.kind]}</strong></span>
            <small>{!row.allowed?t('Unavailable','Indisponible'):!row.valid?t('Needs copy review','Texte à vérifier'):s.cover?t('Image review needed','Image à vérifier'):
              row.sections+' '+(row.sections===1?t('section prepared','section préparée'):t('sections prepared','sections préparées'))}</small>
          </div>
        })}
      </div>
    </>}
    {current&&!older&&<>
      <div className="cw-draft-set-grid">
        <div className="cw-draft-set-list">
          {current.source.requestedKinds.map(kind=>{
            const entry=current.outputs.find(o=>o.kind===kind)
            const issue=current.issues.find(o=>o.kind===kind)
            const stored=saved?.outputs.find(o=>o.kind===kind)
            const observed=manifest?.receipt.id===saved?.id?manifest?.outputs.find(o=>o.kind===kind):undefined
            const total=entry?'project' in entry?entry.project.pages.length:entry.document.blocks.length:0
            const count=entry?total+' '+('project' in entry?kind==='video'?
              (total===1?t('scene','scène'):t('scenes','scènes')):(total===1?t('page','page'):t('pages','pages')):
              (total===1?t('editable block','bloc modifiable'):t('editable blocks','blocs modifiables'))):''
            const Icon=kindIcons[kind]
            const status=stored?(observed?.state==='stale'?t('Changed','Modifié'):observed?.state==='deleted'?t('Deleted','Supprimé'):observed?.state==='unavailable'?t('Unavailable','Indisponible'):t('Saved','Enregistré')):entry?t('Ready','Prêt'):t('Blocked','Bloqué')
            const state=stored?'saved':entry?'ready':'blocked'
            const openLabel=t('Open saved ','Ouvrir le brouillon ')+labels[kind]
            return <div key={kind} className="cw-draft-set-row" data-slot={kind} data-state={state}>
              <button type="button" className="cw-draft-select" aria-label={t('Preview ','Prévisualiser ')+labels[kind]}
                aria-pressed={entry?output?.kind===kind:undefined} disabled={!entry||busy||batch.busy} onClick={()=>{select(kind);setPage(0)}}>
                <Icon aria-hidden="true"/><span><strong>{labels[kind]}</strong><small>{count}</small></span>
              </button>
              <small className="cw-draft-status">{entry?<CheckCircle2 aria-hidden="true"/>:<CircleAlert aria-hidden="true"/>}{status}</small>
              {stored&&<button type="button" className="cw-link cw-draft-open" disabled={busy||batch.busy||!observed||!['current','stale'].includes(observed.state)} title={openLabel} aria-label={openLabel} onClick={()=>{if(observed)void openExisting(observed,saved!.sourceRevision)}}><FolderOpen aria-hidden="true"/><span>{t('Open','Ouvrir')}</span></button>}
              {issue&&<p className="cw-draft-issue">{issue.message}</p>}
            </div>
          })}
        </div>
        {output&&<div className="cw-draft-set-preview">
          <strong>{labels[output.kind]}{saved&&manifest?.outputs.find(o=>o.kind===output.kind)?.state==='stale'?' · '+t('Original saved preview','Aperçu enregistré d’origine'):''}</strong>
          {project&&<><Preview key={project.pages[n].id} p={project.pages[n]} format={project.format} lang={project.locale} scale={.32}/>
            {project.pages.length>1&&<div className="cw-row"><button disabled={!n||busy} aria-label={t('Previous draft page','Page précédente du brouillon')} onClick={()=>setPage(n-1)}><ChevronLeft/></button>
              <span>{n+1} / {project.pages.length}</span><button disabled={n>=project.pages.length-1||busy} aria-label={t('Next draft page','Page suivante du brouillon')} onClick={()=>setPage(n+1)}><ChevronRight/></button></div>}</>}
          {document&&<article lang={document.locale}><h3>{document.title}</h3>{document.blocks.filter(b=>b.rich).map(b=>b.kind==='h2'?<strong key={b.id}>{b.text}</strong>:<p key={b.id}>{b.text}</p>)}</article>}
        </div>}
      </div>
      {!saved&&<footer><small>{current.batchReady?t('Saving creates this exact set once, as native drafts.','L’enregistrement crée cet ensemble exact une seule fois, comme brouillons natifs.'):
        t('Resolve every blocked format in Drafts, then prepare a new review.','Résolvez chaque format bloqué dans Brouillons, puis préparez une nouvelle vérification.')}</small>
        {!attempted&&<button className="cw-link" onClick={returnToSingle}>{t('Review one format instead','Vérifier un seul format')}</button>}
        <button className="cw-primary" disabled={!current.batchReady||!batch.allowed||busy||!checked||!!journal?.pending?.committed} onClick={()=>void save()}>{busy?t('Saving…','Enregistrement…'):attempted?t('Retry same draft set','Réessayer le même ensemble'):t('Save selected drafts','Enregistrer les brouillons sélectionnés')}</button></footer>}
    </>}
    {saved&&!manifest&&<button className="cw-link" onClick={()=>refresh(n=>n+1)}>{t('Verify saved output status','Vérifier l’état des créations enregistrées')}</button>}
    {manifest&&!older&&manifest.receipt.id!==saved?.id&&<div className="cw-draft-history-link cw-row">
      <span>{t('Latest saved source revision ','Dernière révision enregistrée ')}{manifest.receipt.sourceRevision}</span>
      <button className="cw-link" onClick={()=>setOlder(manifest)}>{t('Review saved set','Vérifier l’ensemble enregistré')}</button>
    </div>}
    {activeManifest&&older&&<section className="cw-draft-history" aria-label={t('Existing saved draft set','Ensemble enregistré existant')}>
      <h3>{t('Saved source revision ','Révision source enregistrée ')}{activeManifest.receipt.sourceRevision}</h3>
      <p>{activeManifest.source.title} · {t('Existing drafts, not a new generation.','Brouillons existants, sans nouvelle génération.')}</p>
      {activeManifest.outputs.map(row=><div className="cw-row" key={row.slotId}>
        <strong>{labels[row.kind]}</strong><small>{row.state==='current'?t('Saved','Enregistré'):row.state==='stale'?t('Edited since saving','Modifié depuis l’enregistrement'):row.state==='deleted'?t('Deleted','Supprimé'):t('Unavailable','Indisponible')}</small>
        {['current','stale'].includes(row.state)&&<button className="cw-link" disabled={busy} aria-label={t('Open existing ','Ouvrir le brouillon existant ')+labels[row.kind]} onClick={()=>void openExisting(row,activeManifest.receipt.sourceRevision)}><FolderOpen/>{t('Open','Ouvrir')}</button>}
      </div>)}
      {older&&<button className="cw-link" onClick={()=>setOlder(undefined)}>{t('Return to current review','Revenir à la vérification actuelle')}</button>}
    </section>}
    {!older&&(saved||manifest&&manifest.receipt.sourceRevision>1)&&<div className="cw-draft-set-tools">
      {saved&&<details className="cw-draft-receipt">
        <summary><ChevronDown aria-hidden="true"/>{t('Technical receipt','Reçu technique')}</summary>
        <dl><div><dt>{t('Draft set','Ensemble')}</dt><dd><code>{saved.id}</code></dd></div>
          {saved.outputs.map(o=><div key={o.slotId}><dt>{labels[o.kind]}</dt><dd><code>{o.id}</code></dd></div>)}
        </dl>
      </details>}
      {manifest&&manifest.receipt.sourceRevision>1&&journal&&<details className="cw-draft-revisions" onToggle={e=>{
        if(e.currentTarget.open&&!revision){
          // Prefer a known earlier receipt; gaps can represent unsent
          // preparations, so never imply that an unobserved revision exists.
          const earlier=journal.history.find(row=>row.revision<manifest.receipt.sourceRevision)
          if(earlier)setRevision(String(earlier.revision))
        }
      }}>
        <summary><ChevronDown aria-hidden="true"/>{t('Saved revisions','Révisions enregistrées')}</summary>
        <div className="cw-draft-history-query cw-row">
          <label>{t('Review saved revision','Vérifier une révision enregistrée')}
            <input type="number" min={1} max={manifest.receipt.sourceRevision-1} placeholder={t('Earlier revision number','Numéro de révision antérieure')} value={revision} onChange={e=>setRevision(e.target.value)} />
          </label>
          <button disabled={busy||!revision||Number(revision)<1||Number(revision)>=manifest.receipt.sourceRevision} onClick={()=>void reviewRevision()}>{t('Review existing set','Vérifier l’ensemble existant')}</button>
        </div>
      </details>}
    </div>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
