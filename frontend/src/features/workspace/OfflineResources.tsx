import { lazy, Suspense, useEffect, useState } from 'react'
import { Cloud, CloudUpload, Images, Mic, Package } from 'lucide-react'
import { browserDrafts, native, studioFetch } from '../../adapters/platform'
import { features } from '../../app/release'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import type { Status } from '../plans/Billing'
import type { DeviceActions } from './DeviceStorage'
import { DeviceRow } from './DeviceRow'
import {pendingDriveBackups,driveBackupChange} from '../drive/DriveBackups'
import { deviceUsage, formatSize } from './deviceUsage'

const LocalVoices=lazy(async()=>{
  await import('../ai/generation.css')
  return {default:(await import('../ai/VoiceLibrary')).VoiceLibrary}
})
const DriveFiles=lazy(()=>import('../drive/DriveFiles').then(m=>({default:m.DriveFiles})))
const DriveBackups=lazy(()=>import('../drive/DriveBackups').then(m=>({default:m.DriveBackups})))

type Props={
  workspace:string
  workspaceName:string
  status:Status
  save:()=>Promise<void>
  actions:DeviceActions
  checked:number
}

async function voiceUsage() {
  const {voiceState}=await import('../ai/voices')
  const {packs,voices,supported}=await voiceState()
  const installed=packs.filter(p=>p.installed)
  const ids=new Set(installed.map(p=>p.id))
  const languages=[...new Set(voices.filter(v=>ids.has(v.pack)).map(v=>v.language))]
  return {languages,supported,bytes:installed.reduce((total,p)=>total+p.bytes,0)}
}
async function connected() {
  const response=await studioFetch('/api/account/google/status',{cache:'no-store'})
  if(!response.ok)throw Error()
  const info=await response.json()
  return info.enabled===true&&info.linked===true&&info.drive===true
}

// Inspect installed content and existing permissions only. Transfers use the
// same consent and integrity checks as the account view.
export function OfflineResources({workspace,workspaceName,status,save,actions,checked}:Props){
  const {fr,can,enabled}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const read=can('assets.read')
  const write=can('assets.write')&&can('projects.write')
  const packs=read&&features.packs&&enabled('packs')
  const ai=read&&features.ai&&enabled('ai')&&!browserDrafts
  const owner=!!status.localProfile||(status.signedIn&&status.workspace?.role==='owner')
  const drive=read&&write&&features.drive&&owner&&enabled('sync.google')
  const [dialog,open]=useState<'voice'|'drive'|'backup'>()
  const [version,refresh]=useState(0)
  const [usage,set]=useState<Awaited<ReturnType<typeof deviceUsage>>|null>()
  const [voices,report]=useState<Awaited<ReturnType<typeof voiceUsage>>|null>()
  const [available,connect]=useState<boolean|null>()
  const [online,mark]=useState(navigator.onLine)
  const [queue,queueStatus]=useState(pendingDriveBackups)
  const close=()=>{open(undefined);refresh(n=>n+1)}
  useEffect(()=>{
    const changed=()=>{mark(navigator.onLine);refresh(n=>n+1);queueStatus(pendingDriveBackups())}
    const events=['online','offline','studio:drivechange','studio:driveexpired',driveBackupChange,'storage']
    for(const name of events)window.addEventListener(name,changed)
    return ()=>{for(const name of events)window.removeEventListener(name,changed)}
  },[])
  useEffect(()=>{
    let live=true
    set(undefined);report(undefined);connect(undefined)
    if(read)deviceUsage(workspace,true,packs).catch(()=>null).then(result=>{if(live)set(result)})
    if(ai)voiceUsage().catch(()=>null).then(result=>{if(live)report(result)})
    if(drive&&online)connected().catch(()=>null).then(result=>{if(live)connect(result)})
    return ()=>{live=false}
  },[workspace,checked,version,read,packs,drive,ai,online])
  if(!read)return null
  const unavailable=t('Unavailable','Indisponible')
  const size=(n:number)=>formatSize(n,fr)
  const awaiting=(result:unknown)=>result===null?unavailable:'…'
  const closeLabel=t('Close','Fermer')
  const title=t('Voice models','Modèles vocaux')
  return <>
    <h3>{t('Offline resources','Ressources hors ligne')}</h3>
    <div className="ds-box">
      <DeviceRow icon={Images} title={t('My media','Mes médias')} note={usage?
        usage.mediaCount+' · '+size(usage.media):awaiting(usage)}>
        <button className="sb" onClick={actions.media}>{t('Open media','Ouvrir les médias')}</button>
      </DeviceRow>
      {packs&&<DeviceRow icon={Package} title={t('Installed packs','Packs installés')} note={usage?
        usage.packCount+' · '+size(usage.packs):awaiting(usage)}>
        <button className="sb" onClick={actions.packs}>{t('Manage packs','Gérer les packs')}</button>
      </DeviceRow>}
      {ai&&<DeviceRow icon={Mic} title={title} note={!voices?awaiting(voices):
        !voices.supported?t('Requires a desktop installation.','Installation sur ordinateur requise.'):
        voices.languages.length?voices.languages.join(', ')+' · '+size(voices.bytes):
          t('No voices installed.','Aucune voix installée.')}>
        {write&&voices&&<button className="sb" data-access="ai" onClick={()=>open('voice')}>{t('Manage','Gérer')}</button>}
      </DeviceRow>}
      {drive&&<DeviceRow icon={Cloud} title={t('Media from Google Drive','Médias de Google Drive')} note={
        !online?t('Offline','Hors ligne'):available===false?t('Not connected','Non connecté'):
          available?t('Save individual images to My uploads for offline use.','Enregistrez vos images dans Mes imports pour les utiliser hors ligne.'):awaiting(available)}>
        {available&&online&&<button className="sb" onClick={()=>open('drive')}>{t('Choose files','Choisir les fichiers')}</button>}
      </DeviceRow>}
      {drive&&((available&&online)||(!online&&queue.selected>0))&&<DeviceRow icon={CloudUpload} title={t('Queue changes for Drive','Sauvegarde sur Drive')}
        note={online?t('Only selected projects back up when you reconnect while Verso is open.',
          'Seuls les projets choisis sont sauvegardés à la reconnexion si Verso est ouvert.'):
          t(queue.waiting+' waiting · '+queue.blocked+' need attention. Reconnect to check.',
          queue.waiting+' en attente · '+queue.blocked+' à vérifier. Reconnectez-vous.')}>
        {available&&online&&<button className="sb" onClick={()=>open('backup')}>{t('Backup settings','Paramètres des sauvegardes')}</button>}
      </DeviceRow>}
    </div>
    <small role="status" className="ds-connectivity">
      {online?t('Network available','Réseau disponible'):t('Network offline','Réseau hors ligne')}
      {ai&&!native&&t(' · Voice models run on the Verso host.',' · Les voix sont installées sur l’hôte Verso.')}
    </small>
    <Suspense fallback={<progress/>}>
      {dialog==='voice'&&ai&&write&&<Dialog width={660} title={title} close={close} closeLabel={closeLabel}>
        <div className="gen ds-voices"><LocalVoices fr={fr} close={close} changed={()=>refresh(n=>n+1)}/></div>
      </Dialog>}
      {dialog==='drive'&&drive&&<DriveFiles fr={fr} workspace={workspaceName} close={close} save={save} canWrite/>}
      {dialog==='backup'&&drive&&<Dialog width={600} title={t('Google Drive backups','Sauvegardes Google Drive')} close={close} closeLabel={closeLabel}>
        <div className="google-control"><DriveBackups fr={fr} save={save} connected={!!available&&online}/></div>
      </Dialog>}
    </Suspense>
  </>
}
