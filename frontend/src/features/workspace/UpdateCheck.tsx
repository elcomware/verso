import {useEffect,useId,useState} from 'react'
import {CircleAlert,ShieldCheck} from 'lucide-react'
import {native,desktop} from '../../adapters/platform'
import {Dialog} from '../../ui/UI'
import {FlatTabStrip} from '../../ui/FlatTabStrip'
import {checkRelease,type ReleaseChannel} from './updateManifest'
import './updateCheck.css'

declare const __VERSO_BUILD__: string
declare const __VERSO_VERSION__: string
const appVersion=typeof __VERSO_VERSION__==='string'?__VERSO_VERSION__:'development'
export const buildId=typeof __VERSO_BUILD__==='string'?__VERSO_BUILD__:'development'

export function UpdateCheck({fr,close}:{fr:boolean;close:()=>void}){
  const t=(en:string,french:string)=>fr?french:en
  const [attempt,retry]=useState(0)
  const [channel,setChannel]=useState<ReleaseChannel>('stable')
  const [notesOpen,openNotes]=useState(false)
  const [notices,openNotices]=useState(false)
  const [noticeTab,setNoticeTab]=useState<'browser'|'go'>('browser')
  const noticeId=useId()
  const [noticeText,readNotices]=useState('')
  const [noticeFailure,failedNotice]=useState(false)
  const [hostNotice,setHostNotice]=useState<{state:'loading'|'unavailable'}|{state:'ready';text:string}>({state:'loading'})
  const [checkedAt,stamp]=useState<Date>()
  const [result,show]=useState<Awaited<ReturnType<typeof checkRelease>>|{state:'error'}>()
  useEffect(()=>{
    if(!attempt)return
    const request=new AbortController()
    const timeout=setTimeout(()=>request.abort(),8000)
    let live=true
    show(undefined)
    stamp(undefined)
    void checkRelease(appVersion,request.signal,channel)
      .then(value=>{if(live){show(value);stamp(new Date())}})
      .catch(()=>{if(live){show({state:'error'});stamp(new Date())}})
      .finally(()=>clearTimeout(timeout))
    return ()=>{live=false;clearTimeout(timeout);request.abort()}
  },[attempt,channel])
  useEffect(()=>{
    if(!notices)return
    const controller=new AbortController()
    readNotices('');failedNotice(false);setHostNotice({state:'loading'})
    void fetch('/third-party-notices.txt',{signal:controller.signal}).then(async r=>{
      if(!r.ok)throw Error()
      const text=await r.text()
      if(!text.startsWith('Verso — third-party notices')||text.length>2*1024*1024)throw Error()
      if(!controller.signal.aborted)readNotices(text)
    }).catch(()=>{if(!controller.signal.aborted)failedNotice(true)})
    void fetch('/host-notices.txt',{signal:controller.signal,cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error()
      const text=await r.text()
      if(!text.startsWith('Verso — linked Go notices')||text.length>2*1024*1024)throw Error()
      if(!controller.signal.aborted)setHostNotice({state:'ready',text})
    }).catch(()=>{if(!controller.signal.aborted)setHostNotice({state:'unavailable'})})
    return ()=>controller.abort()
  },[notices])
  if(notesOpen&&result&&'notes' in result&&result.notes)return <Dialog title={t('Verified release notes','Notes de version vérifiées')} width={530} close={()=>openNotes(false)} closeLabel={t('Close','Fermer')}>
    <div className="ds-dialog ds-notices"><strong>{result.version}</strong><pre tabIndex={0}>{result.notes}</pre>
      <footer><button className="sb" onClick={()=>openNotes(false)}>{t('Back','Retour')}</button></footer></div>
  </Dialog>
  if(notices)return <Dialog title={t('Third-party notices','Mentions de tiers')} width={680} close={()=>openNotices(false)} closeLabel={t('Close notices','Fermer les mentions')}>
    <div className="ds-dialog ds-notices">
      <small>{t('Platform runtimes and separately installed resources have separate notices.','Les bibliothèques système et les ressources installées séparément ont leurs propres mentions.')}</small>
      <FlatTabStrip className="ds-notice-tabs" tablist label={t('Notice categories','Catégories de mentions')}
        items={[{key:'browser',text:t('Browser and fonts','Web et polices'),id:noticeId+'-browser',controls:noticeId+'-panel'},
          {key:'go',text:t('Linked Go','Go lié'),id:noticeId+'-go',controls:noticeId+'-panel'}]} current={noticeTab} select={setNoticeTab}/>
      <small role="status">{hostNotice.state==='ready'?t('Linked Go notices verified against this build.','Mentions Go vérifiées pour cette version.'):hostNotice.state==='loading'?t('Checking linked Go notices…','Vérification des mentions Go…'):t('Linked Go notices unavailable for this build.','Mentions Go indisponibles pour cette version.')}</small>
      <div id={noticeId+'-panel'} role="tabpanel" aria-labelledby={noticeId+'-'+noticeTab}>
        {noticeTab==='browser'?(noticeFailure?<p role="alert">{t('Notices unavailable in this build.','Mentions indisponibles dans cette version.')}</p>:noticeText?<pre tabIndex={0}>{noticeText}</pre>:<progress aria-label={t('Loading notices','Chargement des mentions')}/>):
          hostNotice.state==='ready'?<pre tabIndex={0}>{hostNotice.text}</pre>:hostNotice.state==='loading'?<progress aria-label={t('Loading notices','Chargement des mentions')}/>:<p>{t('No matching linked Go disclosure was packaged.','Aucune mention Go correspondante n’a été intégrée.')}</p>}
      </div>
      <footer><button className="sb" onClick={()=>openNotices(false)}>{t('Back','Retour')}</button></footer>
    </div>
  </Dialog>
  const messages={
    unconfigured:t('No release source is configured for this build. A pinned signing key is required.','Aucune source de mises à jour configurée. Une clé de signature est requise.'),
    error:t('Could not verify the release source. Try again.','Vérification de la source impossible. Réessayez.'),
    available:t('A newer version is available.','Une nouvelle version est disponible.'),
    current:t(channel==='stable'?'No newer stable release was found.':'No newer preview release was found.',channel==='stable'?'Aucune version stable plus récente.':'Aucune préversion plus récente.'),
    unknown:t('This build cannot be compared to the selected channel.','Cette version ne peut pas être comparée au canal choisi.'),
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
        <label htmlFor={noticeId+'-channel'}>{t('Release channel','Canal de version')}</label>
        <select id={noticeId+'-channel'} value={channel} disabled={busy} onChange={e=>{retry(0);show(undefined);stamp(undefined);setChannel(e.target.value==='preview'?'preview':'stable')}}>
          <option value="stable">Stable</option><option value="preview">{t('Preview','Préversion')}</option>
        </select>
        <span>{t('Release source','Source des mises à jour')}</span><strong>{busy?t('Checking…','Vérification…'):!result?t('Not checked','Non vérifiée'):result.state==='unconfigured'?t('Not configured','Non configurée'):result.state==='error'?t('Verification failed','Vérification impossible'):t('Signature verified','Signature vérifiée')}</strong>
      </div>
      {result&&<p role="status" data-state={result.state}>{result.state==='error'&&<CircleAlert size={15} aria-hidden/>}{messages[result.state]} {'version' in result&&result.version}{checkedAt&&<small>{t('Checked at ','Vérifié à ')+checkedAt.toLocaleTimeString(fr?'fr':'en',{hour:'2-digit',minute:'2-digit'})}</small>}</p>}
      {result&&'notes' in result&&result.notes&&<button className="sb" onClick={()=>openNotes(true)}>{t('Release notes','Notes de version')}</button>}
      <div className="ds-update-note"><ShieldCheck size={17} aria-hidden/><small>{native?t('This check reports the available release. It does not install or restart Verso.','Cette vérification indique la version disponible. Elle n’installe ni ne redémarre Verso.'):t('This is the web build. Checking a release does not install a desktop update.','Cette version web ne peut pas installer une mise à jour de l’application de bureau.')}</small></div>
      <footer>
        <button className="sb" onClick={()=>{setNoticeTab('browser');openNotices(true)}}>{t('Third-party notices','Mentions de tiers')}</button>
        <button className="sb" onClick={close}>{t('Close','Fermer')}</button>
        <button className="sb dark" disabled={busy} onClick={()=>retry(n=>n+1)}>
          {busy?t('Checking…','Vérification…'):t('Check for updates','Rechercher des mises à jour')}
        </button>
      </footer>
    </div>
  </Dialog>
}
