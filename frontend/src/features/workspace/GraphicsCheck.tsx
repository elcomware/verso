import { useState } from 'react'
import { Gauge } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import { blankContent } from '../creation/blankContent'
import { defaults } from '../animation/timing'
import { studioStarters } from '../video/modePolicy'
import { preferLightStage, useVideoDevice } from '../video/performance/VideoDevice'
import { DeviceRow } from './DeviceRow'
import type { WorkProps } from './Workspace'

export function GraphicsCheck({x,close}:{x:WorkProps;close:()=>void}){
  const {fr,can,enabled,pages}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const {sample,status,checking,blocked,retry}=useVideoDevice('3d',30)
  const [choice,choose]=useState<'full'|'light'>()
  const pass=status==='ready'
  const light=!pass||choice==='light'
  const allowed=can('projects.write')&&enabled('video')&&enabled('video.stage')
  const suitable=allowed&&!checking&&!blocked&&(pass||choice==='light')
  function start(){
    if(!suitable)return
    const doc=blankContent('videos',fr?'fr':'en',pages,x.kits.data.brand||undefined)
    doc.name=t('3D workshop','Atelier 3D')
    doc.format='landscape'
    doc.pages[0].duration=5
    doc.pages[0].timing={...defaults,stage:{...studioStarters.workshop}}
    preferLightStage(light)
    x.newVideo(doc)
    close()
  }
  const label=checking?t('Testing preview…','Test de l’aperçu…'):
    blocked?t('Preview unavailable','Aperçu indisponible'):
    pass?t('Ready','Prêt'):status==='slow'?t('Playback may be slow','Lecture lente possible'):
    t('Test inconclusive','Test non concluant')
  return <Dialog title={t('Choose a 3D preview quality','Choisir la qualité de l’aperçu 3D')}
    width={510} close={close} closeLabel={t('Close','Fermer')}>
    <div className="ds-dialog ds-graphics" data-result={status}>
      <DeviceRow icon={Gauge} title={label} note={sample?.kind==='timed'?
        sample.width+' × '+sample.height+' · '+sample.ms.toFixed(1)+' ms / '+t('frame','image')+' · '+t('target','cible')+' 30 fps':
        t('Test a short 3D scene on this device','Tester une scène en 3D sur cet appareil')}>
        <button className="sb" disabled={checking} onClick={()=>{choose(undefined);retry()}}>{t('Run again','Relancer')}</button>
      </DeviceRow>
      <label><input type="radio" name="quality" checked={light&&(pass||choice==='light')} disabled={checking||blocked}
        onChange={()=>choose('light')}/> {t('Lightweight preview','Aperçu léger')}</label>
      <small>{t('Reduces preview detail. Native stages can use the processor when WebGL 2 is unavailable.',
        'Moins de détails. Le processeur peut afficher les scènes natives sans WebGL 2.')}</small>
      <label><input type="radio" name="quality" checked={!light} disabled={!pass}
        onChange={()=>choose('full')}/> {t('Full preview','Aperçu complet')}</label>
      <small>{t('More detail. Available when the preview meets the frame budget.',
        'Plus de détails. Disponible si le test atteint la cadence cible.')}</small>
      <p>{!allowed?t('3D creation requires project write access and a compatible plan.','La création 3D requiert les droits et une offre compatible.'):
        blocked?t('Close unused applications and retry.','Fermez les applications inutilisées et réessayez.'):
        t('Applies to 3D previews in this session. Export quality stays unchanged.',
          'Pour les aperçus 3D de cette session. La qualité d’export reste inchangée.')}</p>
      <footer>
        <button className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
        <button className="sb dark" data-access="video.stage" disabled={!suitable} onClick={start}>
          {t('Open 3D studio','Ouvrir le studio 3D')}
        </button>
      </footer>
    </div>
  </Dialog>
}
