import {useEffect,useRef,useState} from 'react'
import {AlertCircle,ArrowLeft,CalendarDays,Link2,Plus,ShieldCheck,Trash2} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {studioFetch} from '../../adapters/platform'
import {Dialog} from '../../ui/UI'
import {useOperation} from '../../ui/useOperation'
import {copyForSize} from '../projects/copyVariants'
import {formatInfo,id,type Copy,type Locale,type Project} from '../projects/model'
import type {Article} from '../articles/articlePlan'
import type {Delivery} from '../planner/PlannerQueue'
import type {Fact,Impact,Link,Snapshot} from './plan'
import './campaignSource.css'

type Origin={draftSetId:string;sourceId:string;sourceRevision:number;sourceDigest:string}
type OriginLookup={origin:Origin;campaignId?:string;controlledOrigin?:Origin}
type Manifest={receipt:Origin&{id:string};source:{id:string;revision:number;title:string;language:Locale};outputs:{id:string;kind:string;state:string}[]}
type Native={kind:'project';value:Project}|{kind:'document';value:Article}
type Projection={linkId:string;revision:number;state:'current'|'stale'|'locked'|'missing';nativeStatus:string;value?:string;override:boolean;locked:boolean;frozenVerified:boolean}
type RevisionAction={sourceRevision:number;projectRevision:number}
type LinkActions={linkId:string;apply?:RevisionAction;undo?:RevisionAction&{applicationId:string}}
type Receipt={request:{requestId:string;sourceRevision:number;projectRevision:number};sourceId:string;projectId:string;pageId:string;field:string;locale:Locale;before:string;after:string;newRevision:number}
type Application=Receipt&{request:Receipt['request']&{linkId:string}}
type Inverse=Receipt&{request:Receipt['request']&{applicationId:string}}
type RecordValue={source:Snapshot;links:Link[];impacts:Impact[];fields?:Projection[];origin?:Origin;actions?:LinkActions[];applications?:Application[];undos?:Inverse[]}
type Summary={id:string;revision:number;fact:Fact}
type ListPage={items:Summary[];next?:string}
type Target={id:string;nativeId:string;scope:'page'|'layer'|'block';pageId?:string;layerId?:string;blockId?:string;field:keyof Copy|'text';locale:Locale;frozenReleaseId?:string}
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

export function CampaignSource({workspace,projectId,document=false,close}:{workspace:string;projectId:string;document?:boolean;close:()=>void}){
 const {fr,can}=usePolicy(),write=can('projects.write'),read=can('projects.read'),jobs=can('jobs.read')
 const t=(en:string,french:string)=>fr?french:en
 const begin=useOperation(workspace,projectId,read,write,jobs)
 const [natives,setNatives]=useState<Native[]>([])
 const [origin,setOrigin]=useState<OriginLookup>(),[brief,setBrief]=useState<Manifest['source']>()
 const selected=natives.find(n=>n.value.id===projectId)
 const project=selected?.kind==='project'?selected.value:undefined
 const documentValue=selected?.kind==='document'?selected.value:undefined
 const [items,setItems]=useState<Summary[]>([]),[next,setNext]=useState<string>()
 const [record,setRecord]=useState<RecordValue>(),[creating,setCreating]=useState(false)
 const [fact,setFact]=useState<Fact>(emptyFact),[targets,setTargets]=useState<Target[]>([])
 const [deliveries,setDeliveries]=useState<Delivery[]>([])
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[available,setAvailable]=useState(false)
 const [correct,setCorrect]=useState<Fact>()
 const [notice,setNotice]=useState('')
 const [confirmation,setConfirmation]=useState<{linkId:string;kind:'apply'|'undo'}>()
 const requestIds=useRef(new Map<string,string>())

 const base='/api/campaigns',listPath=base+'/'+(document?'document':'project')+'/'+encodeURIComponent(projectId)
 const errorText=(e:unknown)=>e instanceof SourceError&&e.status===409?
   t('A saved revision changed. Close and reopen before reviewing again.','Une révision enregistrée a changé. Fermez et rouvrez avant de vérifier de nouveau.'):
   e instanceof SourceError&&e.status===403?t('Your workspace access has changed.','Votre accès à cet espace a changé.'):
   t('Controlled sources are unavailable in this workspace or the linked project is no longer accessible.','Les sources contrôlées sont indisponibles dans cet espace ou le projet lié n’est plus accessible.')
 useEffect(()=>{
  const abort=new AbortController(),guard=begin()
  setAvailable(false);setError('');setConfirmation(undefined);requestIds.current.clear();setRecord(undefined);setCreating(false);setCorrect(undefined);setItems([]);setNext(undefined);setNatives([]);setOrigin(undefined);setBrief(undefined);setDeliveries([]);setBusy(true)
  if(!read){setBusy(false);return}
  const loadNative=async(nativeId:string,isDocument:boolean):Promise<Native>=>isDocument?
    {kind:'document',value:await request<Article>('/api/articles/'+encodeURIComponent(nativeId),undefined,abort.signal)}:
    {kind:'project',value:await request<Project>('/api/projects/'+encodeURIComponent(nativeId),undefined,abort.signal)}
  const lookup=request<OriginLookup>(listPath+'/origin',undefined,abort.signal).catch(e=>{if(e instanceof SourceError&&e.status===404)return undefined;throw e})
  Promise.all([loadNative(projectId,document),request<ListPage>(listPath,undefined,abort.signal),lookup])
    .then(async([native,list,origin])=>{
      if(native.value.id!==projectId||!native.value.revision)throw Error('Native unavailable')
      let all=[native],source:Manifest['source']|undefined
      if(origin){
        const manifest=await request<Manifest>('/api/draft-sets/manifest/'+encodeURIComponent(origin.origin.draftSetId),undefined,abort.signal)
        if(manifest.receipt.id!==origin.origin.draftSetId||manifest.source.id!==origin.origin.sourceId||manifest.source.revision!==origin.origin.sourceRevision||manifest.receipt.sourceDigest!==origin.origin.sourceDigest)throw Error('Source unavailable')
        source=manifest.source
        all=[native,...await Promise.all(manifest.outputs.filter(v=>v.id!==projectId&&['current','stale'].includes(v.state)).map(v=>loadNative(v.id,v.kind==='article'||v.kind==='book')))]
      }
      guard();setNatives(all);setOrigin(origin);setBrief(source);setItems(list.items);setNext(list.next);setAvailable(true)
    }).catch(e=>{if(!abort.signal.aborted&&(e as Error).name!=='AbortError')setError(errorText(e))})
    .finally(()=>{if(!abort.signal.aborted)setBusy(false)})
  if(jobs)request<Delivery[]>('/api/deliveries',undefined,abort.signal).then(v=>{guard();setDeliveries(v)}).catch(()=>{})
  return ()=>abort.abort()
 },[workspace,projectId,document,read,jobs])
 const nativeName=(n:Native)=>n.kind==='project'?n.value.name:n.value.title
 const blockOptions=(a:Article)=>a.status==='draft'?a.blocks.filter(b=>['h2','h3','paragraph'].includes(b.kind)&&b.text.trim()):[]
 const layerOptions=(p:Project,pageId:string|undefined,locale:Locale)=>p.pages.find(x=>x.id===pageId)?.layers?.filter(l=>l.kind==='text'&&!l.field&&l[locale]?.trim())??[]
 function newTarget(native:Native|undefined=selected,key=id()):Target{
  if(native?.kind==='document')return {id:key,nativeId:native.value.id,scope:'block',blockId:blockOptions(native.value)[0]?.id,field:'text',locale:native.value.locale??'en'}
  return {id:key,nativeId:native?.value.id??'',scope:'page',pageId:native?.value.pages[0]?.id,field:'title',locale:native?.value.locale??'en'}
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
  setRecord(undefined);setCorrect(undefined);setCreating(false);setConfirmation(undefined);setNotice('');setError('')
  void run(()=>request<ListPage>(listPath),r=>{setItems(r.items);setNext(r.next)})
 }
 const recordPath=(v:string)=>base+'/'+encodeURIComponent(v)
 const load=(v:string)=>run(()=>request<RecordValue>(recordPath(v)),r=>{setRecord(r);setCreating(false);setCorrect(undefined);setConfirmation(undefined);setNotice('')})
 const changeTarget=(key:string,patch:Partial<Target>)=>setTargets(v=>v.map(l=>l.id===key?{...l,...patch}:l))
 const nativeFor=(l:Target)=>natives.find(n=>n.value.id===l.nativeId)
 const eligible=(l:Target)=>l.scope==='page'?deliveries.filter(d=>d.approval?.approvedAt&&d.approval.projectId===l.nativeId&&d.approval.pageId===l.pageId&&d.approval.revision===nativeFor(l)?.value.revision):[]
 const uniqueTargets=new Set(targets.map(l=>[l.nativeId,l.scope,l.pageId,l.layerId,l.blockId,l.field,l.locale,l.frozenReleaseId??''].join(':'))).size===targets.length
 const validTarget=(l:Target)=>{
   const native=nativeFor(l)
   if(native?.kind==='document')return l.scope==='block'&&blockOptions(native.value).some(b=>b.id===l.blockId)
   if(native?.kind!=='project')return false
   const page=native.value.pages.find(p=>p.id===l.pageId)
   return !!page&&(l.scope==='layer'?layerOptions(native.value,l.pageId,l.locale).some(v=>v.id===l.layerId):l.scope==='page'&&l.field!=='text'&&!!copyForSize(page,native.value.format,l.locale)[l.field].trim())
 }
 function create(){
  if(!write||!selected||!validFact(fact)||!targets.length||!uniqueTargets||!targets.every(validTarget)||origin?.campaignId)return
  const source={id:origin?.origin.sourceId??id(),revision:1,facts:[fact]}
  const links=targets.map(({nativeId,...l})=>({...l,factId:fact.id,projectId:nativeId,projectRevision:natives.find(n=>n.value.id===nativeId)!.value.revision}))
  void run(()=>request<RecordValue>(base,{source,targets:links,...(origin?{originDraftSetId:origin.origin.draftSetId}:{})}),r=>{setRecord(r);if(origin)setOrigin({...origin,campaignId:r.source.id,controlledOrigin:r.origin});setCreating(false);setNotice(t('Source saved. Project unchanged.','Source enregistrée. Projet inchangé.'))})
 }
 function saveCorrection(){
  if(!write||!record||!correct||!validFact(correct))return
  const source={...record.source,revision:record.source.revision+1,facts:record.source.facts.map(f=>f.id===correct.id?correct:f)}
  void run(async()=>{
   const saved=await request<RecordValue>(recordPath(source.id)+'/correct',source)
   try{return {record:await request<RecordValue>(recordPath(source.id)),fresh:true}}
   catch{return {record:saved,fresh:false}}
  },r=>{setRecord(r.record);setCorrect(undefined);setConfirmation(undefined);setNotice(r.fresh?t('Source revised. Review the affected fields below.','Source révisée. Vérifiez les champs concernés ci-dessous.'):t('Source revised. Reopen to check current draft actions.','Source révisée. Rouvrez pour vérifier les actions disponibles.'))})
 }
 function changeDraft(link:Link,kind:'apply'|'undo'){
  if(!write||!record||busy)return
  const action=record.actions?.find(a=>a.linkId===link.id)?.[kind]
  if(!action)return
  const path=recordPath(record.source.id)
  const key=JSON.stringify([record.source.id,link.id,kind,action])
  let requestId=requestIds.current.get(key)
  if(!requestId){requestId=id();requestIds.current.set(key,requestId)}
  const payload={requestId,...action,...(kind==='apply'?{linkId:link.id}:{})}
  void run(async()=>{
   const receipt=await request<Receipt>(path+(kind==='apply'?'/apply':'/undo-application'),payload)
   if(receipt.sourceId!==record.source.id||receipt.projectId!==link.projectId||receipt.request.requestId!==requestId||receipt.newRevision!==action.projectRevision+1)throw new SourceError(409)
   // The native save is already committed. A failed refresh must not be
   // described as a failed mutation or silently attempt another write.
   const [fresh,native]=await Promise.allSettled([
    request<RecordValue>(path),
    request<Project>('/api/projects/'+encodeURIComponent(link.projectId))
   ])
   return {receipt,fresh,native}
  },result=>{
   requestIds.current.delete(key);setConfirmation(undefined)
   if(result.fresh.status==='fulfilled')setRecord(result.fresh.value)
   else setRecord(undefined) // Never label the pre-save projection as the current native value.
   if(result.native.status==='fulfilled'&&result.native.value.id===link.projectId&&result.native.value.revision>=result.receipt.newRevision){
    const saved=result.native.value
    setNatives(v=>v.map(n=>n.kind==='project'&&n.value.id===saved.id?{kind:'project',value:saved}:n))
   }else setNatives(v=>v.filter(n=>n.value.id!==link.projectId))
   const revised=result.receipt.newRevision
   setNotice((kind==='apply'?t('Applied to saved draft.','Appliqué au brouillon enregistré.'):t('Correction undone in saved draft.','Correction annulée dans le brouillon enregistré.'))+' '+t('Revision ','Révision ')+revised+'. '+t('Reopen the draft to review this saved version. Open editors were not replaced; nothing was approved or published.','Rouvrez le brouillon pour vérifier cette version enregistrée. Les éditeurs ouverts n’ont pas été remplacés ; rien n’a été validé ni publié.'))
  })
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
   <header className="cs-intro"><Link2 size={22}/><div><strong>{selected?nativeName(selected):t('Saved draft','Brouillon enregistré')}</strong><small>{selected&&t('Saved revision ','Révision enregistrée ')+selected.value.revision+(project?' · '+formatInfo(project.format).slice(0,2).join(' × ')+' px':'')}</small></div></header>
   {brief&&<div className="cs-origin"><small>{t('Reviewed brief','Brief validé')} · {t('Revision ','Révision ')+brief.revision} · {brief.language.toUpperCase()}</small><strong>{brief.title}</strong>{origin?.controlledOrigin&&origin.controlledOrigin.sourceRevision!==brief.revision&&<small>{t('Controlled facts were first linked to reviewed brief revision ','Les faits contrôlés ont été liés à la révision ')+origin.controlledOrigin.sourceRevision}</small>}</div>}
   <p className="cs-notice"><ShieldCheck size={18}/>{record?.actions?.length?t('A source correction is review-only by default. Only an explicit available draft action changes one saved field; nothing is translated, approved or published.','Une correction de source est uniquement soumise à vérification par défaut. Seule une action explicite disponible modifie un champ enregistré ; rien n’est traduit, validé ni publié.'):t('Review only. A source correction does not change the project, translate copy, approve or publish anything.','Vérification uniquement. Une correction de source ne modifie pas le projet, ne traduit pas le texte, ne valide ni ne publie rien.')}</p>
   {error&&<p className="cs-error" role="alert"><AlertCircle size={17}/>{error}</p>}
   {notice&&<p role="status">{notice}</p>}
   {!available&&!error&&<p role="status">{busy?t('Opening saved source…','Ouverture de la source enregistrée…'):t('Unavailable','Indisponible')}</p>}
   {available&&<fieldset disabled={busy}>
    {(creating||record)&&<button className="sb cs-back" type="button" onClick={back}><ArrowLeft size={16}/>{t('All sources','Toutes les sources')}</button>}
    {!creating&&!record&&<>
      <div className="cs-heading"><h3>{t('Linked sources','Sources liées')}</h3>{write&&!origin?.campaignId&&(!documentValue||documentValue.status==='draft')&&<button type="button" className="sb dark" onClick={start}><Plus size={16}/>{t('New source','Nouvelle source')}</button>}</div>
      {origin?.campaignId&&!items.some(v=>v.id===origin.campaignId)&&<button type="button" className="sb dark" onClick={()=>void load(origin.campaignId!)}><Link2 size={16}/>{t('Open shared controlled source','Ouvrir la source contrôlée commune')}</button>}
      {!items.length&&!origin?.campaignId&&<p>{t('No controlled sources linked to this project.','Aucune source contrôlée liée à ce projet.')}</p>}
      <div className="cs-list">{items.map(v=><button type="button" key={v.id} className="sb" onClick={()=>void load(v.id)}><CalendarDays size={17}/><span><strong>{factText(v.fact,fr)}</strong><small>{t('Revision ','Révision ')+v.revision}</small></span><span aria-hidden>›</span></button>)}</div>
      {next&&<button type="button" className="sb" onClick={()=>void run(()=>request<ListPage>(listPath+'/after/'+encodeURIComponent(next)),r=>{setItems([...items,...r.items]);setNext(r.next)})}>{t('Load more','Charger plus')}</button>}
    </>}
    {creating&&write&&selected&&<>
      <h3>{t('1. Author a controlled fact','1. Rédiger un fait contrôlé')}</h3>{editor(fact,setFact,true)}
      <div className="cs-heading"><h3>{t('2. Link saved fields','2. Lier des champs enregistrés')}</h3><button className="sb" type="button" disabled={targets.length>=12} onClick={()=>setTargets([...targets,newTarget()])}><Plus size={16}/>{t('Add field','Ajouter un champ')}</button></div>
      {targets.map((l,index)=>{
       const native=nativeFor(l),visual=native?.kind==='project'?native.value:undefined,doc=native?.kind==='document'?native.value:undefined
       const p=visual?.pages.find(p=>p.id===l.pageId),layers=visual?layerOptions(visual,l.pageId,l.locale):[]
       const text=doc?blockOptions(doc).find(b=>b.id===l.blockId)?.text:l.scope==='layer'?layers.find(v=>v.id===l.layerId)?.[l.locale]:p&&visual&&l.field!=='text'?copyForSize(p,visual.format,l.locale)[l.field]:undefined
       const override=!!(p&&visual&&l.scope==='page'&&l.field!=='text'&&p.copyOverrides?.[visual.format]?.[l.locale]?.[l.field])
       return <div className="cs-target" key={l.id}>
        <div className="cs-heading"><strong>{t('Field ','Champ ')+String(index+1)}</strong><button type="button" className="iconbtn" aria-label={t('Remove field ','Retirer le champ ')+String(index+1)} disabled={targets.length===1} onClick={()=>setTargets(targets.filter(v=>v.id!==l.id))}><Trash2 size={16}/></button></div>
        {natives.length>1&&<label>{t('Saved draft','Brouillon enregistré')}<select aria-label={t('Saved draft','Brouillon enregistré')} value={l.nativeId} onChange={e=>setTargets(v=>v.map(x=>x.id===l.id?newTarget(natives.find(n=>n.value.id===e.target.value),l.id):x))}>{natives.map(n=><option value={n.value.id} key={n.value.id}>{nativeName(n)} · {n.kind==='project'?n.value.contentType??'poster':n.value.kind??'article'}</option>)}</select></label>}
        <div className="cs-fields">
         {visual&&<>
         <label>{t('Page / scene','Page / scène')}<select aria-label={t('Page / scene','Page / scène')} value={l.pageId} onChange={e=>changeTarget(l.id,{pageId:e.target.value,layerId:l.scope==='layer'?layerOptions(visual,e.target.value,l.locale)[0]?.id:undefined,frozenReleaseId:undefined})}>{visual.pages.map((p,i)=><option key={p.id} value={p.id}>{String(i+1)+' · '+(p[l.locale].title||t('Untitled','Sans titre')).slice(0,80)}</option>)}</select></label>
         {(layers.length>0||l.scope==='layer')&&<label>{t('Field type','Type de champ')}<select aria-label={t('Field type','Type de champ')} value={l.scope} onChange={e=>changeTarget(l.id,e.target.value==='layer'?{scope:'layer',field:'text',layerId:layers[0]?.id,frozenReleaseId:undefined}:{scope:'page',field:'title',layerId:undefined})}><option value="page">{t('Page copy','Texte de page')}</option><option value="layer">{t('Independent text layer','Calque de texte indépendant')}</option></select></label>}
         {l.scope==='layer'?<label>{t('Text layer','Calque de texte')}<select aria-label={t('Text layer','Calque de texte')} value={l.layerId??''} onChange={e=>changeTarget(l.id,{layerId:e.target.value})}><option value="" disabled>{t('Choose a saved text layer','Choisir un calque enregistré')}</option>{layers.map((v,i)=><option key={v.id} value={v.id}>{v.name||t('Text layer ','Calque de texte ')+(i+1)} · {v[l.locale]?.slice(0,60)}</option>)}</select></label>:<label>{t('Field','Champ')}<select aria-label={t('Field','Champ')} value={l.field} onChange={e=>changeTarget(l.id,{field:e.target.value as keyof Copy})}>{Object.entries(fields).map(([key,label])=><option key={key} value={key}>{label[Number(fr)]}</option>)}</select></label>}
         <label>{t('Language','Langue')}<select aria-label={t('Language','Langue')} value={l.locale} onChange={e=>changeTarget(l.id,{locale:e.target.value as Locale,layerId:l.scope==='layer'?layerOptions(visual,l.pageId,e.target.value as Locale)[0]?.id:undefined})}><option value="en">English</option><option value="fr">Français</option></select></label>
         </>}
         {doc&&<label>{t('Text block','Bloc de texte')}<select aria-label={t('Text block','Bloc de texte')} value={l.blockId??''} onChange={e=>changeTarget(l.id,{blockId:e.target.value})}><option value="" disabled>{t('Choose a saved text block','Choisir un bloc enregistré')}</option>{blockOptions(doc).map((b,i)=><option key={b.id} value={b.id}>{(i+1)+' · '+b.text.slice(0,80)}</option>)}</select></label>}
        </div>
        <div className="cs-preview"><small>{override?t('Local override · preserved','Adaptation locale · préservée'):t('Saved field · linked for review','Champ enregistré · lié pour vérification')}</small><p>{text||t('Empty field or unavailable','Champ vide ou indisponible')}</p></div>
        {!!eligible(l).length&&<label>{t('Historical reviewed delivery (optional)','Livraison validée historique (facultatif)')}<select aria-label={t('Historical reviewed delivery (optional)','Livraison validée historique (facultatif)')} value={l.frozenReleaseId??''} onChange={e=>changeTarget(l.id,{frozenReleaseId:e.target.value||undefined})}><option value="">{t('Current saved draft','Brouillon enregistré actuel')}</option>{eligible(l).map(d=><option key={d.id} value={d.id}>{d.channel+' · '+d.project+' · '+(d.approval?.approvedAt??'').slice(0,10)}</option>)}</select></label>}
       </div>
      })}
      {!uniqueTargets&&<p role="alert">{t('Each linked field must be distinct.','Chaque champ lié doit être distinct.')}</p>}
      <footer><button className="sb dark" type="button" disabled={!validFact(fact)||!uniqueTargets||!targets.length||!targets.every(validTarget)} onClick={create}>{t('Save source and links','Enregistrer la source et les liens')}</button></footer>
    </>}
    {record&&<>
     <div className="cs-heading"><h3>{t('Source revision ','Révision source ')+record.source.revision}</h3><small>{record.links.length+' '+t('linked fields','champs liés')}</small></div>
     {record.source.facts.map(f=><div className="cs-fact-row" key={f.id}><span>{factText(f,fr)}</span>{write&&<button className="sb" type="button" onClick={()=>setCorrect(f)}>{t('Revise source','Réviser la source')}</button>}</div>)}
     {correct&&write&&<div className="cs-correction">{editor(correct,setCorrect,false)}<footer><button className="sb" type="button" onClick={()=>setCorrect(undefined)}>{t('Cancel','Annuler')}</button><button className="sb dark" type="button" disabled={!validFact(correct)} onClick={saveCorrection}>{t('Save correction','Enregistrer la correction')}</button></footer></div>}
     <h3>{t('Linked saved fields','Champs enregistrés liés')}</h3>
     {record.links.map(l=>{
      const impact=record.impacts.find(v=>v.linkId===l.id)
      const actual=record.fields?.find(v=>v.linkId===l.id)
      const state=actual?.frozenVerified?'frozen':actual?.override?'override':actual&&actual.state!=='current'?'conflict':impact?.state??(!actual&&l.frozenReleaseId?'frozen':!actual&&l.override?'override':undefined)
      const actions=write?record.actions?.find(a=>a.linkId===l.id):undefined
      const applied=record.applications?.find(a=>a.request.linkId===l.id)
      const inverse=applied&&record.undos?.find(a=>a.request.applicationId===applied.request.requestId)
      const savedLabel=applied&&applied.request.sourceRevision===record.source.revision&&actual?.revision===(inverse??applied).newRevision&&actual.value===(inverse??applied).after?(inverse?t('Undone · review required','Annulé · vérification requise'):t('Applied to saved draft','Appliqué au brouillon enregistré')):undefined
      const native=natives.find(n=>n.value.id===l.projectId)
      const visual=native?.kind==='project'?native.value:undefined
      const localPage=visual?.pages.findIndex(p=>p.id===(l.parentPageId??l.unitId))??-1
      const displayPage=localPage>=0?visual?.pages[localPage]:undefined
      const pageName=displayPage&&visual?(copyForSize(displayPage,visual.format,l.locale).title||t('Untitled','Sans titre')):undefined
      const targetName=localPage>=0?(t('Page / scene ','Page / scène ')+(localPage+1)+' · '+pageName):native?.kind==='document'?t('Saved text block','Bloc de texte enregistré'):t('Another linked draft','Autre brouillon lié')
      return <div className="cs-impact" key={l.id} data-state={state??'linked'}>
       <div><strong>{l.scope==='layer'?t('Independent text layer','Calque de texte indépendant'):l.scope==='block'?t('Text block','Bloc de texte'):fields[l.field as keyof Copy]?.[Number(fr)]??l.field} · {l.locale.toUpperCase()}</strong><small>{native?nativeName(native)+' · ':''}{targetName} · {t('Linked revision ','Révision liée ')+l.projectRevision}{l.size?' · '+l.size.width+' × '+l.size.height:''}</small></div>
       <span className="cs-badge">{savedLabel??(state?statuses[state][Number(fr)]:t('Linked · review only','Lié · vérification uniquement'))}</span>
       {actual&&<div className="cs-preview cs-actual"><small>{t('Actual saved field','Champ réellement enregistré')} · {t('Revision ','Révision ')+actual.revision}{actual.locked?' · '+t('Locked','Verrouillé'):actual.state==='stale'?' · '+t('Changed since linking','Modifié depuis la liaison'):''}</small><p>{actual.value??t('Current field unavailable','Champ actuel indisponible')}</p></div>}
       {impact&&<div className="cs-diff"><span><small>{t('Previous fact','Fait précédent')}</small>{impact.before}</span><span><small>{t('Corrected fact','Fait corrigé')}</small>{impact.after}</span>{impact.reapprovalRequired&&<small>{t('Requires a fresh review before any approval.','Une nouvelle vérification est requise avant toute validation.')}</small>}</div>}
       {(actions?.apply||actions?.undo)&&<div className="cs-action">
        {confirmation?.linkId===l.id&&actions[confirmation.kind]?<>
         <p>{confirmation.kind==='apply'?t('Save this field only in the named draft? A new saved revision is created.','Enregistrer uniquement ce champ dans le brouillon nommé ? Une nouvelle révision sera créée.'):t('Restore this exact field to its value before the application? A new saved revision is created.','Rétablir ce champ à sa valeur avant l’application ? Une nouvelle révision sera créée.')}</p>
         <footer><button type="button" className="sb" onClick={()=>setConfirmation(undefined)}>{t('Cancel','Annuler')}</button><button type="button" className="sb dark" onClick={()=>changeDraft(l,confirmation.kind)}>{confirmation.kind==='apply'?t('Confirm apply','Confirmer l’application'):t('Confirm undo','Confirmer l’annulation')}</button></footer>
        </>:<footer>
         {actions.apply&&<button className="sb dark" type="button" onClick={()=>setConfirmation({linkId:l.id,kind:'apply'})}>{t('Apply to this draft only','Appliquer à ce brouillon uniquement')}</button>}
         {actions.undo&&<button className="sb" type="button" onClick={()=>setConfirmation({linkId:l.id,kind:'undo'})}>{t('Undo this application','Annuler cette application')}</button>}
        </footer>}
       </div>}
      </div>
     })}
    </>}
   </fieldset>}
  </section>
 </Dialog>
}
