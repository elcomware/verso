import { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarCheck, CircleCheck, Clock3, ListFilter, Plus, ShieldCheck } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Network } from '../../ui/UI'
import { accountList, ConnectedAccounts } from './ConnectedAccounts'
import { ConnectChannel } from './ConnectChannel'
import { queueRequest } from './queueRequest'
import { phase, type Job } from './agendaModel'
import './channelCenter.css'

type Props={fr:boolean;workspace:string;planner:()=>void}
type Accounts=Awaited<ReturnType<typeof accountList>>
type Entry={id:string;channel:string;account:string;detail:string;upcoming?:number;automatic:boolean;existing:boolean;connected?:boolean;expiresAt?:string}

function configured({channels,targets}:Accounts,jobs:Job[]|undefined){
  const counts=new Map<string,number>()
  for(const job of jobs||[]){
    if(phase(job)!=='scheduled')continue
    const key=job.target?.id||job.channel+'|'+(job.account||'')
    counts.set(key,(counts.get(key)||0)+1)
  }
  const total=(key:string)=>jobs?(counts.get(key)||0):undefined
  const entries:Entry[]=[]
  for(const c of channels){
    for(const a of c.accounts||[]){
      const id=c.id+'|'+a.account
      entries.push({id,channel:c.id,account:a.account,detail:c.name+' · '+a.role,automatic:true,existing:true,connected:c.connected&&Date.parse(a.expiresAt)>Date.now(),expiresAt:a.expiresAt,upcoming:total(id)})
    }
    for(const profile of targets.filter(p=>p.channel===c.id)){
      entries.push({id:profile.id,channel:c.id,account:profile.name,detail:c.name+' · '+profile.handle,
        automatic:false,existing:true,upcoming:total(profile.id)})
    }
    const id=c.id+'|'
    entries.push({id,channel:c.id,account:c.name,detail:'',automatic:false,existing:false,upcoming:total(id)})
  }
  return entries.sort((a,b)=>Number(b.existing)-Number(a.existing)||
    (b.upcoming||0)-(a.upcoming||0)||a.account.localeCompare(b.account))
}

export function ChannelCenter({fr,workspace,planner}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const {can,enabled}=usePolicy()
  const manage=can('channels.manage')
  const [accounts,load]=useState<Accounts>()
  const [jobs,setJobs]=useState<Job[]>()
  const [verified,say]=useState<{channel:string;subject:string}>()
  const [error,fail]=useState(false)
  const [epoch,reload]=useState(0)
  const [filter,select]=useState('')
  const [network,open]=useState('')
  const [connect,start]=useState<string>()
  useEffect(()=>{
    let live=true
    Promise.all([accountList(),queueRequest<Job[]>('/api/deliveries').catch(()=>undefined)]).then(([result,queue])=>{
      if(!live)return
      load(result);setJobs(queue);fail(false)
    }).catch(()=>{if(live){load(undefined);setJobs(undefined);fail(true)}})
    const refresh=()=>reload(n=>n+1)
    window.addEventListener('studio:queuechange',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{
      live=false;window.removeEventListener('studio:queuechange',refresh)
      window.removeEventListener('focus',refresh)
    }
  },[epoch,workspace])
  const refresh=(name?:string,subject?:string)=>{
    start(undefined);open('');reload(n=>n+1)
    if(name&&subject)say({channel:name,subject})
  }
  const granted=verified&&accounts?.channels.find(c=>c.id===verified.channel&&
    c.accounts?.some(a=>a.subject===verified.subject&&Date.parse(a.expiresAt)>Date.now()))
  const entries=accounts?configured(accounts,jobs):[]
  const visible=entries.filter(v=>filter?v.channel===filter:v.existing||v.upcoming)
  const rows=visible.length||filter?visible:entries
  const title=t('Connected accounts','Comptes associés')
  return <section className="channel-center">
    <header>
      <div><h1>{title}</h1><p>{t('Manage the channels used by ','Gérez les réseaux utilisés par ')}{workspace}.</p></div>
      {manage&&<button className="sb dark" disabled={!accounts} onClick={()=>start('')}>
        <Plus size={16}/>{t('Connect account','Associer un compte')}
      </button>}
    </header>
    {verified&&accounts&&<p role="status">{granted?<><CircleCheck size={15}/>{granted.name+' · '+t('Connection verified','Connexion vérifiée')}</>:
      t('This account no longer has active access.','L’accès de ce compte n’est plus actif.')}</p>}
    {error?<p role="alert">{t('Could not load accounts.','Impossible de charger les comptes.')}
      <button className="sb" onClick={()=>reload(epoch+1)}>{t('Retry','Réessayer')}</button></p>:
      !accounts?<progress/>:<>
      <header><h2>{t('Publishing channels','Réseaux de publication')}</h2>
        <label><ListFilter size={15}/><select value={filter} aria-label={t('Channel','Réseau')} onChange={e=>select(e.target.value)}>
          <option value="">{t('All channels','Tous les réseaux')}</option>
          {accounts.channels.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
      </header>
      <div className="cc-list">
        <div className="cc-row cc-top"><span>{t('Account','Compte')}</span><span>{t('Connection','Connexion')}</span>
          <span>{t('Delivery','Envoi')}</span><span>{t('Upcoming','À venir')}</span></div>
        {rows.map(row=>{
          const available=enabled('network.'+row.channel)
          const active=row.automatic&&row.connected&&available&&enabled('publish.automatic','Ultimate')
          const expired=row.automatic&&!!row.expiresAt&&Number.isFinite(Date.parse(row.expiresAt))&&Date.parse(row.expiresAt)<=Date.now()
          const connection=row.automatic?(row.connected?t('Connected','Connecté'):expired?t('Expired','Expiré'):t('Access unavailable','Accès indisponible')):row.existing?t('Manual','Manuel'):t('Not connected','Non connecté')
          const action=!row.existing&&manage&&available?t('Connect','Associer'):manage?t('Manage','Gérer'):t('Details','Détails')
          return <div key={row.id} className="cc-row">
            <div><Network id={row.channel} size={31} member={row.existing} decorative/><span><strong>{row.account}</strong>
              <small>{row.detail||t('No saved profile','Aucun profil enregistré')}</small></span>
            </div>
            <span className="cc-connection"><span className="cc-tag" data-auto={!!row.connected} data-expired={expired}>
              {connection}
            </span>{row.automatic&&row.expiresAt&&Number.isFinite(Date.parse(row.expiresAt))&&<small>
              <Clock3 size={12}/>{expired?t('Expired','Expiré'):t('Access until','Accès jusqu’au')} <time dateTime={row.expiresAt}>{new Date(row.expiresAt).toLocaleDateString(fr?'fr':'en')}</time>
            </small>}</span>
            <span className="cc-delivery">{!available?t('Plan required','Offre requise'):active?t('Automatic','Automatique'):
              row.automatic?t('Access restricted','Accès limité'):t('Reminder','Rappel')}</span>
            <span>{row.upcoming===undefined?'—':row.upcoming+' '+(row.upcoming===1?t('post','publication'):t('posts','publications'))}</span>
            <button className="sb" aria-label={action+' · '+row.account} onClick={()=>
              !row.existing&&manage&&available?start(row.channel):open(row.channel)}>{action}</button>
          </div>
        })}
      </div>
      {jobs===undefined&&<p role="status">{t('Schedule counts are unavailable.','Les totaux sont indisponibles.')}</p>}
      <h2>{t('Workspace settings','Paramètres de l’espace')}</h2>
      <div className="cc-list">
        <div className="cc-summary"><ShieldCheck/><span><strong>{t('Your publishing permissions','Vos autorisations de publication')}</strong>
          <small>{[can('jobs.write')?t('Schedule','Planifier'):'',can('jobs.approve')?t('Approve','Valider'):'',
            can('jobs.publish')?t('Publish','Publier'):'',manage?t('Manage accounts','Gérer les comptes'):''].filter(Boolean).join(' · ')||
            t('Read only','Lecture seule')}</small></span>
          <button className="sb" onClick={()=>open(filter||accounts.channels[0].id)}>{t('View accounts','Voir les comptes')}</button>
        </div>
        <div className="cc-summary"><CalendarCheck/><span><strong>{t('Publishing schedule','Calendrier de publication')}</strong>
          <small>{t('Review upcoming posts and reminders.','Vérifiez les publications à venir et les rappels.')}</small></span>
          <button className="sb" onClick={planner}>{t('Open planner','Ouvrir le planning')}<ArrowUpRight size={14}/></button>
        </div>
      </div>
      {network&&<ConnectedAccounts {...{fr,workspace}} initialChannel={network} close={refresh}/>}
      {connect!==undefined&&manage&&<ConnectChannel {...{fr,workspace}} channels={accounts.channels} initial={connect} close={refresh}/>}
    </>}
  </section>
}
