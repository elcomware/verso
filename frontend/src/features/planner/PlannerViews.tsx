import { useRef } from 'react'
import { BarChart3, CalendarDays, Clock3, ChevronDown, List, Rows3 } from 'lucide-react'
import { type Job, add, clock, key, phase, statusFilters, label } from './agendaModel'
import { JobImage } from './AgendaPreview'
import type { agendaMessages } from './agendaMessages'
import { Network } from '../../ui/UI'
import { zones } from './ScheduleTools'

export type Mode='calendar'|'agenda'|'all'|'insights'
type Messages=ReturnType<typeof agendaMessages>
export function PlannerViews({fr,view,set}:{fr:boolean;view:Mode;set:(next:Mode)=>void}) {
  const options=[
    ['calendar',fr?'Calendrier':'Calendar',CalendarDays],
    ['agenda','Agenda',Rows3],
    ['all',fr?'File':'Queue',List],
    ['insights',fr?'Bilan':'Insights',BarChart3],
  ] as const
  return <nav className="ag-mode" aria-label={fr?'Affichage du planning':'Planner views'}>
    {options.map(([id,label,Icon])=><button key={id} aria-pressed={view===id} onClick={()=>set(id)}>
      <Icon size={15}/>{label}
    </button>)}
  </nav>
}

type MonthProps={
  messages:Messages; zone:string; fr:boolean; today:Date; start:Date; week:Date
  canMove:(job:Job)=>boolean; drop:(job:Job,date:Date)=>void
  rows:(date:Date)=>Job[]; go:(date:Date)=>void; select:(job:Job)=>void
}

export function PlannerMonth({messages,zone,fr,today,start,week,rows,go,select,canMove,drop}:MonthProps){
  const {when,longDay,posts,t}=messages
  const dragging=useRef<Job|null>(null)
  let hasMovable=false
  return <><div className="ag-month">
    {Array.from({length:7},(_,i)=><strong key={i}>{when(add(week,i),{weekday:'short'})}</strong>)}
    {Array.from({length:42},(_,i)=>{
      const date=add(week,i)
      const jobs=rows(date)
      hasMovable ||= jobs.slice(0,2).some(canMove)
      return <div className="ag-cell" key={key(date)} data-date={key(date)} data-outside={date.getMonth()!==start.getMonth()}
        onDragOver={event=>{
          if(dragging.current){
            event.preventDefault()
            event.dataTransfer.dropEffect='move'
          }
        }}
        onDrop={event=>{
          const job=dragging.current
          dragging.current=null
          if(!job)return
          event.preventDefault()
          if(canMove(job))drop(job,date)
        }}>
        <button className="ag-day" aria-current={key(date)===key(today)?'date':undefined}
          aria-pressed={key(date)===key(start)} onClick={()=>go(date)}
          aria-label={longDay(date)+', '+posts(jobs.length)}>
          <b>{date.getDate()}</b>
          {jobs.length>2&&<small>+{jobs.length-2}</small>}
        </button>
        {jobs.slice(0,2).map(job=><button className="ag-card" key={job.id} data-stage={phase(job)}
          draggable={canMove(job)}
          onDragStart={event=>{
            if(!canMove(job)){event.preventDefault();return}
            dragging.current=job
            event.dataTransfer.effectAllowed='move'
            event.dataTransfer.setData('application/x-verso-schedule','move')
          }}
          onDragEnd={()=>{dragging.current=null}}
          title={job.project+' · '+label(job,t)}
          aria-label={(fr?'Ouvrir ':'Open ')+job.project+' · '+clock(job,zone)} onClick={()=>{go(date);select(job)}}>
          <span className="ag-thumb"><JobImage row={job} t={t} thumbnail/></span>
          <span>
            <span><Network id={job.channel} decorative/>{clock(job,zone)}</span>
            <b>{job.project}</b>
          </span>
        </button>)}
      </div>
    })}
  </div>
  <div className="ag-legend">
    {Object.entries(statusFilters).map(([id,message])=><span key={id} data-stage={id}>{t(message)}</span>)}
    {hasMovable&&<small>{fr?'Déplacez une publication pour choisir sa date.':'Drag a post to change its date.'}</small>}
  </div></>
}

export function DisplayZone({messages,zone,start,change}:{
  messages:Messages;zone:string;start:Date;change:(value:string)=>void
}) {
  const offset=new Intl.DateTimeFormat(messages.locale,{timeZone:zone,timeZoneName:'shortOffset'})
    .formatToParts(start).find(p=>p.type==='timeZoneName')?.value
  return <label className="ag-zone">
    <Clock3 size={15}/><span>{zone} · {offset}</span><ChevronDown size={13}/>
    <select aria-label={messages.t('zone')} value={zone} onChange={e=>change(e.target.value)}>
      {[...new Set([zone,...zones])].map(v=><option key={v}>{v}</option>)}
    </select>
  </label>
}
