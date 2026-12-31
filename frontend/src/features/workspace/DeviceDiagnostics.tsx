import {useEffect,useState} from 'react'
import {Activity,Box,Files,FolderSearch,HardDrive,MonitorSmartphone,ShieldCheck} from 'lucide-react'
import {Dialog} from '../../ui/UI'
import {features} from '../../app/release'
import {usePolicy} from '../../app/Policy'
import {request} from '../projects/project'
import type {Summary} from '../projects/model'
import type {WorkProps} from './Workspace'
import {DeviceHistory} from './DeviceHistory'
import {DeviceRow} from './DeviceRow'
import {deviceUsage,formatSize} from './deviceUsage'
import {GraphicsCheck} from './GraphicsCheck'
import {buildId,UpdateCheck} from './UpdateCheck'
import './deviceStorage.css'

type Report={
  drawing:boolean
  playback:boolean
  audio:boolean
  free?:number
  mediaCount?:number
  packCount?:number
  library:'unavailable'|'restricted'|'readable'
  history:'unavailable'|'restricted'|'empty'|'available'
  revisions?:number
}

async function inspect(workspace:string,assets:boolean,packs:boolean,history:boolean,signal:AbortSignal) {
  // Whitelist numeric measurements and status flags. No project names,
  // identifiers, paths, media contents, credentials or event history.
  const report:Report={
    drawing:false,playback:false,audio:typeof AudioContext!=='undefined',
    library:assets?'unavailable':'restricted',
    history:history?'unavailable':'restricted',
  }
  try{
    const canvas=document.createElement('canvas')
    canvas.height=canvas.width=1
    const ctx=canvas.getContext('2d')
    ctx?.fillRect(0,0,1,1)
    report.drawing=ctx?.getImageData(0,0,1,1).data[3]===255
    const player=document.createElement('video')
    report.playback=!!(player.canPlayType('video/mp4; codecs="avc1.42E01E"')||player.canPlayType('video/webm; codecs="vp8"'))
  }catch{/* Capability unknown. */}
  if(assets)try{
    const {mediaCount,packCount,free}=await deviceUsage(workspace,true,packs)
    report.free=free
    report.library='readable'
    report.mediaCount=mediaCount
    if(packs)report.packCount=packCount
  }catch{/* Never claim a successful scan on access or storage failure. */}
  let latest:Summary|undefined
  if(history&&!signal.aborted)try{
    latest=(await request<Summary[]>('',{signal}))[0]
    const versions=latest?await request<Summary[]>('/'+encodeURIComponent(latest.id)+'/history',{signal}):[]
    report.history=versions.length?'available':'empty'
    report.revisions=versions.length
  }catch{/* Disconnected or this host does not store revisions. */}
  return {report,latest}
}

export default function DeviceDiagnostics({x}:{x:WorkProps}){
  const {can,fr,enabled}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [attempt,retry]=useState(0)
  const [scan,show]=useState<Awaited<ReturnType<typeof inspect>>>()
  const result=scan?.report
  const [reviewing,review]=useState(false)
  const [dialog,open]=useState<'graphics'|'update'|'report'>()
  const close=()=>open(undefined)
  const assets=can('assets.read')
  const packs=features.packs&&enabled('packs')
  const revisions=can('projects.read')&&can('revisions.read')
  useEffect(()=>{
    const request=new AbortController()
    show(undefined)
    void inspect(x.workspace,assets,packs,revisions,request.signal)
      .then(report=>{if(!request.signal.aborted)show(report)})
    return ()=>request.abort()
  },[attempt,assets,packs,revisions,x.workspace])
  if(reviewing&&revisions&&scan?.latest)return <DeviceHistory item={scan.latest} workspace={x.workspace}
    close={()=>{review(false);retry(n=>n+1)}} save={x.save} notify={x.notify}
    backLabel={t('Back to diagnostics','Retour au diagnostic')}/>
  const good=result?.audio&&result.drawing&&result.playback&&result.library!=='unavailable'&&result.history!=='unavailable'
  const state=(value?:boolean)=>!result?'…':value?t('Available','Disponible'):t('Check required','À vérifier')
  return <section className="ds-settings ds-diagnostics">
    <div className="ds-box">
      <DeviceRow icon={Activity} title={!result?t('Checking…','Vérification…'):good?
        t('Core checks passed','Vérifications essentielles réussies'):t('Some checks need attention','Certaines vérifications nécessitent votre attention')}
        note={t('Local checks only. No data sent.','Contrôles locaux. Aucune donnée envoyée.')}>
        <button className="sb" disabled={!result} onClick={()=>retry(n=>n+1)}>{t('Run checks','Lancer les tests')}</button>
      </DeviceRow>
    </div>
    <h3>{t('Device checks','Contrôles de l’appareil')}</h3>
    <div className="ds-box">
      <DeviceRow icon={Box} title={t('Graphics','Graphismes')} note={'Canvas 2D · '+state(result?.drawing)}>
        <button className="sb" onClick={()=>open('graphics')}>{t('Check 3D preview','Tester l’aperçu 3D')}</button>
      </DeviceRow>
      <DeviceRow icon={MonitorSmartphone} title={t('Media support','Prise en charge multimédia')}
        note={'MP4 / WebM · '+state(result?.playback)+' / Web Audio · '+state(result?.audio)}/>
      <DeviceRow icon={HardDrive} title={t('Local storage','Stockage local')} note={!result?'…':result.free===undefined?
        t('Free space unavailable','Espace libre inconnu'):formatSize(result.free,fr)+t(' available to this app',' disponibles pour cette application')}/>
    </div>
    <h3>{t('Recovery','Récupération')}</h3>
    <div className="ds-box">
      <DeviceRow icon={FolderSearch} title={t('Media library','Médiathèque')}
        note={!assets?t('Access restricted','Accès restreint'):!result?'…':result.mediaCount===undefined?
          t('Library scan failed','Échec de l’analyse'):result.mediaCount+t(' media files',' fichiers multimédias')+
          (result.packCount!==undefined?' · '+result.packCount+' packs':'')}>
        {assets&&<button className="sb" disabled={!result} onClick={()=>retry(n=>n+1)}>{t('Rescan library','Réanalyser')}</button>}
      </DeviceRow>
      <DeviceRow icon={Files} title={t('Recovery copies','Copies de récupération')}
        note={!revisions?t('Access restricted','Accès restreint'):!result?'…':result.revisions===undefined?
          t('History unavailable','Historique indisponible'):t('Latest project · ','Dernier projet · ')+result.revisions+' versions'}>
        {revisions&&<button className="sb" disabled={!scan?.latest||result?.revisions===undefined} onClick={()=>review(true)}>{t('Review copies','Voir les copies')}</button>}
      </DeviceRow>
    </div>
    <h3>{t('Support','Assistance')}</h3>
    <div className="ds-box">
      <DeviceRow icon={ShieldCheck} title={t('Diagnostic report','Rapport de diagnostic')}
        note={t('Review the exact checks before sharing.','Vérifiez les données avant tout partage.')}>
        <button className="sb" disabled={!result} onClick={()=>open('report')}>{t('Preview report','Aperçu du rapport')}</button>
      </DeviceRow>
      <DeviceRow title={t('About Verso','À propos de Verso')} note={buildId}>
        <button className="sb" onClick={()=>open('update')}>{t('Check updates','Mises à jour')}</button>
      </DeviceRow>
    </div>
    {dialog==='graphics'&&<GraphicsCheck x={x} close={close}/>}
    {dialog==='update'&&<UpdateCheck fr={fr} close={close}/>}
    {dialog==='report'&&result&&<Dialog title={t('Diagnostic report','Rapport de diagnostic')} width={480} close={close} closeLabel={t('Close','Fermer')}>
      <div className="ds-dialog">
        <pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(result,null,2)}</pre>
        <footer><button className="sb dark" onClick={close}>{t('Done','Terminé')}</button></footer>
      </div>
    </Dialog>}
  </section>
}
