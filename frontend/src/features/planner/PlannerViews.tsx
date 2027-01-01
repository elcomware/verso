import { useRef, type CSSProperties } from 'react'
import { BarChart3, CalendarDays, Clock3, ChevronDown, List, Rows3 } from 'lucide-react'
import { type Job, add, clock, key, phase, statusFilters, label } from './agendaModel'
import { JobImage } from './AgendaPreview'
import type { agendaMessages } from './agendaMessages'
import { Network } from '../../ui/UI'
import { zones } from './ScheduleTools'

export type Mode='calendar'|'agenda'|'all'|'insights'
export type CalendarScope='month'|'week'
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

export function CalendarScopePicker({fr,scope,change}:{fr:boolean;scope:CalendarScope;change:(scope:CalendarScope)=>void}) {
  return <div className="ag-calendar-scope" role="group" aria-label={fr?'Période du calendrier':'Calendar scope'}>
    {(['month','week'] as const).map(id=><button type="button" key={id} aria-pressed={scope===id}
      onClick={()=>change(id)}>{id==='month'?(fr?'Mois':'Month'):(fr?'Semaine':'Week')}</button>)}
  </div>
}

type MonthProps={
  messages:Messages; zone:string; fr:boolean; today:Date; start:Date; week:Date; scope:CalendarScope
  canMove:(job:Job)=>boolean; drop:(job:Job,date:Date)=>void
  rows:(date:Date)=>Job[]; go:(date:Date)=>void; select:(job:Job)=>void
}

export function PlannerMonth({messages,zone,fr,today,start,week,scope,rows,go,select,canMove,drop}:MonthProps){
  const {when,longDay,posts,t}=messages
  const dragging=useRef<Job|null>(null)
  let hasMovable=false
  const monthly=scope==='month'
  const limit=monthly?2:6
  const monthFirst=new Date(start.getFullYear(),start.getMonth(),1,12)
  const leading=(monthFirst.getDay()+6)%7
  const daysInMonth=new Date(start.getFullYear(),start.getMonth()+1,0,12).getDate()
  const cells=monthly?Math.ceil((leading+daysInMonth)/7)*7:7
  return <><div className="ag-month" data-scope={scope} style={{'--calendar-weeks':cells/7} as CSSProperties}>
    {Array.from({length:7},(_,i)=><strong key={i}>{when(add(week,i),{weekday:'short'})}</strong>)}
    {Array.from({length:cells},(_,i)=>{
      const date=add(week,i)
      const jobs=rows(date)
      hasMovable ||= jobs.slice(0,limit).some(canMove)
      return <div className="ag-cell" key={key(date)} data-date={key(date)} data-outside={monthly&&date.getMonth()!==start.getMonth()}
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
          {jobs.length>limit&&<small>+{jobs.length-limit}</small>}
        </button>
        {jobs.slice(0,limit).map(job=><button className="ag-card" key={job.id} data-stage={phase(job)==='scheduled'&&job.status==='queued'&&!job.auto?'reminder':phase(job)}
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
    <span data-stage="reminder">{t('reminder')}</span>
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
