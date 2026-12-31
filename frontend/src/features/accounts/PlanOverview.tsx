import { DeviceSessions } from './DeviceSessions'
import { useState } from 'react'
import { PlanComparison } from '../plans/PlanComparison'
import { Check, ChevronRight, Layers2, MonitorSmartphone } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import type { Status } from '../plans/Billing'
import './planOverview.css'

type Props = {
  status: Status
  workspace: string
  preview: boolean
  devices: boolean
  refresh: () => Promise<boolean>
  close: () => void
  compare: () => void
  manage: () => void
  toggle: () => void
}

export function PlanOverview({status, workspace, preview, devices, refresh, close, compare, manage, toggle}: Props) {
  const [comparing,setComparing] = useState(false)
  const {fr, plan, enabled, can, pages, videoScenes} = usePolicy()
  const t = (en: string, french: string) => fr ? french : en
  const here = t('This device','Cet appareil')
  const current = status.sessions?.find(s => s.current)
  const usage = status.deviceLimit && status.devicesUsed != null
    ? status.devicesUsed + ' / ' + status.deviceLimit : ''
  const benefits = [
    can('projects.write') && enabled('create.poster') && t('Designs up to '+pages+' pages','Créations de '+pages+' pages maximum'),
    can('projects.write') && enabled('articles') && t('Article editor','Éditeur d’articles'),
    can('projects.write') && enabled('books') && t('Book editor','Éditeur de livres'),
    can('projects.write') && videoScenes > 0 && t('Video up to '+videoScenes+' scenes','Vidéo de '+videoScenes+' scènes maximum'),
    can('jobs.read') && enabled('menu.planner') && t('Publishing schedule','Calendrier de publication'),
  ].filter(Boolean)
  if(devices)return <DeviceSessions status={status} fr={fr} usage={usage} toggle={toggle} account={compare} close={close} refresh={refresh}/>
  return <>
    <Dialog title={t('Your plan','Votre offre')} width={506}
    closeLabel={t('Close','Fermer')} close={close}>
    <div className="plan-overview">
        <div className="po-row">
          <Layers2 size={22}/>
          <span><b>Verso {plan}</b><small>{workspace}</small></span>
          <em>{preview ? t('Preview','Aperçu') : t('Current','Actuelle')}</em>
        </div>
        {benefits.length > 0 && <section>
          <strong>{t('Included in your plan','Inclus dans votre offre')}</strong>
          {benefits.map(text => <div key={String(text)}><Check size={15}/>{text}</div>)}
        </section>}
        <button className="po-row" onClick={usage ? toggle : manage}>
          <MonitorSmartphone size={19}/>
          <span><b>{here}</b><small>{current?.device || status.device || t('Account settings','Paramètres du compte')}</small></span>
          {usage && <em>{t('Devices','Appareils')} · {usage}</em>}<ChevronRight size={16}/>
        </button>
        <footer>
          <button className="sb" onClick={()=>setComparing(true)}>{t('Compare plans','Comparer les offres')}</button>
          <button className="sb dark" onClick={manage}>{t('Manage plan','Gérer l’offre')}</button>
        </footer>
    </div>
    </Dialog>
    {comparing && <PlanComparison close={()=>setComparing(false)} manage={compare}/>}
  </>
}
