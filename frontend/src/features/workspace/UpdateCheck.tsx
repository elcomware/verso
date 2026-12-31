import {useEffect,useState} from 'react'
import {MonitorSmartphone} from 'lucide-react'
import {native,desktop} from '../../adapters/platform'
import {Dialog} from '../../ui/UI'
import {DeviceRow} from './DeviceRow'
import {checkRelease} from './updateManifest'

declare const __VERSO_BUILD__: string
export const buildId=typeof __VERSO_BUILD__==='string'?__VERSO_BUILD__:'development'

export function UpdateCheck({fr,close}:{fr:boolean;close:()=>void}){
  const t=(en:string,french:string)=>fr?french:en
  const [attempt,retry]=useState(0)
  const [result,show]=useState<Awaited<ReturnType<typeof checkRelease>>|{state:'error'}>()
  useEffect(()=>{
    if(!attempt)return
    const request=new AbortController()
    const timeout=setTimeout(()=>request.abort(),8000)
    let live=true
    show(undefined)
    void checkRelease(buildId,request.signal)
      .then(value=>{if(live)show(value)})
      .catch(()=>{if(live)show({state:'error'})})
      .finally(()=>clearTimeout(timeout))
    return ()=>{live=false;clearTimeout(timeout);request.abort()}
  },[attempt])
  const messages={
    unconfigured:t('No release source is configured for this build.','Aucune source de mises à jour configurée.'),
    error:t('Could not verify the release source. Try again.','Vérification de la source impossible. Réessayez.'),
    available:t('A newer version is available.','Une nouvelle version est disponible.'),
    current:t('No newer stable release was found.','Aucune version stable plus récente.'),
    unknown:t('This build cannot be compared to a stable version.','Cette version ne peut pas être comparée au canal stable.'),
  }
  const busy=attempt!==0&&!result
  return <Dialog title={t('About Verso','À propos de Verso')} width={470} close={close} closeLabel={t('Close','Fermer')}>
    <div className="ds-dialog ds-updates">
      <DeviceRow icon={MonitorSmartphone} title="Verso" note={buildId}>
        <small>{desktop?t('Desktop','Ordinateur'):native?'Mobile':'Web'}</small>
      </DeviceRow>
      <DeviceRow title={t('Release channel','Canal de diffusion')} note={result?.state==='unconfigured'?t('Not configured','Non configuré'):'Stable'}/>
      {result&&<p role="status">{messages[result.state]} {'version' in result&&result.version}</p>}
      <footer>
        <button className="sb" onClick={close}>{t('Close','Fermer')}</button>
        <button className="sb dark" disabled={busy} onClick={()=>retry(n=>n+1)}>
          {busy?t('Checking…','Vérification…'):t('Check for updates','Rechercher des mises à jour')}
        </button>
      </footer>
    </div>
  </Dialog>
}
