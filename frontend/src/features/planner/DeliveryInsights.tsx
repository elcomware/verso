import { useState } from 'react'
import { ArrowRight, Download } from 'lucide-react'
import { saveBlob } from '../../adapters/platform'
import { Network } from '../../ui/UI'
import { Badge } from './AgendaPreview'
import type { agendaMessages } from './agendaMessages'
import { type Job, dateOf, key, phase } from './agendaModel'

type Props={
  messages: ReturnType<typeof agendaMessages>; fr:boolean; zone:string; items:Job[]
  names:Record<string,string>; queue:()=>void; select:(job:Job)=>void
}

// A verified delivery and a user's manual confirmation are distinct events.
// Never count a replaced job or an unconfirmed attempt as published.
function totals(rows:Job[]){
  const count=(kind:ReturnType<typeof phase>)=>rows.filter(r=>phase(r)===kind).length
  return {
    posted:count('completed'),attention:count('attention'),upcoming:count('scheduled'),
    manual:rows.filter(r=>!r.replacedBy && r.status==='confirmed').length,
    ready:count('ready'),cancelled:count('cancelled'),
  }
}
export function DeliveryInsights({messages,fr,zone,items,names,queue,select}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const [notice,say]=useState('')
  const [month,pick]=useState('')
  const months=[...new Set(items.map(r=>key(dateOf(r,zone)).slice(0,7)))].sort().reverse()
  const filtered=month?items.filter(row=>key(dateOf(row,zone)).startsWith(month)):items
  const data=totals(filtered)
  const attention=filtered.filter(row=>phase(row)==='attention')
  const channels=[...new Set(filtered.map(row=>row.channel))].map(id=>{
    const rows=filtered.filter(row=>row.channel===id)
    return {id,name:names[id]||id,...totals(rows)}
  }).sort((a,b)=>b.posted-a.posted||a.name.localeCompare(b.name))
  const counts=new Map<string,number>()
  for(const row of filtered){
    if(phase(row)!=='completed')continue
    const day=key(dateOf(row,zone))
    counts.set(day,(counts.get(day)||0)+1)
  }
  const daily=month?Array.from({length:new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()},
    (_,i)=>month+'-'+String(i+1).padStart(2,'0')):[...counts.keys()].sort().slice(-31)
  const peak=Math.max(1,...counts.values())
  const exportData=async()=>{
    // Export the aggregate only. Exclude private captions, account IDs and handles.
    const fields=['month','channel','posted','manual_confirmations','upcoming','attention','ready','cancelled']
    const rows=channels.map(row=>[month||'all',row.id.replace(/[^a-z0-9_-]/gi,'').replace(/^-+/,''),row.posted,
      row.manual,row.upcoming,row.attention,row.ready,row.cancelled].join(','))
    try{
      const result=await saveBlob(new Blob([fields.join(',')+'\r\n'+rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}),'verso-deliveries.csv')
      say(messages.t(result==='cancelled'?'cancelledDownload':result==='shared'?'shared':'download'))
    }catch{say(t('Could not save the CSV.','Enregistrement du CSV impossible.'))}
  }
  const metrics=[
    [t('Posted','Publiées'),data.posted,data.manual+' '+t('manual confirmations','confirmations manuelles')],
    [t('Needs attention','À vérifier'),data.attention,data.ready+' '+t('ready to post','prêtes à publier')],
    [t('Upcoming','À venir'),data.upcoming,data.cancelled+' '+t('cancelled or replaced','annulées ou remplacées')],
    [t('Channels','Réseaux'),channels.length,filtered.length+' '+t('releases','publications')],
  ] as const
  return <section className="ag-insights">
    <header>
      <h2>{t('Delivery overview','Bilan des envois')}</h2>
      <select aria-label={t('Schedule month','Mois planifié')} value={month} onChange={e=>{pick(e.target.value);say('')}}>
        <option value="">{t('All months','Tous les mois')}</option>
        {months.map(m=><option key={m} value={m}>{messages.when(new Date(m+'-01T12:00'),{month:'long',year:'numeric'})}</option>)}
        {month&&!months.includes(month)&&<option value={month}>{month}</option>}
      </select>
      <button className="sb" disabled={!channels.length} onClick={exportData}><Download size={15}/>{t('Export CSV','Exporter CSV')}</button>
    </header>
    {notice&&<small role="status">{notice}</small>}
    <dl>{metrics.map(([title,value,info])=><div key={title}><dt>{title}</dt><dd>{value}</dd><small>{info}</small></div>)}</dl>
    <div className="ag-graphs">
      <section><h3>{t('Published posts','Publications envoyées')}</h3>
        <small>{month?t('By scheduled day','Par date planifiée'):t('Last 31 scheduled dates with completed posts','31 dernières dates planifiées avec des envois terminés')}</small>
        {counts.size?<div className="ag-bars">
          {daily.map(d=><div key={d} title={d+' · '+messages.posts(counts.get(d)??0)} aria-label={d+' · '+messages.posts(counts.get(d)??0)}>
            <i style={{height:100*(counts.get(d)||0)/peak+'%'}}/>
            <small>{d.slice(-2)}</small>
          </div>)}
        </div>:<p>{t('No published posts in this selection.','Aucune publication envoyée pour cette sélection.')}</p>}
      </section>
      <section><h3>{t('Posted by channel','Publications par réseau')}</h3>
        {channels.map(c=><div className="ag-count" key={c.id}><Network id={c.id} decorative/>{c.name}
          <meter min={0} max={Math.max(1,data.posted)} value={c.posted} aria-label={c.name}/><b>{c.posted}</b>
        </div>)}
      </section>
    </div>
    <section>
      <header><h3>{t('Needs attention','À vérifier')}</h3><button className="sb" onClick={queue}>{t('Open queue','Ouvrir la file')}<ArrowRight size={14}/></button></header>
      {!attention.length&&<small>{t('No releases need attention.','Aucune publication à vérifier.')}</small>}
      {attention.slice(0,8).map(row=><button key={row.id} className="ag-attention" onClick={()=>select(row)}>
        <Network id={row.channel} decorative/><strong>{row.project}</strong><Badge t={messages.t} row={row}/>
      </button>)}
    </section>
  </section>
}
