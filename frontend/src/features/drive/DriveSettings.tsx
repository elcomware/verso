import { useEffect, useState } from 'react'
import { CloudOff, Folder, ShieldCheck, RefreshCw, ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { localNamespace } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { DriveSync } from './DriveSync'
import type { DriveEntry } from './driveDraft'
import type { Summary } from '../projects/model'
import { available, links, syncChange, watch } from './driveSync'
import { syncFolder } from './driveVersions'
import {comparisonPolicy,comparisonPolicyChange,setComparisonPolicy,type ComparisonPolicy} from './driveComparisonPolicy'
import { chooseParent, currentParent, syncParents, syncScope } from './syncLocation'
import './driveSettings.css'

const locationEvents=['storage',syncChange,'studio:drive-folder',comparisonPolicyChange]
export function DriveSettings({fr,save,workspace,projects}:{projects:Summary[];fr:boolean;save:()=>Promise<void>;workspace:string}) {
  const t=(en:string,f:string)=>fr?f:en
  const policy=usePolicy()
  const [details,set]=useState(links)
  const [comparisons,setComparisons]=useState(comparisonPolicy)
  const [change,open]=useState(false)
  const [watchError,setWatchError]=useState(false)
  const [workspaceId]=useState(localNamespace)
  useEffect(()=>{
    const refresh=()=>{set(links());setComparisons(comparisonPolicy())}
    for(const name of locationEvents)window.addEventListener(name,refresh)
    return ()=>{for(const name of locationEvents)window.removeEventListener(name,refresh)}
  },[])
  const scope=syncScope()
  let parent:DriveEntry|undefined
  try{parent=currentParent()}catch{ /* User can explicitly choose the default. */ }
  const visible=details.filter(row=>available(row.id))
  const watched=visible.filter(row=>row.auto)
  const linked=visible.flatMap(row=>{
    const project=projects.find(item=>item.id===row.id)
    return project?[{...row,project}]:[]
  })
  const recent=visible.flatMap(row=>{
    const project=projects.find(item=>item.id===row.id)
    if(!project||!row.syncedAt||!Number.isSafeInteger(row.syncedAt)||!row.direction)return []
    return [{...row,project,time:row.syncedAt}]
  }).sort((a,b)=>b.time-a.time).slice(0,3)
  function updateWatch(id:string,enabled:boolean){
    setWatchError(false)
    if(!scope||scope!==syncScope()||!policy.can('projects.write')||!policy.requireAccess('sync.google')||!available(id))return
    const current=links().find(row=>row.id===id)
    // Do not dismiss an outstanding comparison by changing its watch setting.
    if(!current||current.changed)return
    try{watch(id,enabled)}catch{setWatchError(true)}
  }
  function updateComparison(patch:Partial<ComparisonPolicy>){
    setWatchError(false)
    if(!scope||scope!==syncScope()||workspaceId!==localNamespace()||!policy.can('projects.write')||!policy.requireAccess('sync.google'))return
    try{setComparisonPolicy(workspaceId,{...comparisonPolicy(),...patch})}catch{setWatchError(true)}
  }
  if(!policy.can('projects.write'))return null
  return <>
    <h3>{t('Sync preferences','Préférences de synchronisation')}</h3>
    <section className="ds-pref ds-sync-preferences">
      <div><Folder size={18}/><span><b>{t('Drive folder','Dossier Drive')}</b>
        <small>{scope?[workspace,parent?.name,syncFolder].filter(Boolean).join(' / '):
          t('Select a folder before syncing.','Choisissez un dossier avant la synchronisation.')}</small></span>
        <button className="sb" type="button" onClick={()=>open(true)}>{t('Change folder','Changer de dossier')}</button></div>
      <div><RefreshCw size={18}/><span><b>{t('Automatic comparisons','Comparaisons automatiques')}</b>
        <small>{t('Selected watches only; no automatic draft transfers.','Projets suivis uniquement, sans transfert automatique.')}</small></span>
        <strong>{watched.length} {t('watched','suivis')}</strong>
        <button type="button" className="bh-switch" role="switch" aria-label={t('Automatic comparisons','Comparaisons automatiques')} aria-checked={comparisons.enabled} disabled={!scope}
          onClick={()=>updateComparison({enabled:!comparisons.enabled})}/></div>
      <div><CloudOff size={18}/><span><b>{t('Network for automatic comparisons','Réseau des comparaisons automatiques')}</b>
        <small>{t('Device-reported network only. Manual sync is unchanged.','Réseau signalé par l’appareil. Synchronisation manuelle inchangée.')}</small></span>
        <select aria-label={t('Automatic comparison network','Réseau des comparaisons automatiques')} disabled={!scope||!comparisons.enabled} value={comparisons.network}
          onChange={e=>updateComparison({network:e.target.value==='any'?'any':'conserve'})}>
          <option value="conserve">{t('Avoid data-saving/mobile','Éviter réseau réduit/mobile')}</option><option value="any">{t('Any connection','Toute connexion')}</option>
        </select></div>
      <div><ShieldCheck size={18}/><span><b>{t('Included media','Médias inclus')}</b>
        <small>{t('Original media and edits travel with the selected draft. Check folder access before sending.',
          'Les médias originaux et modifications accompagnent le projet choisi. Vérifiez les accès avant l’envoi.')}</small></span>
        <strong>{t('Included','Inclus')}</strong></div>
    </section>
    {linked.length>0&&<>
      <h3>{t('Draft watches','Suivi des projets')}</h3>
      <section className="ds-pref ds-watch-list" aria-label={t('Draft watches','Suivi des projets')}>
        {linked.map(row=><div key={row.id}>
          <span><b>{row.project.name}</b><small>{row.changed?t('Compare changes before changing the watch.','Comparez les modifications avant de modifier le suivi.'):
            row.auto?t('Checks while Verso is open','Vérification lorsque Verso est ouvert'):t('Manual comparison only','Comparaison manuelle uniquement')}</small></span>
          <button type="button" role="switch" className="bh-switch" aria-label={t('Watch ','Suivre ')+row.project.name}
            aria-checked={!!row.auto} disabled={!!row.changed} onClick={()=>updateWatch(row.id,!row.auto)}/>
        </div>)}
      </section>
      {watchError&&<p role="alert">{t('Could not save comparison settings on the device.','Impossible d’enregistrer les réglages sur cet appareil.')}</p>}
    </>}
    <h3>{t('Sync projects','Synchroniser les projets')}</h3>
    {scope&&<DriveSync key={scope} fr={fr} save={save}/>}
    {recent.length>0&&<>
      <h3>{t('Recent activity','Activité récente')}</h3>
      <section className="ds-pref ds-recent-list" aria-label={t('Recent activity','Activité récente')}>
        {recent.map(row=><div key={row.id}>
          {row.direction==='sent'?<ArrowUpRight size={17} aria-hidden/>:<ArrowDownLeft size={17} aria-hidden/>}
          <span><b>{row.project.name}</b>
            <small>{row.direction==='sent'?t('Sent to Drive','Envoyé à Drive'):t('Received from Drive','Reçu de Drive')} ·
              {' '}{new Date(row.time).toLocaleString(fr?'fr':'en')}</small></span>
          {row.changed?<strong>{t('Review changes','Vérifier les modifications')}</strong>:<small>{t('Recorded transfer','Transfert enregistré')}</small>}
        </div>)}
      </section>
    </>}
    {change&&<ChooseFolder fr={fr} workspaceId={workspaceId} current={parent} close={()=>open(false)}/>}
  </>
}

function ChooseFolder({fr,workspaceId,current,close}:{
  fr:boolean;workspaceId:string;current?:DriveEntry;close:()=>void
}) {
  const t=(en:string,f:string)=>fr?f:en
  const rights=usePolicy()
  const [rows,list]=useState<DriveEntry[]>()
  const [id,select]=useState(current?.id??'')
  const [error,fail]=useState(false)
  const [busy,wait]=useState(false)
  useEffect(()=>{
    let live=true
    syncParents(workspaceId).then(items=>{if(live)list(items)}).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[workspaceId])
  const folder=rows?.find(row=>row.id===id)
  const valid=!id||!!folder
  const dismiss=()=>{if(!busy)close()}
  async function apply(){
    if(busy||!rows||!valid||!rights.can('projects.write')||!rights.requireAccess('sync.google'))return
    wait(true)
    try{await chooseParent(workspaceId,folder);close()}
    catch{fail(true);wait(false)}
  }
  return <Dialog title={t('Change Drive folder','Changer de dossier Drive')} width={500} close={dismiss}
    onEscape={dismiss} closeLabel={t('Close','Fermer')}>
    <div className="ds-question">
      <label>{t('Folder for synced drafts','Dossier des projets synchronisés')}
        <select value={id} disabled={!rows||busy} onChange={e=>select(e.target.value)}>
          <option value="">{t('Workspace folder','Dossier de l’espace')}</option>
          {!valid&&<option value={id} disabled>{t('Folder unavailable','Dossier indisponible')}</option>}
          {rows?.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </label>
      <p>{t('Future comparisons on this device use “Synced drafts” inside this folder. Existing files and automatic backups stay where they are.',
        'Les prochaines comparaisons utiliseront « Synced drafts » dans ce dossier. Les fichiers et sauvegardes actuels restent en place.')}</p>
      {error&&<p role="alert">{t('Check folder access and reopen this dialog.','Vérifiez les accès et rouvrez cette fenêtre.')}</p>}
      <footer><button className="sb" type="button" disabled={busy} onClick={dismiss}>{t('Cancel','Annuler')}</button>
        <button className="sb dark" type="button" disabled={!rows||!valid||busy} onClick={apply}>{t('Use folder','Utiliser le dossier')}</button></footer>
    </div>
  </Dialog>
}

export function DriveDisconnect({fr,cancel,confirm,label}:{fr:boolean;cancel:()=>void;confirm:()=>void;label:string}){
  const t=(en:string,f:string)=>fr?f:en
  return <Dialog title={t('Disconnect Google Drive?','Déconnecter Google Drive ?')} width={490} close={cancel} closeLabel={t('Close','Fermer')}>
    <div className="ds-question">
      <p>{t('Sync and automatic Drive backups will stop. Unsynced edits stay on this device until you reconnect and send them.',
        'La synchronisation et les sauvegardes Drive s’arrêtent. Les modifications restent ici jusqu’à la reconnexion et à leur envoi.')}</p>
      <p><ShieldCheck size={17}/>{t('Local files and existing copies in Drive are kept.','Vos fichiers locaux et les copies sur Drive sont conservés.')}</p>
      <footer><button className="sb" type="button" onClick={cancel}>{t('Cancel','Annuler')}</button>
        <button className="sb dark" type="button" onClick={confirm}><CloudOff size={16}/>{label}</button></footer>
    </div>
  </Dialog>
}
