import { useEffect, useState } from 'react'
import { Bell, CalendarClock } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import { Preview } from '../rendering/Preview'
import { jpeg } from '../export/export'
import { request } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { copyForSize } from '../projects/copyVariants'
import { editorialNotice } from '../catalog/EditorialData'
import { accountList } from './ConnectedAccounts'
import { type Destination, destinationsFor, releaseOptions } from './releaseOptions'
import { expandSchedule, initialRule, wallInZone } from './socialSchedule'
import { issue, zones } from './ScheduleTools'
import Planner from './Planner'
import './releaseSetup.css'

type Props={
  fr:boolean; zone:string; projects:Summary[]; workspace:string; day?:string
  allowAutomatic:boolean; close:()=>void
  recovery?:import('./DeliveryApproval').ApprovalSource
  recoveryStatus?:'held'|'failed'
}

function initialTime(day:string|undefined,zone:string,preferred:string){
  const now=wallInZone(new Date(),zone)
  const pick=day&&day>now.slice(0,10)?day:now.slice(0,10)
  if(pick+'T'+preferred>now)return pick+'T'+preferred
  // Add a calendar day, not 24 elapsed hours in the chosen time zone.
  const date=new Date(pick+'T12:00Z')
  date.setUTCDate(date.getUTCDate()+1)
  return date.toISOString().slice(0,10)+'T'+preferred
}

export function ReleaseSetup({fr,zone,projects,workspace,day,allowAutomatic,close,recovery,recoveryStatus}:Props) {
  const rights=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [previous]=useState(releaseOptions)
  const [project,choose]=useState(recovery?.projectId??projects[0]?.id)
  const [doc,load]=useState<Project>()
  const [sourceError,unavailable]=useState(false)
  const [page,index]=useState(0)
  const [channel,select]=useState(recovery?'':previous?.channel||'')
  const [choices,set]=useState<Destination[]>()
  const [automatic,prefer]=useState(!recovery&&!!previous?.automatic)
  const [target,setTarget]=useState(zone)
  const [time,change]=useState(()=>initialTime(day,zone,previous?.time||'10:30'))
  const [ready,show]=useState(false)
  const [retry,reload]=useState(0)
  const [fold,chooseFold]=useState<typeof initialRule.fold>('')
  const available=choices?.filter(c=>rights.enabled('network.'+(c.network||c.id)))??[]
  const destination=available.find(c=>c.id===channel)
  const auto=!!(allowAutomatic&&destination?.connected&&destination.account)
  const reminder=rights.enabled('publish.manual')&&!(destination?.network&&destination.connected)
  const useAuto=auto&&(automatic||!reminder)
  const check=expandSchedule(time,target,initialRule)
  const result=check.error==='fold'&&fold?expandSchedule(time,target,{...initialRule,fold}):check
  const selected=doc?.id===project&&projects.some(row=>row.id===project)?doc.pages[page]:undefined
  useEffect(()=>{
    let live=true
    load(undefined)
    unavailable(false)
    request<Project>('/'+encodeURIComponent(project)).then(doc=>{
      if(!live)return
      if(doc.id!==project||!doc.pages.length||doc.contentType==='video')throw Error()
      if(recovery)index(doc.pages.findIndex(p=>p.id===recovery.pageId))
      load(doc)
    }).catch(()=>{if(live)unavailable(true)})
    return ()=>{live=false}
  },[project,retry,recovery])
  useEffect(()=>{
    let live=true
    accountList().then(({channels,targets})=>{if(live)set(destinationsFor(channels,targets))})
      .catch(()=>{if(live)set([])})
    return ()=>{live=false}
  },[retry])
  if(ready&&selected&&doc&&destination) {
    const copy=copyForSize(selected,doc.format,doc.locale)
    const draft={channel,zone:target,time,automatic:useAuto,fold,reviewAgain:!!recovery,
      checkSource:async()=>{
        const latest=await request<Project>('/'+encodeURIComponent(project))
        return latest.id===doc.id&&latest.revision===doc.revision&&latest.pages[page]?.id===selected.id
      }}
    return <Planner draft={draft} preferredNetwork={destination.network||destination.id} close={close}
      previewAuthor={workspace} previewAvatar={selected.brand?.logo}
      saveSource={async()=>({projectId:doc.id,pageId:selected.id,revision:doc.revision})}
      locale={fr?'fr':'en'} allowAutomatic={allowAutomatic} name={doc.name} editorialNote={editorialNotice(selected,doc.locale)}
      caption={copy.caption} channelCaptions={selected.channelCaptions?.[doc.locale]} alt={copy.alt}
      image={()=>jpeg(doc,page,rights.plan)}/>
  }
  const changeTime=(next:string)=>{change(next);chooseFold('')}
  return <Dialog title={t('Schedule a post','Planifier une publication')} width={542}
    closeLabel={t('Close','Fermer')} close={close}>
    <div className="ag-setup">
      {recovery&&<p>{recoveryStatus==='failed'?t('The previous release remains failed. Choose a destination and request a new approval. Nothing is retried automatically.',
        'L’envoi précédent reste en échec. Choisissez une destination et demandez une nouvelle validation. Aucun nouvel envoi automatique.'):
        t('The previous release stays on hold. Choose the destination and request approval for this revision.',
        'L’envoi initial reste suspendu. Choisissez la destination et demandez la validation de cette révision.')}</p>}
      <div className="ag-source">
        {selected&&doc?<Preview p={selected} format={doc.format} lang={doc.locale} still/>:<span/>}
        <label>{t('Saved project','Projet enregistré')}
          <select aria-label={t('Saved project','Projet enregistré')} value={project} disabled={!!recovery} onChange={e=>{choose(e.target.value);index(0)}}>
            {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {doc&&(doc.pages.length>1||page<0)&&<label>Page
          <select aria-label="Page" value={page} onChange={e=>index(Number(e.target.value))}>
            {page<0&&<option value="-1">{t('Choose replacement page','Choisissez une autre page')}</option>}
            {doc.pages.map((row,i)=><option key={row.id} value={i}>{i+1} / {doc.pages.length}</option>)}
          </select>
        </label>}
      </div>
      <label>{t('Publish to','Publier sur')}
        <select aria-label={t('Publish to','Publier sur')} value={destination?channel:''}
          onChange={e=>{select(e.target.value);prefer(false)}}>
          <option value="">{t('Choose a channel','Choisissez un réseau')}</option>
          {available.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <div className="ag-duo">
        <label>Date
          <input type="date" value={time.split('T')[0]} onChange={e=>changeTime(e.target.value+'T'+time.split('T')[1])}/>
        </label>
        <label>{t('Time','Heure')}
          <input type="time" value={time.split('T')[1]} onChange={e=>changeTime(time.split('T')[0]+'T'+e.target.value)}/>
        </label>
      </div>
      <label>{t('Time zone','Fuseau horaire')}
        <select aria-label={t('Time zone','Fuseau horaire')} value={target} onChange={e=>{setTarget(e.target.value);chooseFold('')}}>
          {[...new Set([target,...zones])].map(z=><option key={z}>{z}</option>)}
        </select>
      </label>
      {check.error==='fold'&&<select aria-label={t('Clock change','Changement d’heure')} value={fold}
        onChange={e=>chooseFold(e.target.value as typeof fold)}>
        <option value="">{t('Select occurrence','Choisir une occurrence')}</option>
        <option value="earlier">{t('First occurrence','Première occurrence')}</option>
        <option value="later">{t('Second occurrence','Deuxième occurrence')}</option>
      </select>}
      {result.error&&<small role="alert">{issue(result,fr)}</small>}
      <div className="ag-duo">
        <button className="ag-method" disabled={!auto} onClick={()=>prefer(true)} aria-pressed={useAuto}>
          <CalendarClock size={16}/>{t('Automatic','Automatique')}
          <small>{auto?t('Approve in the next step.','Autorisez à l’étape suivante.'):
            t('Requires a connected account and plan access.','Compte associé et forfait compatible requis.')}</small>
        </button>
        <button className="ag-method" disabled={!reminder} onClick={()=>prefer(false)} aria-pressed={reminder&&!useAuto}>
          <Bell size={16}/>{t('Reminder','Rappel')}
          <small>{reminder?t('Publish yourself in the social app.','Publiez vous-même sur le réseau.'):
            t('Choose a manual profile.','Choisissez un profil manuel.')}</small>
        </button>
      </div>
      {(sourceError||(choices&&!choices.length))&&<p role="alert">
        {t('Unable to load project or channels.','Projet ou réseaux indisponibles.')}
        <button className="sb" onClick={()=>reload(retry+1)}>{t('Retry','Réessayer')}</button>
      </p>}
      <small>{t('Review one image and caption before scheduling.','Vérifiez l’image et la légende avant de planifier.')}</small>
      <footer>
        <button className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
        <button className="sb dark" disabled={!selected||!destination||!!result.error||(!useAuto&&!reminder)}
          onClick={()=>show(true)}>{t('Review post','Vérifier la publication')}</button>
      </footer>
    </div>
  </Dialog>
}
