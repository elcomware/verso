import {useRef,useState,useEffect} from 'react'
import { CheckCircle2, CircleAlert, ChevronLeft, ChevronRight, FolderOpen, Layers } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import { id } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { prepareDraftSet,type DraftSetCandidate } from './draftSet'
import { submitDraftSet,DraftSetError,type DraftSetReceipt,type SavedDraft } from './draftSetApi'
import { names } from './Brief'
import type { ReviewProps } from './Review'
import type { Kind } from '../../verso-agent/index.ts'

type Props=Pick<ReviewProps,'s'|'t'|'pages'|'brand'|'workspace'|'batch'> & {loaded:boolean}
export function DraftSetReview({s,t,pages,brand,workspace,batch,loaded}:Props){
  const [sourceId]=useState(id)
  const sequence=useRef(0),pending=useRef(false)
  const [prepared,prepare]=useState<{key:string;candidate:DraftSetCandidate}>()
  const [receipt,setReceipt]=useState<DraftSetReceipt>()
  const [selected,select]=useState<Kind>()
  const [page,setPage]=useState(0)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [attempted,attempt]=useState(false)
  const key=JSON.stringify([workspace,s.brief,s.title,s.keep,s.platform,s.chosen,s.variants,s.cover,
    s.selectedPoints,s.prefs.facts,brand,pages,batch.available,batch.zone,batch.allowed])
  const current=prepared?.key===key?prepared.candidate:undefined
  const saved=current&&receipt?.id===current.id?receipt:undefined
  useEffect(()=>{
    // Switching just the viewed format does not change a candidate. Changes
    // to copy, approvals, assets, brand, workspace or limits require review.
    if(prepared&&prepared.key!==key&&!pending.current){
      prepare(undefined);setReceipt(undefined);attempt(false);fail('');select(undefined);setPage(0);batch.blockSingle(false)
    }
  },[key,prepared,busy])
  if(s.chosen.length<2)return null
  const labels=names(t)
  function build(){
    if(pending.current||!batch.allowed||!loaded||!batch.guard())return
    try{
      const candidate=prepareDraftSet(s,{id:id(),sourceId,sourceRevision:++sequence.current,
        available:batch.available,pages,zone:batch.zone,brand})
      prepare({key,candidate});setReceipt(undefined);attempt(false);fail('');select(candidate.outputs[0]?.kind);setPage(0)
    }catch{fail(t('Could not prepare these drafts. Check the reviewed brief and workspace.','Impossible de préparer ces brouillons. Vérifiez le sujet et l’espace de travail.'))}
  }
  async function save(){
    if(pending.current||!current?.batchReady||saved||!batch.allowed||!batch.guard())return
    pending.current=true;wait(true);batch.wait(true);batch.blockSingle(true);fail('');attempt(true)
    try{
      const result=await submitDraftSet(current,studioFetch)
      setReceipt(result)
      // Native article and project shelves reload their authoritative rows.
      window.dispatchEvent(new Event('studio:articleschanged'))
    }catch(e){
      fail(e instanceof DraftSetError&&e.status===409?
        t('This exact set conflicts with a saved revision. Do not prepare a replacement; check your saved projects.','Cet ensemble est en conflit avec une révision enregistrée. Ne créez pas de remplacement ; consultez vos projets.'):
        t('Saving could not be confirmed. Retry this exact set without creating duplicates.','Enregistrement non confirmé. Réessayez le même ensemble sans créer de doublons.'))
    }finally{pending.current=false;wait(false);batch.wait(false)}
  }
  const output=current?.outputs.find(o=>o.kind===selected)??current?.outputs[0]
  const project=output&&'project' in output?output.project:undefined
  const document=output&&'document' in output?output.document:undefined
  const n=project?Math.min(page,project.pages.length-1):0
  return <section className="cw-draft-set" aria-label={t('Selected draft set','Ensemble de brouillons sélectionnés')}>
    <header>
      <div><h3><Layers/>{t('Selected drafts','Brouillons sélectionnés')} · {s.chosen.length}</h3>
        <p>{t('Prepare real editable drafts together. Review each format before saving; nothing is published.','Préparez ensemble les brouillons modifiables. Vérifiez chaque format avant l’enregistrement ; rien n’est publié.')}</p></div>
      {!current&&<button className="cw-primary" disabled={!loaded||!batch.allowed||busy} onClick={build}>{t('Prepare selected drafts','Préparer les brouillons sélectionnés')}</button>}
    </header>
    {!batch.allowed&&<p>{t('Saving a draft set is unavailable with the current workspace permissions.','L’enregistrement d’un ensemble est indisponible avec les autorisations actuelles.')}</p>}
    {current&&<>
      <p role="status">{saved?t('Saved drafts: ','Brouillons enregistrés : ')+saved.outputs.length:
        t('Ready for review: ','Prêts pour vérification : ')+current.outputs.length+' / '+current.source.requestedKinds.length}</p>
      <div className="cw-draft-set-grid">
        <div className="cw-draft-set-list">
          {current.source.requestedKinds.map(kind=>{
            const entry=current.outputs.find(o=>o.kind===kind)
            const issue=current.issues.find(o=>o.kind===kind)
            const stored=saved?.outputs.find(o=>o.kind===kind)
            const count=entry?'project' in entry?
              entry.project.pages.length+' '+(kind==='video'?t('scenes','scènes'):t('pages','pages')):
              entry.document.blocks.length+' '+t('editable blocks','blocs modifiables'):''
            return <div key={kind} className="cw-draft-set-row" data-slot={kind}>
              <button type="button" aria-pressed={entry?output?.kind===kind:undefined} disabled={!entry||busy} onClick={()=>{select(kind);setPage(0)}}>
                {entry?<CheckCircle2/>:<CircleAlert/>}<span><strong>{labels[kind]}</strong><small>{stored?t('Saved','Enregistré')+' · ':''}{issue?.message||count}</small></span>
              </button>
              {stored&&<><code title={stored.id}>{stored.id}</code><button className="cw-link" disabled={busy} aria-label={t('Open saved ','Ouvrir le brouillon ')+labels[kind]} onClick={()=>void batch.open(stored)}><FolderOpen/>{t('Open','Ouvrir')}</button></>}
            </div>
          })}
        </div>
        {output&&<div className="cw-draft-set-preview">
          <strong>{labels[output.kind]}</strong>
          {project&&<><Preview key={project.pages[n].id} p={project.pages[n]} format={project.format} lang={project.locale} scale={.32}/>
            {project.pages.length>1&&<div className="cw-row"><button disabled={!n||busy} aria-label={t('Previous draft page','Page précédente du brouillon')} onClick={()=>setPage(n-1)}><ChevronLeft/></button>
              <span>{n+1} / {project.pages.length}</span><button disabled={n>=project.pages.length-1||busy} aria-label={t('Next draft page','Page suivante du brouillon')} onClick={()=>setPage(n+1)}><ChevronRight/></button></div>}</>}
          {document&&<article lang={document.locale}><h3>{document.title}</h3>{document.blocks.filter(b=>b.rich).map(b=>b.kind==='h2'?<strong key={b.id}>{b.text}</strong>:<p key={b.id}>{b.text}</p>)}</article>}
        </div>}
      </div>
      {!saved&&<footer><small>{current.batchReady?t('Saving creates this exact set once, as native drafts.','L’enregistrement crée cet ensemble exact une seule fois, comme brouillons natifs.'):
        t('Resolve every blocked format in Drafts, then prepare a new review.','Résolvez chaque format bloqué dans Brouillons, puis préparez une nouvelle vérification.')}</small>
        <button className="cw-primary" disabled={!current.batchReady||!batch.allowed||busy} onClick={()=>void save()}>{busy?t('Saving…','Enregistrement…'):attempted?t('Retry same draft set','Réessayer le même ensemble'):t('Save selected drafts','Enregistrer les brouillons sélectionnés')}</button></footer>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
