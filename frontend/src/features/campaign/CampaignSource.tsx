import {useEffect,useState} from 'react'
import {AlertCircle,ArrowLeft,CalendarDays,Link2,Plus,ShieldCheck,Trash2} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {studioFetch} from '../../adapters/platform'
import {Dialog} from '../../ui/UI'
import {useOperation} from '../../ui/useOperation'
import {copyForSize} from '../projects/copyVariants'
import {formatInfo,id,type Copy,type Locale,type Project} from '../projects/model'
import type {Delivery} from '../planner/PlannerQueue'
import type {Fact,Impact,Link,Snapshot} from './plan'
import './campaignSource.css'

type RecordValue={source:Snapshot;links:Link[];impacts:Impact[]}
type Summary={id:string;revision:number;fact:Fact}
type ListPage={items:Summary[];next?:string}
type Target={id:string;pageId:string;field:keyof Copy;locale:Locale;frozenReleaseId?:string}
class SourceError extends Error{constructor(readonly status:number){super('Controlled source unavailable')}}
async function request<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const r=await studioFetch(path,{cache:'no-store',signal,...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
 if(!r.ok)throw new SourceError(r.status)
 return r.json()
}
const fields:Record<keyof Copy,[string,string]>={title:['Headline','Titre'],label:['Eyebrow','Rubrique'],body:['Body','Corps'],footer:['Footer','Pied de page'],caption:['Caption','Légende'],alt:['Alt text','Texte alternatif']}
const factText=(f:Fact,fr:boolean)=>f.kind==='date'?f.date:fr?f.fr:f.en
const emptyFact=():Fact=>({id:id(),kind:'date',date:''})
const validFact=(f:Fact)=>f.kind==='date'?/^\d{4}-\d{2}-\d{2}$/.test(f.date):!!f.en.trim()&&!!f.fr.trim()

export function CampaignSource({workspace,projectId,close}:{workspace:string;projectId:string;close:()=>void}){
 const {fr,can}=usePolicy(),write=can('projects.write'),read=can('projects.read'),jobs=can('jobs.read')
 const t=(en:string,french:string)=>fr?french:en
 const begin=useOperation(workspace,projectId,read,write,jobs)
 const [project,setProject]=useState<Project>()
 const [items,setItems]=useState<Summary[]>([]),[next,setNext]=useState<string>()
 const [record,setRecord]=useState<RecordValue>(),[creating,setCreating]=useState(false)
 const [fact,setFact]=useState<Fact>(emptyFact),[targets,setTargets]=useState<Target[]>([])
 const [deliveries,setDeliveries]=useState<Delivery[]>([])
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[available,setAvailable]=useState(false)
 const [correct,setCorrect]=useState<Fact>()
 const [notice,setNotice]=useState('')
 const base='/api/campaigns',listPath=base+'/project/'+encodeURIComponent(projectId)
 const errorText=(e:unknown)=>e instanceof SourceError&&e.status===409?
   t('A saved revision changed. Close and reopen before reviewing again.','Une révision enregistrée a changé. Fermez et rouvrez avant de vérifier de nouveau.'):
   e instanceof SourceError&&e.status===403?t('Your workspace access has changed.','Votre accès à cet espace a changé.'):
   t('Controlled sources are unavailable in this workspace or the linked project is no longer accessible.','Les sources contrôlées sont indisponibles dans cet espace ou le projet lié n’est plus accessible.')
 useEffect(()=>{
  const abort=new AbortController(),guard=begin()
  setAvailable(false);setError('');setRecord(undefined);setCreating(false);setCorrect(undefined);setItems([]);setNext(undefined);setProject(undefined);setDeliveries([]);setBusy(true)
  if(!read){setBusy(false);return}
  Promise.all([request<Project>('/api/projects/'+encodeURIComponent(projectId),undefined,abort.signal),request<ListPage>(listPath,undefined,abort.signal)])
    .then(([p,list])=>{
      guard();if(p.id!==projectId||!p.revision||!p.pages.length)throw Error('Project unavailable')
      setProject(p);setItems(list.items);setNext(list.next);setAvailable(true)
    }).catch(e=>{if(!abort.signal.aborted&&(e as Error).name!=='AbortError')setError(errorText(e))})
    .finally(()=>{if(!abort.signal.aborted)setBusy(false)})
  if(jobs)request<Delivery[]>('/api/deliveries',undefined,abort.signal).then(v=>{guard();setDeliveries(v)}).catch(()=>{})
  return ()=>abort.abort()
 },[workspace,projectId,read,jobs])
 function newTarget():Target{
  return {id:id(),pageId:project?.pages[0]?.id??'',field:'title',locale:project?.locale??'en'}
 }
 function start(){
  setFact(emptyFact());setTargets([newTarget()]);setCreating(true);setRecord(undefined);setNotice('');setError('')
 }
 async function run<T>(work:()=>Promise<T>,apply:(result:T)=>void){
  if(busy||!read)return
  const guard=begin();setBusy(true);setError('')
  try{const result=await work();guard();apply(result)}catch(e){if((e as Error).name!=='AbortError')setError(errorText(e))}
  finally{setBusy(false)}
 }
 function back(){
  setRecord(undefined);setCorrect(undefined);setCreating(false);setNotice('');setError('')
  void run(()=>request<ListPage>(listPath),r=>{setItems(r.items);setNext(r.next)})
 }
 const recordPath=(v:string)=>base+'/'+encodeURIComponent(v)
 const load=(v:string)=>run(()=>request<RecordValue>(recordPath(v)),r=>{setRecord(r);setCreating(false);setCorrect(undefined);setNotice('')})
 const changeTarget=(key:string,patch:Partial<Target>)=>setTargets(v=>v.map(l=>l.id===key?{...l,...patch}:l))
 const eligible=(l:Target)=>deliveries.filter(d=>d.approval?.approvedAt&&d.approval.projectId===projectId&&d.approval.pageId===l.pageId&&d.approval.revision===project?.revision)
 const uniqueTargets=new Set(targets.map(l=>[l.pageId,l.field,l.locale,l.frozenReleaseId??''].join(':'))).size===targets.length
 function create(){
  if(!write||!project||!validFact(fact)||!targets.length||!uniqueTargets)return
  const source={id:id(),revision:1,facts:[fact]}
  const links=targets.map(l=>({...l,factId:fact.id,projectId:project.id,projectRevision:project.revision}))
  void run(()=>request<RecordValue>(base,{source,targets:links}),r=>{setRecord(r);setCreating(false);setNotice(t('Source saved. Project unchanged.','Source enregistrée. Projet inchangé.'))})
 }
 function saveCorrection(){
  if(!write||!record||!correct||!validFact(correct))return
  const source={...record.source,revision:record.source.revision+1,facts:record.source.facts.map(f=>f.id===correct.id?correct:f)}
  void run(()=>request<RecordValue>(recordPath(source.id)+'/correct',source),r=>{setRecord(r);setCorrect(undefined);setNotice(t('Source revised. Review the affected fields below.','Source révisée. Vérifiez les champs concernés ci-dessous.'))})
 }
 const editor=(f:Fact,change:(v:Fact)=>void,selectType:boolean)=><div className="cs-fact">
  {selectType&&<label>{t('Fact type','Type de fait')}<select aria-label={t('Fact type','Type de fait')} value={f.kind} onChange={e=>change(e.target.value==='date'?{id:f.id,kind:'date',date:''}:{id:f.id,kind:'message',en:'',fr:''})}><option value="date">{t('Date','Date')}</option><option value="message">{t('Bilingual message','Message bilingue')}</option></select></label>}
  {f.kind==='date'?<label>{t('Source date','Date source')}<input aria-label={t('Source date','Date source')} type="date" value={f.date} onChange={e=>change({...f,date:e.target.value})} required/></label>:<>
   <label>{t('English message','Message anglais')}<textarea aria-label={t('English message','Message anglais')} lang="en" value={f.en} maxLength={4000} onChange={e=>change({...f,en:e.target.value})} required/></label>
   <label>{t('French message','Message français')}<textarea aria-label={t('French message','Message français')} lang="fr" value={f.fr} maxLength={4000} onChange={e=>change({...f,fr:e.target.value})} required/></label>
  </>}
 </div>
 const statuses:Record<Impact['state'],[string,string]>={review:['Review required','Vérification requise'],override:['Local override preserved','Adaptation locale préservée'],frozen:['Frozen review preserved','Validation figée préservée'],conflict:['Revision conflict','Conflit de révision']}
 return <Dialog title={t('Controlled sources','Sources contrôlées')} width={760} closeLabel={t('Close','Fermer')} close={()=>{if(!busy)close()}} onEscape={()=>{if(!busy)close()}}>
  <section className="campaign-source">
   <header className="cs-intro"><Link2 size={22}/><div><strong>{project?.name??t('Saved project','Projet enregistré')}</strong><small>{project&&t('Saved revision ','Révision enregistrée ')+project.revision+' · '+formatInfo(project.format).slice(0,2).join(' × ')+' px'}</small></div></header>
   <p className="cs-notice"><ShieldCheck size={18}/>{t('Review only. A source correction does not change the project, translate copy, approve or publish anything.','Vérification uniquement. Une correction de source ne modifie pas le projet, ne traduit pas le texte, ne valide ni ne publie rien.')}</p>
   {error&&<p className="cs-error" role="alert"><AlertCircle size={17}/>{error}</p>}
   {notice&&<p role="status">{notice}</p>}
   {!available&&!error&&<p role="status">{busy?t('Opening saved source…','Ouverture de la source enregistrée…'):t('Unavailable','Indisponible')}</p>}
   {available&&<fieldset disabled={busy}>
    {(creating||record)&&<button className="sb cs-back" type="button" onClick={back}><ArrowLeft size={16}/>{t('All sources','Toutes les sources')}</button>}
    {!creating&&!record&&<>
      <div className="cs-heading"><h3>{t('Linked sources','Sources liées')}</h3>{write&&<button type="button" className="sb dark" onClick={start}><Plus size={16}/>{t('New source','Nouvelle source')}</button>}</div>
      {!items.length&&<p>{t('No controlled sources linked to this project.','Aucune source contrôlée liée à ce projet.')}</p>}
      <div className="cs-list">{items.map(v=><button type="button" key={v.id} className="sb" onClick={()=>void load(v.id)}><CalendarDays size={17}/><span><strong>{factText(v.fact,fr)}</strong><small>{t('Revision ','Révision ')+v.revision}</small></span><span aria-hidden>›</span></button>)}</div>
      {next&&<button type="button" className="sb" onClick={()=>void run(()=>request<ListPage>(listPath+'/after/'+encodeURIComponent(next)),r=>{setItems([...items,...r.items]);setNext(r.next)})}>{t('Load more','Charger plus')}</button>}
    </>}
    {creating&&write&&project&&<>
      <h3>{t('1. Author a controlled fact','1. Rédiger un fait contrôlé')}</h3>{editor(fact,setFact,true)}
      <div className="cs-heading"><h3>{t('2. Link saved fields','2. Lier des champs enregistrés')}</h3><button className="sb" type="button" disabled={targets.length>=12} onClick={()=>setTargets([...targets,newTarget()])}><Plus size={16}/>{t('Add field','Ajouter un champ')}</button></div>
      {targets.map((l,index)=>{
       const p=project.pages.find(p=>p.id===l.pageId)
       return <div className="cs-target" key={l.id}>
        <div className="cs-heading"><strong>{t('Field ','Champ ')+String(index+1)}</strong><button type="button" className="iconbtn" aria-label={t('Remove field ','Retirer le champ ')+String(index+1)} disabled={targets.length===1} onClick={()=>setTargets(targets.filter(v=>v.id!==l.id))}><Trash2 size={16}/></button></div>
        <div className="cs-fields">
         <label>{t('Page / scene','Page / scène')}<select aria-label={t('Page / scene','Page / scène')} value={l.pageId} onChange={e=>changeTarget(l.id,{pageId:e.target.value,frozenReleaseId:undefined})}>{project.pages.map((p,i)=><option key={p.id} value={p.id}>{String(i+1)+' · '+(p[l.locale].title||t('Untitled','Sans titre')).slice(0,80)}</option>)}</select></label>
         <label>{t('Field','Champ')}<select aria-label={t('Field','Champ')} value={l.field} onChange={e=>changeTarget(l.id,{field:e.target.value as keyof Copy})}>{Object.entries(fields).map(([key,label])=><option key={key} value={key}>{label[Number(fr)]}</option>)}</select></label>
         <label>{t('Language','Langue')}<select aria-label={t('Language','Langue')} value={l.locale} onChange={e=>changeTarget(l.id,{locale:e.target.value as Locale})}><option value="en">English</option><option value="fr">Français</option></select></label>
        </div>
        {p&&<div className="cs-preview"><small>{p.copyOverrides?.[project.format]?.[l.locale]?.[l.field]?t('Local override · preserved','Adaptation locale · préservée'):t('Saved field · linked for review','Champ enregistré · lié pour vérification')}</small><p>{copyForSize(p,project.format,l.locale)[l.field]||t('Empty field','Champ vide')}</p></div>}
        {!!eligible(l).length&&<label>{t('Historical reviewed delivery (optional)','Livraison validée historique (facultatif)')}<select aria-label={t('Historical reviewed delivery (optional)','Livraison validée historique (facultatif)')} value={l.frozenReleaseId??''} onChange={e=>changeTarget(l.id,{frozenReleaseId:e.target.value||undefined})}><option value="">{t('Current saved draft','Brouillon enregistré actuel')}</option>{eligible(l).map(d=><option key={d.id} value={d.id}>{d.channel+' · '+d.id}</option>)}</select></label>}
       </div>
      })}
      {!uniqueTargets&&<p role="alert">{t('Each linked field must be distinct.','Chaque champ lié doit être distinct.')}</p>}
      <footer><button className="sb dark" type="button" disabled={!validFact(fact)||!uniqueTargets||!targets.length} onClick={create}>{t('Save source and links','Enregistrer la source et les liens')}</button></footer>
    </>}
    {record&&<>
     <div className="cs-heading"><h3>{t('Source revision ','Révision source ')+record.source.revision}</h3><small>{record.links.length+' '+t('linked fields','champs liés')}</small></div>
     {record.source.facts.map(f=><div className="cs-fact-row" key={f.id}><span>{factText(f,fr)}</span>{write&&<button className="sb" type="button" onClick={()=>setCorrect(f)}>{t('Revise source','Réviser la source')}</button>}</div>)}
     {correct&&write&&<div className="cs-correction">{editor(correct,setCorrect,false)}<footer><button className="sb" type="button" onClick={()=>setCorrect(undefined)}>{t('Cancel','Annuler')}</button><button className="sb dark" type="button" disabled={!validFact(correct)} onClick={saveCorrection}>{t('Save correction','Enregistrer la correction')}</button></footer></div>}
     <h3>{t('Linked saved fields','Champs enregistrés liés')}</h3>
     {record.links.map(l=>{
      const impact=record.impacts.find(v=>v.linkId===l.id)
      const state=impact?.state??(l.frozenReleaseId?'frozen':l.override?'override':undefined)
      return <div className="cs-impact" key={l.id} data-state={state??'linked'}>
       <div><strong>{fields[l.field as keyof Copy]?.[Number(fr)]??l.field} · {l.locale.toUpperCase()}</strong><small>{l.projectId===projectId?project?.name:l.projectId} · {t('Revision ','Révision ')+l.projectRevision} · {l.unitId}{l.size?' · '+l.size.width+' × '+l.size.height:''}</small></div>
       <span className="cs-badge">{state?statuses[state][Number(fr)]:t('Linked · review only','Lié · vérification uniquement')}</span>
       {impact&&<div className="cs-diff"><span><small>{t('Previous fact','Fait précédent')}</small>{impact.before}</span><span><small>{t('Corrected fact','Fait corrigé')}</small>{impact.after}</span>{impact.reapprovalRequired&&<small>{t('Requires a fresh review before any approval.','Une nouvelle vérification est requise avant toute validation.')}</small>}</div>}
      </div>
     })}
    </>}
   </fieldset>}
  </section>
 </Dialog>
}
