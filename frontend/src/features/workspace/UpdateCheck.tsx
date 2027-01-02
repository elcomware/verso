import {useEffect,useState} from 'react'
import {CircleAlert,ShieldCheck} from 'lucide-react'
import {native,desktop} from '../../adapters/platform'
import {Dialog} from '../../ui/UI'
import {checkRelease} from './updateManifest'

declare const __VERSO_BUILD__: string
declare const __VERSO_VERSION__: string
const appVersion=typeof __VERSO_VERSION__==='string'?__VERSO_VERSION__:'development'
export const buildId=typeof __VERSO_BUILD__==='string'?__VERSO_BUILD__:'development'

export function UpdateCheck({fr,close}:{fr:boolean;close:()=>void}){
  const t=(en:string,french:string)=>fr?french:en
  const [attempt,retry]=useState(0)
  const [notices,openNotices]=useState(false)
  const [noticeText,readNotices]=useState('')
  const [noticeFailure,failedNotice]=useState(false)
  const [checkedAt,stamp]=useState<Date>()
  const [result,show]=useState<Awaited<ReturnType<typeof checkRelease>>|{state:'error'}>()
  useEffect(()=>{
    if(!attempt)return
    const request=new AbortController()
    const timeout=setTimeout(()=>request.abort(),8000)
    let live=true
    show(undefined)
    stamp(undefined)
    void checkRelease(appVersion,request.signal)
      .then(value=>{if(live){show(value);stamp(new Date())}})
      .catch(()=>{if(live){show({state:'error'});stamp(new Date())}})
      .finally(()=>clearTimeout(timeout))
    return ()=>{live=false;clearTimeout(timeout);request.abort()}
  },[attempt])
  useEffect(()=>{
    if(!notices)return
    const controller=new AbortController()
    readNotices('');failedNotice(false)
    void fetch('/third-party-notices.txt',{signal:controller.signal}).then(async r=>{
      if(!r.ok)throw Error()
      const text=await r.text()
      if(!text.startsWith('Verso — third-party notices')||text.length>2*1024*1024)throw Error()
      if(!controller.signal.aborted)readNotices(text)
    }).catch(()=>{if(!controller.signal.aborted)failedNotice(true)})
    return ()=>controller.abort()
  },[notices])
  if(notices)return <Dialog title={t('Third-party notices','Mentions de tiers')} width={680} close={()=>openNotices(false)} closeLabel={t('Close notices','Fermer les mentions')}>
    <div className="ds-dialog ds-notices">
      <small>{t('Browser packages and bundled fonts; native components and separately installed resources have their own notices.','Modules web et polices incluses ; les composants natifs et ressources installées séparément ont leurs propres mentions.')}</small>
      {noticeFailure?<p role="alert">{t('Notices unavailable in this build.','Mentions indisponibles dans cette version.')}</p>:noticeText?<pre tabIndex={0}>{noticeText}</pre>:<progress aria-label={t('Loading notices','Chargement des mentions')}/>}
      <footer><button className="sb" onClick={()=>openNotices(false)}>{t('Back','Retour')}</button></footer>
    </div>
  </Dialog>
  const messages={
    unconfigured:t('No release source is configured for this build. A pinned signing key is required.','Aucune source de mises à jour configurée. Une clé de signature est requise.'),
    error:t('Could not verify the release source. Try again.','Vérification de la source impossible. Réessayez.'),
    available:t('A newer version is available.','Une nouvelle version est disponible.'),
    current:t('No newer stable release was found.','Aucune version stable plus récente.'),
    unknown:t('This build cannot be compared to a stable version.','Cette version ne peut pas être comparée au canal stable.'),
  }
  const busy=attempt!==0&&!result
  return <Dialog title={t('About Verso','À propos de Verso')} width={470} close={close} closeLabel={t('Close','Fermer')}>
    <div className="ds-dialog ds-updates">
      <div className="ds-row ds-update-brand">
        <i><img src="/verso.svg" width={38} height={38} alt=""/></i>
        <span><strong>Verso</strong><small>{t('App version','Version de l’application')+' · '+appVersion}</small></span>
        <small className="ds-host-badge">{desktop?t('Desktop','Ordinateur'):native?'Mobile':'Web'}</small>
      </div>
      <div className="ds-update-facts">
        <span>{t('Build identifier','Identifiant de build')}</span><strong>{buildId}</strong>
        <span>{t('Release channel checked','Canal recherché')}</span><strong>Stable</strong>
        <span>{t('Release source','Source des mises à jour')}</span><strong>{busy?t('Checking…','Vérification…'):!result?t('Not checked','Non vérifiée'):result.state==='unconfigured'?t('Not configured','Non configurée'):result.state==='error'?t('Verification failed','Vérification impossible'):t('Signature verified','Signature vérifiée')}</strong>
      </div>
      {result&&<p role="status" data-state={result.state}>{result.state==='error'&&<CircleAlert size={15} aria-hidden/>}{messages[result.state]} {'version' in result&&result.version}{checkedAt&&<small>{t('Checked at ','Vérifié à ')+checkedAt.toLocaleTimeString(fr?'fr':'en',{hour:'2-digit',minute:'2-digit'})}</small>}</p>}
      <div className="ds-update-note"><ShieldCheck size={17} aria-hidden/><small>{native?t('This check reports the available release. It does not install or restart Verso.','Cette vérification indique la version disponible. Elle n’installe ni ne redémarre Verso.'):t('This is the web build. Checking a release does not install a desktop update.','Cette version web ne peut pas installer une mise à jour de l’application de bureau.')}</small></div>
      <footer>
        <button className="sb" onClick={()=>openNotices(true)}>{t('Third-party notices','Mentions de tiers')}</button>
        <button className="sb" onClick={close}>{t('Close','Fermer')}</button>
        <button className="sb dark" disabled={busy} onClick={()=>retry(n=>n+1)}>
          {busy?t('Checking…','Vérification…'):t('Check for updates','Rechercher des mises à jour')}
        </button>
      </footer>
    </div>
  </Dialog>
}
