import { useEffect, useState } from 'react'
import { Download, FileClock, FolderOpen, History, RotateCcw, ShieldCheck } from 'lucide-react'
import { saveBlob } from '../../adapters/files'
import { desktop, localNamespace, organisationZone, studioFetch } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { projectExtension,workspaceExtension } from '../../ports/nativeFiles'
import { changed, historyEntries, readSchedule, setSchedule, type Entry, type Schedule } from './backupStore'
import { allowed, backUp, canRestore, readBackup, recover, recoveryInventory, saveRecoveryArchive } from './workspaceBackup'
import { formatSize } from './deviceUsage'
import { backupFilename, inventoryLimit, inventoryBytes } from './backupInventory'
import { DeviceRow } from './DeviceRow'
import {defaultBackupCalendar,nextBackupAt,validBackupCalendar,type BackupCalendar} from './backupCalendar'
import {WorkspaceRestore} from './WorkspaceRestore'
import {archiveLimit,workspaceArchives,readWorkspaceArchive,type WorkspaceArchive} from './workspaceArchiveStore'
import {localSnapshotScope,type SnapshotIndex} from './workspaceSnapshot'
import './deviceStorage.css'
import './backupHistory.css'

type Props={fr:boolean;save:()=>Promise<void>}
export function BackupHistory(props:Props){
  const workspace=localNamespace()
  return <ScopedBackupHistory key={workspace} workspace={workspace} {...props}/>
}
function ScopedBackupHistory({fr,save,workspace}:Props&{workspace:string}){
  const t=(en:string,french:string)=>fr?french:en
  const rights=usePolicy()
  const read=allowed(rights)
  const canSnapshot=read&&!rights.signedIn&&localSnapshotScope(workspace)&&rights.can('projects.write')&&rights.can('assets.write')
  const [schedule,update]=useState<Schedule>()
  const [history,list]=useState<Entry[]>([])
  const [archives,setArchives]=useState<WorkspaceArchive[]>([])
  const rows=read?history.filter(e=>e.kind==='visual'||rights.enabled(e.kind==='book'?'books':'articles')):[]
  const [status,note]=useState('')
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const [selected,choose]=useState<Entry>()
  const [name,rename]=useState('')
  const [folder,browse]=useState(false)
  const [restorable,setRestorable]=useState(false)
  const [restoreWorkspace,showRestore]=useState(false)
  useEffect(()=>{let live=true;setRestorable(false);if(canSnapshot)studioFetch('/api/billing',{cache:'no-store'}).then(r=>{if(live)setRestorable(r.ok&&r.headers.get('X-Studio-Local-Restore')==='available')}).catch(()=>{});return()=>{live=false}},[workspace,canSnapshot])
  const [prepared,prepare]=useState<{file:Blob;index:SnapshotIndex}>()
  const [inventoryKeys,selectInventory]=useState<string[]>([])
  const inventoryRows=rows.filter(row=>inventoryKeys.includes(row.key))
  const inventorySize=inventoryRows.reduce((total,row)=>total+row.size,0)
  const validInventory=inventoryRows.length>0&&inventoryRows.length===inventoryKeys.length&&inventoryRows.length<=inventoryLimit&&inventorySize<=inventoryBytes
  const [historyProject,filterHistory]=useState('')
  const writable=selected&&canRestore(selected.kind,rights)
  const begin=useOperation(workspace,read,rights.plan,rights.matrix,JSON.stringify(rights.licences),
    rights.can('projects.write'),rights.can('articles.write'),rights.can('jobs.write'),rights.can('assets.write'),rights.signedIn)
  const unavailable=t('Backup storage unavailable. Check device storage and reopen Settings.',
    'Stockage indisponible. Vérifiez l’espace libre et rouvrez les paramètres.')
  const date=(ms:number,zone?:string)=>new Date(ms).toLocaleString(fr?'fr-FR':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:zone})
  const deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
  const preferredZone=organisationZone()||deviceZone
  const defaultCalendar=()=>{try{return defaultBackupCalendar(preferredZone)}catch{return defaultBackupCalendar(deviceZone)}}
  const calendar= schedule?.calendar??defaultCalendar()
  const zoneOptions=[...new Set([calendar.zone,deviceZone,'UTC','Africa/Lome',...(Intl.supportedValuesOf?.('timeZone')??[])])].sort()
  const source=(r:Entry)=>r.automatic?t('Automatic','Automatique'):t('Manual','Manuelle')
  const details=(r:Entry)=>date(r.time)+' · '+source(r)+' · v'+r.revision+' · '+formatSize(r.size,fr)
  useEffect(()=>{
    if(!read)return
    let live=true,generation=0
    async function reload(){
      const token=++generation
      try{
        const value=readSchedule(workspace)
        const entries=await historyEntries(workspace)
        const copies=canSnapshot?await workspaceArchives(workspace,()=>{if(!live||generation!==token||localNamespace()!==workspace)throw Error('Cancelled')}):[]
        if(!live||generation!==token)return
        update(value)
        setArchives(copies)
        list(entries.filter(e=>e.kind==='visual'||rights.enabled(e.kind==='book'?'books':'articles')))
      }catch{if(live)warn(unavailable)}
    }
    void reload()
    window.addEventListener(changed,reload)
    window.addEventListener('storage',reload)
    return ()=>{
      live=false
      window.removeEventListener(changed,reload)
      window.removeEventListener('storage',reload)
    }
  },[workspace,read,canSnapshot,rights.enabled('books'),rights.enabled('articles')])
  const close=()=>{
    if(busy)return
    browse(false);choose(undefined);prepare(undefined);selectInventory([]);warn('')
  }
  function configure(patch:Partial<Schedule>){
    if(!schedule||!read||busy)return
    const next={...schedule,...patch}
    warn('')
    try{
      const reschedule=patch.enabled!==undefined||patch.hours!==undefined||patch.calendar!==undefined
      // Changing retention alone must not postpone an already scheduled run.
      if(reschedule){
        if(next.hours!==1&&!next.calendar)next.calendar=defaultCalendar()
        next.next=nextBackupAt(next)
      }
      setSchedule(workspace,next);update(next)
    }catch{warn(unavailable)}
  }
  function configureCalendar(patch:Partial<BackupCalendar>){
    const next={...calendar,...patch}
    if(validBackupCalendar(next))configure({calendar:next})
  }
  async function downloadWorkspace(row:WorkspaceArchive){
    if(!canSnapshot||busy)return
    const guard=begin()
    wait(true);warn('');note('')
    try{
      const file=await readWorkspaceArchive(workspace,row,guard)
      const result=await saveBlob(file,'Verso-workspace-'+new Date(row.time).toISOString().replace(/[:.]/g,'-')+workspaceExtension,guard)
      guard()
      if(result!=='cancelled')note(t('Workspace archive exported.','Archive d’espace exportée.'))
    }catch{warn(t('Archive unavailable or damaged. No content changed.','Archive indisponible ou endommagée. Aucun contenu modifié.'))}
    finally{wait(false)}
  }
  async function run(action:'save'|'restore'|'download'|'inventory'|'archive'|'current'|'current-download',row?:Entry){
    if(!read||busy)return
    const guard=begin()
    wait(true);note('');warn('')
    try{
      if(action==='save'){
        await save()
        guard()
        const result=await backUp(workspace,rights,guard)
        guard()
        note(t('Backups saved','Sauvegardes créées')+' · '+result.count)
        if(result.failed.length)warn(t('Skipped. Check media, fonts and permissions for ','Ignorés. Vérifiez les médias, polices et droits de ')+result.failed.join(', '))
        window.dispatchEvent(new Event(changed))
      }else if(action==='current'&&canSnapshot){
        const {currentWorkspaceSnapshot}=await import('./currentWorkspaceSnapshot')
        const snapshot=await currentWorkspaceSnapshot(workspace,rights,guard)
        guard();prepare(snapshot)
      }else if(action==='current-download'&&prepared&&canSnapshot){
        const result=await saveBlob(prepared.file,'Verso-current'+workspaceExtension,guard)
        guard()
        if(result!=='cancelled'){prepare(undefined);note(t('Current workspace copy exported.','Copie actuelle exportée.'))}
      }else if(action==='download'&&row){
        const {file}=await readBackup(workspace,row,rights,guard)
        guard()
        await saveBlob(file,backupFilename(row))
      }else if(action==='inventory'&&validInventory){
        const receipt=await recoveryInventory(workspace,inventoryRows,rights,guard)
        guard()
        const result=await saveBlob(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}),'Verso-recovery-inventory.json')
        guard()
        if(result!=='cancelled')note(t('Verification manifest exported. Keep the corresponding .verso files separately.','Manifeste de vérification exporté. Conservez les fichiers .verso séparément.'))
      }else if(action==='archive'&&desktop&&validInventory){
        const result=await saveRecoveryArchive(workspace,inventoryRows,rights,guard)
        guard()
        if(result==='saved')note(t('Selected recovery points saved together. Open individual .verso copies separately.',
          'Points de récupération sélectionnés enregistrés ensemble. Ouvrez les copies .verso séparément.'))
      }else if(action==='restore'&&selected&&writable){
        await save()
        guard()
        await recover(workspace,selected,name,rights,guard)
        guard()
        choose(undefined)
        note(t('Recovered copy saved in My projects.','Copie restaurée dans Mes projets.'))
      }
    }catch{
      warn(action==='current'||action==='current-download'?t('Could not prepare the complete eligible copy. Check saved files, media, fonts and available storage. Nothing was changed.','Copie complète admissible impossible. Vérifiez les fichiers, médias, polices et le stockage. Aucun contenu modifié.'):action==='save'?unavailable:action==='archive'?t('Could not export all selected recovery points. Check permissions, media, and any site or schedule settings. No selected copy was changed.','Export impossible pour tous les points sélectionnés. Vérifiez les droits, médias et paramètres de site ou de programmation. Aucune copie n’a été modifiée.'):action==='inventory'?t('Could not verify the selected backups. Refresh and choose available versions.','Vérification des sauvegardes impossible. Actualisez puis choisissez des versions disponibles.'):t('Cannot open this backup. Check the file, fonts, permissions and available storage. The original is unchanged.',
        'Ouverture impossible. Vérifiez le fichier, les polices, les droits et l’espace libre. L’original reste inchangé.'))
    }finally{wait(false)}
  }
  if(!read)return <p>{t('You need access to projects, history and assets.','Accès requis aux projets, aux versions et aux médias.')}</p>
  const filterOptions=[...new Map(rows.map(row=>[row.project,row.name])).entries()]
  const filteredRows=historyProject&&filterOptions.some(([id])=>id===historyProject)?rows.filter(row=>row.project===historyProject):rows
  const report=error&&<p role="alert">{error}</p>
  if(!schedule)return report||<progress/>
  const folderTitle=t('Backup folder','Dossier de sauvegarde')
  const closeLabel=t('Close','Fermer')
  const restoreTitle=t('Restore backup','Restaurer la sauvegarde')
  const nameLabel=t('Recovered project name','Nom de la copie restaurée')
  return <section className="ds-settings bh-settings" aria-busy={busy}>
    <h3>{t('Automatic backups','Sauvegardes automatiques')}</h3>
    <div className="ds-box bh-schedule">
      <DeviceRow title={t('Automatic backup','Sauvegarde automatique')}
        note={t('Runs while Verso is open.','Lorsque Verso est ouvert.')}>
        <button className="bh-switch" type="button" disabled={busy} role="switch" aria-checked={schedule.enabled}
          aria-label={t('Automatic backups','Sauvegardes automatiques')} onClick={()=>configure({enabled:!schedule.enabled})}/>
      </DeviceRow>
      {canSnapshot&&<DeviceRow title={t('Backup content','Contenu de la sauvegarde')} note={schedule.content==='workspace'?t('Saved projects, eligible brands and local media. Account and publishing settings excluded.','Projets, marques admissibles et médias locaux. Comptes et publication exclus.'):t('Saved versions of eligible projects.','Versions enregistrées des projets admissibles.')}>
        <select aria-label={t('Backup content','Contenu de la sauvegarde')} value={schedule.content??'projects'} disabled={busy} onChange={e=>configure({content:e.target.value==='workspace'?'workspace':'projects'})}>
          <option value="projects">{t('Project versions','Versions des projets')}</option>
          <option value="workspace">{t('Workspace archive','Archive d’espace')}</option>
        </select>
      </DeviceRow>}
      <DeviceRow title={t('Schedule','Fréquence')} note={schedule.enabled?t('Next','Prochaine')+' · '+date(schedule.next,schedule.hours===1?undefined:schedule.calendar?.zone)+(schedule.hours!==1&&schedule.calendar?' · '+schedule.calendar.zone:''):t('While Verso is open','Lorsque Verso est ouvert')}>
        <select disabled={busy} aria-label={t('Schedule','Fréquence')} value={schedule.hours} onChange={e=>configure({hours:+e.target.value})}>
          <option value={1}>{t('Hourly','Toutes les heures')}</option>
          <option value={24}>{t('Daily','Chaque jour')}</option>
          <option value={168}>{t('Weekly','Chaque semaine')}</option>
        </select>
      </DeviceRow>
      {schedule.hours!==1&&<DeviceRow title={t('Backup clock','Heure de sauvegarde')}
        note={schedule.enabled&&!schedule.calendar?t('Interval schedule until you choose a time.','Fréquence actuelle jusqu’au choix d’une heure.'):
          t('Skips missing clock times; repeated times run once.','Heures inexistantes ignorées ; une seule fois si répétées.')}>
        <div className="bh-calendar">
          <label><span>{t('Time','Heure')}</span><input type="time" aria-label={t('Backup time','Heure de sauvegarde')}
            value={schedule.calendar?.time??(schedule.enabled?'':calendar.time)} disabled={busy}
            onChange={e=>configureCalendar({time:e.target.value})}/></label>
          <label><span>{t('Time zone','Fuseau horaire')}</span><select aria-label={t('Backup time zone','Fuseau horaire des sauvegardes')}
            value={calendar.zone} disabled={busy} onChange={e=>configureCalendar({zone:e.target.value})}>
            {zoneOptions.map(zone=><option key={zone} value={zone}>{zone.replaceAll('_',' ')}</option>)}
          </select></label>
          {schedule.hours===168&&<label><span>{t('Day','Jour')}</span><select aria-label={t('Backup weekday','Jour de sauvegarde')}
            value={calendar.weekday} disabled={busy} onChange={e=>configureCalendar({weekday:+e.target.value})}>
            {[1,2,3,4,5,6,0].map(day=><option key={day} value={day}>{new Intl.DateTimeFormat(fr?'fr-FR':'en-GB',{weekday:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2023,0,1+day)))}</option>)}
          </select></label>}
        </div>
      </DeviceRow>}
      <DeviceRow title={t('Keep automatic backups for','Conserver les sauvegardes automatiques')}
        note={schedule.content==='workspace'?t('Up to '+archiveLimit+' recent automatic workspace copies. Download important archives separately.','Jusqu’à '+archiveLimit+' copies automatiques récentes. Téléchargez les archives importantes séparément.'):t('Manual copies and the last snapshot of each project stay available.','Les copies manuelles et la dernière version de chaque projet sont conservées.')}>
        <select aria-label={t('Retention','Conservation')} disabled={busy} value={schedule.days} onChange={e=>configure({days:+e.target.value})}>
          {[7,30,90].map(days=><option key={days} value={days}>{days} {t('days','jours')}</option>)}
        </select>
      </DeviceRow>
      <DeviceRow title={folderTitle} note={t('Verso on this device · Download important copies before clearing app data.',
        'Verso sur cet appareil · Téléchargez les copies importantes avant tout effacement des données.')}>
        <button className="sb" disabled={busy} onClick={()=>{warn('');note('');selectInventory([]);browse(true)}}><FolderOpen size={16}/>{t('Open folder','Ouvrir le dossier')}</button>
      </DeviceRow>
    </div>
    {canSnapshot&&<section className="bh-current" aria-label={t('Current workspace copy','Copie actuelle de l’espace')}>
      <h3>{t('Current workspace copy','Copie actuelle de l’espace')}</h3>
      <div className="ds-box"><DeviceRow title={t('Export saved content','Exporter le contenu enregistré')}
        note={t('Eligible projects, brands and local media. No account or publication settings.','Projets, marques et médias locaux admissibles. Aucun réglage de compte ou publication.')}>
        <button className="sb" disabled={busy} onClick={()=>run('current')}><ShieldCheck size={16}/>{t('Prepare workspace copy','Préparer la copie')}</button>
      </DeviceRow>{restorable&&<DeviceRow title={t('Restore a workspace archive','Restaurer une archive d’espace')} note={t('Recover into a separate local workspace.','Récupérez dans un espace local distinct.')}>
        <button className="sb" disabled={busy} onClick={()=>showRestore(true)}><RotateCcw size={16}/>{t('Restore workspace copy','Restaurer la copie')}</button>
      </DeviceRow>}</div>
    </section>}
    {canSnapshot&&archives.length>0&&<section className="bh-workspace-history">
      <h3>{t('Scheduled workspace archives','Archives d’espace programmées')}</h3>
      <div className="ds-box">{archives.map(row=><DeviceRow key={row.id} icon={FileClock}
        title={date(row.time)} note={row.projects+' '+t('projects','projets')+' · '+row.media+' '+t('media items','médias')+' · '+formatSize(row.size,fr)+(row.omitted?' · '+row.omitted+' '+t('omitted','exclus'):'')}>
        <button className="sb" disabled={busy} onClick={()=>downloadWorkspace(row)} aria-label={t('Download workspace archive','Télécharger l’archive d’espace')}><Download size={16}/>{t('Download','Télécharger')}</button>
      </DeviceRow>)}</div>
    </section>}
    {restoreWorkspace&&restorable&&canSnapshot&&<WorkspaceRestore fr={fr} close={()=>showRestore(false)}/>}
    <div className="bh-history-head"><h3>{t('Backup history','Historique des sauvegardes')}</h3><small>{rows.length} {t('versions','versions')} · {formatSize(rows.reduce((total,row)=>total+row.size,0),fr)}</small></div>
    {filterOptions.length>1&&<label className="bh-filter">{t('Project','Projet')}
      <select aria-label={t('Filter backup history','Filtrer l’historique')} value={historyProject} onChange={event=>filterHistory(event.target.value)}>
        <option value="">{t('All saved projects','Tous les projets enregistrés')}</option>
        {filterOptions.map(([id,title])=><option key={id} value={id}>{title}</option>)}
      </select></label>}
    {schedule.enabled&&!!schedule.missed&&<p role="alert">{t('Some scheduled backups failed. Run a manual backup to review.','Certaines copies ont échoué. Faites une sauvegarde manuelle pour vérifier.')}</p>}
    {rows.length?<div className="ds-box bh-history">
      {filteredRows.map(row=><DeviceRow key={row.key} icon={FileClock} title={row.name} note={details(row)}>
        <button className="sb" disabled={busy||!canRestore(row.kind,rights)} onClick={()=>{
          warn('');note('');choose(row)
          rename(Array.from(row.name).slice(0,60).join('')+t(' (recovered)',' (restauré)'))
        }}>{t('Restore','Restaurer')}</button>
      </DeviceRow>)}
    </div>:<p>{t('No local backups yet.','Aucune sauvegarde locale.')}</p>}
    {!folder&&!selected&&!prepared&&report}
    <div className="bh-actions">
      <small role="status">{busy?t('Working…','En cours…'):status||t('Separate .verso files. Private packs, accounts and unused library files are excluded.',
        'Fichiers .verso distincts. Packs privés, comptes et fichiers inutilisés exclus.')}</small>
      <button type="button" className="sb dark" disabled={busy} onClick={()=>run('save')}><History size={16}/>{t('Back up now','Sauvegarder')}</button>
    </div>
    {folder&&<Dialog title={folderTitle} width={570} close={close} closeLabel={closeLabel} onEscape={close}>
      <div className="ds-dialog bh-folder">
        {rows.length>0&&<p>{desktop?t('Export selected saved versions together as a ZIP, or verify their exact file hashes. Site and schedule settings are not allowed. This is not a workspace restore file.',
          'Exportez les versions sélectionnées dans un fichier ZIP ou vérifiez leurs empreintes exactes. Les paramètres de site et de programmation sont exclus. Ce fichier ne restaure pas l’espace de travail.'):
          t('Choose saved versions to verify their exact file hashes. The manifest is not a backup; download the corresponding .verso files separately.',
          'Choisissez des versions pour vérifier leurs empreintes exactes. Le manifeste n’est pas une sauvegarde : téléchargez les fichiers .verso séparément.')}</p>}
        <div className="bh-folder-rows">{rows.length?rows.map(row=><DeviceRow key={row.key} title={row.name+projectExtension} note={details(row)}>
          <input className="bh-select-version" type="checkbox" checked={inventoryKeys.includes(row.key)}
            aria-label={t('Select backup ','Sélectionner la sauvegarde ')+row.name+' · '+date(row.time)+' · v'+row.revision}
            disabled={busy||(!inventoryKeys.includes(row.key)&&(inventoryKeys.length>=inventoryLimit||inventorySize+row.size>inventoryBytes))}
            onChange={()=>selectInventory(keys=>keys.includes(row.key)?keys.filter(key=>key!==row.key):[...keys,row.key])}/>
          <button type="button" disabled={busy} className="sb" onClick={()=>run('download',row)}>
            <Download size={16}/>{t('Download','Télécharger')}</button>
        </DeviceRow>):<p>{t('This folder is empty.','Ce dossier est vide.')}</p>}</div>
        {report}
        {status&&<p role="status">{status}</p>}
        {rows.length>0&&<footer><small>{inventoryRows.length} / {inventoryLimit} · {formatSize(inventorySize,fr)} / 128 MiB</small>
          <button className={'sb'+(desktop?'':' dark')} type="button" disabled={!validInventory||busy} onClick={()=>run('inventory')}><ShieldCheck size={16}/>{t('Export verification manifest','Exporter le manifeste de vérification')}</button>
          {desktop&&<button className="sb dark" type="button" disabled={!validInventory||busy} onClick={()=>run('archive')}><Download size={16}/>{t('Export selected recovery points','Exporter les points sélectionnés')}</button>}
        </footer>}
      </div>
    </Dialog>}
    {prepared&&canSnapshot&&<Dialog title={t('Current workspace copy','Copie actuelle de l’espace')} width={530} close={close} closeLabel={closeLabel} onEscape={close}>
      <div className="ds-dialog bh-current-review">
        <p>{t('This verified local archive contains eligible saved content. Restore into a new local workspace on supported hosts, or open individual .verso files separately.','Cette archive locale vérifiée contient les contenus enregistrés admissibles. Restaurez dans un nouvel espace local sur les hôtes compatibles ou ouvrez les fichiers .verso séparément.')}</p>
        <dl>{[[t('Projects and documents','Projets et documents'),prepared.index.projects.length],
          [t('Brand profiles','Profils de marque'),prepared.index.brands.length],
          [t('Local media','Médias locaux'),prepared.index.media.length],
          [t('Archive size','Taille de l’archive'),formatSize(prepared.file.size,fr)],
          [t('Excluded packs','Packs exclus'),prepared.index.omitted.excludedPacks],
          [t('Restricted projects','Projets restreints'),prepared.index.omitted.restrictedProjects],
          [t('Unverified media','Médias non vérifiés'),prepared.index.omitted.unverifiedMedia],
          [t('Trash entries','Éléments de la corbeille'),prepared.index.omitted.deletedProjects],
          [t('Unavailable references','Références indisponibles'),prepared.index.omitted.unavailableReferences]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        <small>{t('Credentials, scheduled releases and account grants are never included. Keep this file in a private, independent location.','Les identifiants, publications programmées et droits de compte sont toujours exclus. Conservez cette archive dans un endroit privé et indépendant.')}</small>
        {report}
        <footer><button className="sb" type="button" disabled={busy} onClick={close}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" type="button" disabled={busy} onClick={()=>run('current-download')}><Download size={16}/>{t('Download workspace copy','Télécharger la copie')}</button></footer>
      </div>
    </Dialog>}
    {selected&&<Dialog title={restoreTitle} width={514} closeLabel={closeLabel} close={close} onEscape={close}>
      <div className="ds-dialog bh-recover" aria-busy={busy}>
        <DeviceRow icon={FileClock} title={selected.name} note={details(selected)}/>
        <dl>
          <dt>{selected.kind==='visual'?t('Pages or scenes','Pages ou scènes'):t('Writing blocks','Blocs de texte')}</dt><dd>{selected.count}</dd>
          {selected.kind==='visual'&&<><dt>{t('Media attachments','Fichiers joints')}</dt><dd>{selected.media}</dd></>}
        </dl>
        <div className="bh-note"><RotateCcw size={20} aria-hidden/><span><strong>{t('Restore as a new editable copy','Restaurer comme copie modifiable')}</strong><small>{t('The current version stays in place. Nothing will be published, and no schedule will be restored.',
          'La version actuelle reste en place. Aucune publication ni programmation ne sera restaurée.')}</small></span></div>
        <label>{nameLabel}<input maxLength={80} value={name} disabled={busy} onChange={e=>rename(e.target.value)}/></label>
        {report}
        <footer>
          <button className="sb" disabled={busy} onClick={close}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" disabled={!writable||busy||!name.trim()} onClick={()=>run('restore')}>{restoreTitle}</button>
        </footer>
      </div>
    </Dialog>}
  </section>
}
