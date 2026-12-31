import { ConnectChannel } from './ConnectChannel'
import { useState } from 'react'
import { CalendarPlus, Clock3, Plus } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Dialog, Network } from '../../ui/UI'
import { agendaMessages } from './agendaMessages'
import { ConnectedAccounts, type SocialNetwork } from './ConnectedAccounts'
import { zones } from './ScheduleTools'
import { type ReleaseOptions, releaseOptions, saveReleaseOptions } from './releaseOptions'
import './releaseSetup.css'

type Props={
  fr:boolean; zone:string; workspace:string; channels:SocialNetwork[]
  allowAutomatic:boolean; refresh:()=>void; close:()=>void; save:(zone:string)=>void; schedule:()=>void
}

function Networks({channels,fr}:{channels:SocialNetwork[];fr:boolean}){
  const {t}=agendaMessages(fr?'fr':'en')
  return channels.length?<ul className="ag-networks">
    {channels.map(row=><li key={row.id}>
      <Network id={row.id} decorative/>
      <span className="ag-network-name">{row.name}{row.connected&&<small>{row.account||row.accounts?.map(a=>a.account).join(' · ')}</small>}</span>
      <small data-connected={row.connected}>{row.connected?t('connected'):t('manualHandoff')}</small>
    </li>)}
  </ul>:<p role="status">{t('noDetails')}</p>
}

export function ReleaseSettings({fr,zone,workspace,channels,allowAutomatic,refresh,close,save,schedule}:Props){
  const rights=usePolicy()
  const {t}=agendaMessages(fr?'fr':'en')
  const say=(en:string,french:string)=>fr?french:en
  const [view,show]=useState<'settings'|'accounts'|'manage'>('settings')
  const [error,fail]=useState(false)
  const enabled=channels.filter(c=>rights.enabled('network.'+c.id))
  const [draft,set]=useState<ReleaseOptions>(()=>{
    const old=releaseOptions()
    const channel=enabled.find(c=>c.id===old?.channel)
    return {zone,time:old?.time||'10:30',channel:channel?.id||'',
      automatic:!!(old?.automatic&&allowAutomatic&&channel?.connected)}
  })
  const auto=allowAutomatic&&enabled.some(c=>c.connected&&c.id===draft.channel)
  const commit=(start:boolean)=>{
    if(!saveReleaseOptions({...draft,automatic:draft.automatic&&auto})){fail(true);return}
    save(draft.zone)
    if(start)schedule()
  }
  if(view==='manage'&&rights.can('channels.manage'))return <ConnectChannel {...{fr,workspace,channels}} close={()=>{
    show('accounts');refresh()
  }}/>
  if(view==='manage')return <ConnectedAccounts fr={fr} workspace={workspace} close={()=>{
    show('accounts')
    refresh()
  }}/>
  if(view==='accounts')return <Dialog title={t('connectedAccounts')} width={504} closeLabel={t('close')} close={()=>show('settings')}>
    <div className="ag-setup">
      <strong>{workspace}</strong>
      <Networks {...{fr,channels}}/>
      <p>{say('Only connected accounts can post automatically. You can prepare reminders for other channels.',
        'Seuls les comptes associés permettent l’envoi automatique. Des rappels restent possibles pour les autres réseaux.')}</p>
      <footer>
        <button className="sb" onClick={()=>show('settings')}>{t('back')}</button>
        <button className="sb dark" onClick={()=>show('manage')}><Plus size={15}/>
          {rights.can('channels.manage')?say('Connect account','Associer un compte'):say('View accounts','Voir les comptes')}
        </button>
      </footer>
    </div>
  </Dialog>
  return <Dialog title={t('settings')} width={540} closeLabel={t('close')} close={close}>
    <div className="ag-setup">
      <label>{say('Display times in','Afficher les heures dans')}
        <select value={draft.zone} onChange={e=>set({...draft,zone:e.target.value})} aria-label={t('zone')}>
          {[...new Set([draft.zone,...zones])].map(z=><option key={z}>{z}</option>)}
        </select>
      </label>
      <div className="ag-duo">
        <label>{say('Default channel','Réseau par défaut')}
          <select aria-label={say('Default channel','Réseau par défaut')} value={draft.channel}
            onChange={e=>set({...draft,channel:e.target.value,automatic:false})}>
            <option value="">{say('Choose each time','Choisir à chaque fois')}</option>
            {enabled.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>{say('Default time','Heure par défaut')}
          <input type="time" value={draft.time} onChange={e=>set({...draft,time:e.target.value})}/>
        </label>
      </div>
      <label className="ag-check">
        <input type="checkbox" disabled={!auto} checked={auto&&draft.automatic}
          onChange={e=>set({...draft,automatic:e.target.checked})}/>
        {say('Prefer automatic posting. Each post still requires approval.',
          'Privilégier l’envoi automatique. Chaque publication doit être autorisée.')}
      </label>
      <Networks {...{fr,channels}}/>
      <p><Clock3 size={15}/>{t(auto?'keepRunning':'remindersOnly')}</p>
      {error&&<p role="alert">{say('Settings could not be saved on this device.','Enregistrement impossible sur cet appareil.')}</p>}
      <footer>
        <button className="sb" onClick={()=>show('accounts')}>{t('connectedAccounts')}</button>
        <button className="sb" disabled={!draft.time} onClick={()=>commit(false)}>{say('Save','Enregistrer')}</button>
        <button className="sb dark" disabled={!draft.time} onClick={()=>commit(true)}>
          <CalendarPlus size={15}/>{t('schedule')}
        </button>
      </footer>
    </div>
  </Dialog>
}
