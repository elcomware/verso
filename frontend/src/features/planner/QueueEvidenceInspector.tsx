import { CalendarClock, LockKeyhole, Settings2, X } from 'lucide-react'
import { useId } from 'react'
import { Badge, JobImage } from './AgendaPreview'
import { agendaMessages } from './agendaMessages'
import { clock, dateOf, type Job } from './agendaModel'
import { DeliveryEvidence, deliveryEvidenceTitle } from './DeliveryEvidence'
import { deliveryDestination } from './deliveryDestination'
import type { Locale } from '../projects/model'

type Props={
  row:Job
  lang:Locale
  zone:string
  publish:boolean
  scheduling:boolean
  close:()=>void
  manage:()=>void
  id:string
}

/** Read-only evidence beside the wide Queue. All delivery-changing workflows
 * remain in the existing modal, which retains focus and confirmation guards. */
export function QueueEvidenceInspector({row,lang,zone,publish,scheduling,close,manage,id}:Props){
  const fr=lang==='fr'
  const {t,longDay,dateTime}=agendaMessages(lang)
  const heading=useId()
  const txt=(en:string,french:string)=>fr?french:en
  const title=deliveryEvidenceTitle(row,fr)
  if(!title)return null
  const action=publish||scheduling?({
    held:txt('Review held delivery','Vérifier l’envoi suspendu'),
    manual:txt('Manage manual post','Gérer la publication manuelle'),
    failed:txt('Review failure','Vérifier l’échec'),
  } as Partial<Record<Job['status'],string>>)[row.status]||t('details'):t('details')
  const approval=row.approval
  const destination=deliveryDestination(row,fr)
  return <aside id={id} aria-label={txt('Selected delivery','Publication sélectionnée')}
    className="ag-preview ag-inspector" onKeyDown={event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close()}
    }}>
    <header className="ag-preview-head">
      <h2 id={heading}>{title}</h2>
      <button className="iconbtn" aria-label={t('close')} onClick={close}><X size={18}/></button>
    </header>
    <section className="ag-release ag-inspector-body" aria-labelledby={heading} data-proof={row.status} data-view="actions" tabIndex={0}>
      <div className="ag-summary">
        <div>
          <strong>{row.project}</strong>
          <div className="ag-destination-summary"><small>{destination.summary}</small><small>{destination.provenance}</small></div>
        </div>
        <Badge t={t} row={row}/>
      </div>
      <div className="ag-when"><CalendarClock size={16}/>
        <time dateTime={row.scheduledAt}>{longDay(dateOf(row,zone))} · {clock(row,zone)} · {zone}</time>
      </div>
      {row.status!=='held'?<div className="ag-proof-image"><JobImage t={t} row={row}/></div>:
        <div className="ag-hold-preview"><LockKeyhole size={24} aria-hidden="true"/>
          <strong>{txt('Saved output unavailable','Contenu enregistré indisponible')}</strong>
          <small>{txt('A held delivery cannot be previewed or downloaded.','Un envoi suspendu ne peut être ni visualisé ni téléchargé.')}</small>
        </div>}
      <p className="ag-caption">{row.caption||t('noCaption')}</p>
      <DeliveryEvidence row={row} fr={fr} publish={publish}/>
      {approval&&<dl className="ag-inspector-approval">
        <div><dt>{txt('Local revision','Révision locale')}</dt><dd>{approval.revision}</dd></div>
        {approval.approvedAt&&<div>
          <dt>{approval.invalidatedAt?txt('Previous local approval','Approbation locale précédente'):txt('Local approval','Approbation locale')}</dt>
          <dd>{approval.approver} · {dateTime(approval.approvedAt)}</dd>
        </div>}
        {approval.invalidatedAt&&<div>
          <dt>{txt('Review invalidated','Validation invalidée')}</dt><dd>{dateTime(approval.invalidatedAt)}</dd>
        </div>}
      </dl>}
    </section>
    <footer className="ag-inspector-footer">
      <button className="sb dark ag-inspector-manage" onClick={manage}><Settings2 size={16}/>{action}</button>
    </footer>
  </aside>
}
