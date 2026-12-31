import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Gauge, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { Dialog } from '../../../ui/UI'
import { assessPreview, checkPreview, type DeviceSample, type VideoMode } from './check'
import './device.css'

type ByMode<T>=Partial<Record<VideoMode,T>>

// Session preference affects only new previews, never the saved stage or export.
let preferLight = false
export function preferLightStage(light:boolean){preferLight=light}

export function useVideoDevice(mode:VideoMode,fps=24) {
  const [reports,setReports]=useState<ByMode<DeviceSample>>({})
  const [choice,setChoice]=useState<ByMode<boolean>>(()=>preferLight?{'3d':true}:{})
  const sample=reports[mode]
  useEffect(()=>{
    if(mode==='edit'||sample) return
    const request=new AbortController()
    void checkPreview(mode,request.signal,undefined,fps).then(result=>{
      if(!request.signal.aborted) setReports(existing=>({...existing,[mode]:result}))
    })
    return ()=>request.abort()
  },[mode,sample,fps])

  const status=assessPreview(mode,sample,fps)
  const blocked=status==='unavailable'
  const checking=status==='checking'
  const light=choice[mode]??(checking||status==='slow'||status==='unknown')
  function retry(){
    setReports(existing=>({...existing,[mode]:undefined}))
    setChoice(existing=>({...existing,[mode]:undefined}))
  }
  function setLight(value:boolean){setChoice(existing=>({...existing,[mode]:value}))}
  const stageSample=reports['3d']
  const stageLight=choice['3d']??(stageSample ? assessPreview('3d',stageSample,fps)!=='ready' : mode==='3d')
  const cpuPreview=stageLight && stageSample?.kind==='timed' && !!stageSample.cpuMs && stageSample.cpuMs<stageSample.ms*.8
  return {mode,status,light,blocked,checking,sample,fps,retry,setLight,stageLight,cpuPreview}
}

type Device=ReturnType<typeof useVideoDevice>

export function VideoDevice({device,fr}:{device:Device;fr:boolean}) {
  const {mode,light,blocked,status,sample,checking,fps}=device
  const [details,show]=useState(false)
  const [seen,mark]=useState<ByMode<DeviceSample>>({})
  const warning=blocked||status==='slow'||status==='unknown'
  const fresh=warning&&sample!==seen[mode]
  const open=details||(fresh&&blocked)
  const notice=fresh&&!open
  useEffect(()=>{show(false)},[mode])
  useEffect(()=>{
    if(!notice) return
    const timer=window.setTimeout(()=>mark(old=>({...old,[mode]:sample})),12000)
    return ()=>window.clearTimeout(timer)
  },[mode,notice,sample])
  if(mode==='edit') return null
  function dismiss(){
    show(false)
    mark(old=>({...old,[mode]:sample}))
  }
  const t=(en:string,french:string)=>fr?french:en
  const name=mode==='3d'?t('3D Studio','Studio 3D'):mode==='animate'?t('2D animation','Animation 2D'):t('Doodle','Dessin animé')
  const title=t('Preview performance','Performances de l’aperçu')
  const state=checking?t('Checking preview…','Test de l’aperçu…')
    :blocked?t('Preview unavailable','Aperçu indisponible')
    :status==='unknown'?t('Test inconclusive','Test non concluant')
    :status==='slow'?t('Playback may be slow','La lecture peut être lente')
    :t('Preview test passed','Test de l’aperçu réussi')
  const advice=blocked?t('Verso could not open a drawing surface. Close unused apps, restart Verso and try again.',
    'Impossible de créer une surface de dessin. Fermez les applications inutilisées, redémarrez Verso et réessayez.')
    :status==='unknown'?t('We could not measure this device. You can still try playback.',
      'Mesure impossible sur cet appareil. Vous pouvez quand même essayer la lecture.')
    :status==='slow'?t('Some frames may be skipped during playback. A lighter preview can help.',
      'La lecture peut sauter des images. Un aperçu allégé peut aider.')
    :t('Complex scenes may take longer than this sample.','Les scènes complexes peuvent demander plus de temps.')
  const close=t('Close','Fermer')
  const icon=warning?<TriangleAlert aria-hidden size={16}/>:<Gauge aria-hidden size={16}/>
  const label=title+' · '+state
  return <>
    <button type="button" className="pv-device" title={label} aria-label={label}
      data-state={status} aria-haspopup="dialog" onClick={()=>show(true)}>{icon}</button>
    {notice&&<div className="pv-device-tip" role="status">
      <button type="button" onClick={()=>show(true)} title={t('View requirements','Voir les prérequis')}>
        <span>{state}{light&&t(' · Light preview on',' · Aperçu allégé')}</span>
        <strong>{t('Details','Détails')}</strong>
      </button>
      <button type="button" aria-label={close} onClick={dismiss}><X size={16}/></button>
    </div>}
    {open&&createPortal(<Dialog title={title} width={458} close={dismiss} closeLabel={close}>
      <div className="pv-device-body">
        <section aria-live="polite">
          <strong>{icon} {name} · {state}</strong>
          {sample?.kind==='timed'&&<p>{sample.width} × {sample.height} · {Math.max(1,Math.round(sample.ms))} {t('ms per frame','ms par image')}</p>}
          {!checking&&<p>{advice}</p>}
          {mode==='3d'&&device.cpuPreview&&sample?.kind==='timed'&&sample.cpuMs&&<p>
            {t('Using the faster processor preview','Aperçu plus rapide sur le processeur')} · {Math.max(1,Math.round(sample.cpuMs))} {t('ms per frame','ms par image')}
          </p>}
        </section>
        <dl>
          <dt>{t('Minimum','Minimum')}</dt>
          <dd>{t('Working Canvas 2D graphics.','Prise en charge de Canvas 2D.')}
            {mode==='3d'&&t(' Verso can use your processor without WebGL 2.',' Le processeur peut prendre le relais sans WebGL 2.')}</dd>
          <dt>{t('Recommended','Recommandé')}</dt>
          <dd>{mode==='3d'?t('Hardware acceleration with WebGL 2. ','Accélération graphique avec WebGL 2. '):''}
            {t('Aim for ','Visez ')}{Math.round(1000/fps)} {t('ms or less per frame at ','ms par image ou moins à ')}{fps} {t('fps.','i/s.')}</dd>
        </dl>
        {!blocked&&<label><input type="checkbox" checked={light} disabled={checking} onChange={e=>device.setLight(e.target.checked)}/>
          <span>{t('Use lighter playback','Alléger la lecture')}
            <small>{t('Verso adjusts preview detail as you work. Exports keep every frame at the chosen size.','Verso adapte la qualité de l’aperçu. L’export conserve chaque image au format choisi.')}</small>
          </span>
        </label>}
        <footer>
          <button type="button" className="sb" disabled={checking} onClick={device.retry}><RefreshCw size={14}/>{t('Test again','Refaire le test')}</button>
          <button type="button" className="sb dark" onClick={dismiss}>{blocked?close:t('Continue','Continuer')}</button>
        </footer>
      </div>
    </Dialog>,document.body)}
  </>
}
