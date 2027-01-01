import { ChevronDown, ChevronLeft, ChevronRight, ListFilter } from 'lucide-react'
import { add, key, statusFilters } from './agendaModel'
import type { AgendaText } from './agendaMessages'

type DateProps = {
  t: AgendaText
  start: Date
  today: Date
  calendar: boolean
  rangeStart?: Date
  when: (date: Date, options: Intl.DateTimeFormatOptions) => string
  go: (date: Date) => void
  move: (steps: number) => void
}

export function DateNavigation({ t, start, when, go, today, calendar, rangeStart, move }: DateProps) {
  const end = rangeStart && add(rangeStart,6)
  const title = rangeStart && end
    ? when(rangeStart,{day:'numeric',month:'short',...(rangeStart.getFullYear()!==end.getFullYear()?{year:'numeric' as const}:{})})+
      ' – '+when(end,{day:'numeric',month:'short',year:'numeric'})
    : when(start,{month:'long',year:'numeric'})
  return <>
    <label className="ag-date">
      <strong>{title}</strong>
      <ChevronDown size={16} />
      <input
        aria-label={t('goToDate')}
        type="date"
        value={key(start)}
        onChange={(e) => {
          const date = new Date(e.target.value + 'T12:00')
          if (Number.isFinite(+date)) go(date)
        }}
      />
    </label>
    <button
      aria-label={calendar ? t('previousMonth') : t('previousWeek')}
      className="iconbtn"
      onClick={() => move(-1)}
    >
      <ChevronLeft size={15} />
    </button>
    <button
      aria-label={calendar ? t('nextMonth') : t('nextWeek')}
      className="iconbtn"
      onClick={() => move(1)}
    >
      <ChevronRight size={15} />
    </button>
    <button className="sb small" onClick={() => go(today)}>
      {t('today')}
    </button>
  </>
}

type FilterProps = {
  t: AgendaText
  filterName: string
  accounts: Map<string,string>
  names: Record<string,string>
  filter: string
  status: string
  hasQueue: boolean
  onFilter: (value: string) => void
  onStatus: (value: string) => void
}

export function ChannelFilters({ t, filterName, accounts, names, filter, status, hasQueue, onFilter, onStatus }: FilterProps) {
  return <>
    <label className="ag-filter">
      <ListFilter size={16} />
      <span title={filterName}>{filterName}</span>
      <ChevronDown size={15} />
      <select
        aria-label={t('channel')}
        value={filter}
        onChange={(e) => {
          onFilter(e.target.value)
        }}
      >
        <option value="">{t('allChannels')}</option>
        {accounts.size > 0 && (
          <optgroup label={t('accounts')}>
            {[...accounts].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </optgroup>
        )}
        {Object.entries(names).map(([c, name]) => (
          <option key={c} value={c}>
            {name}
          </option>
        ))}
      </select>
    </label>
    {hasQueue && (
      <label className="ag-filter ag-status">
        <span>{t(statusFilters[status] || 'allStatuses')}</span>
        <ChevronDown size={15} />
        <select
          aria-label={t('deliveryStatus')}
          value={status}
          onChange={(e) => {
            onStatus(e.target.value)
          }}
        >
          <option value="">{t('allStatuses')}</option>
          {Object.entries(statusFilters).map(([id, key]) => (
            <option key={id} value={id}>
              {t(key)}
            </option>
          ))}
        </select>
      </label>
    )}
  </>
}

type PageProps = {
  t: AgendaText
  fr: boolean
  position: number
  perPage: number
  total: number
  pageCount: number
  offset: number
  shown: number
  onPage: (index: number) => void
  onSize: (size: number) => void
}

export function ReleasePages({ t, fr, position, perPage, total, pageCount, offset, shown, onPage, onSize }: PageProps) {
  return (
    <nav className="ag-pages" data-jump={pageCount>5} aria-label={fr?'Pages du calendrier':'Release pages'}>
      <span aria-live="polite">{offset+1}–{offset+shown} {fr?'sur':'of'} {total}</span>
      <label><select data-access="action.planner.releases_per_page" aria-label={fr?'Publications par page':'Releases per page'} value={perPage}
        onChange={e=>{onSize(+e.target.value)}}>
        {[6,12,24,48].map(size=><option key={size} value={size}>{size} / page</option>)}
      </select></label>
      {pageCount>1&&<div className="ag-turn">
        <button className="iconbtn" aria-label={t('earlier')} disabled={!position}
          onClick={()=>{onPage(position-1)}}><ChevronLeft size={16}/></button>
        {Array.from({length:Math.min(5,pageCount)},(_,i)=>Math.max(0,Math.min(pageCount-5,position-2))+i)
          .map(i=><button key={i} aria-current={i===position?'page':undefined}
            aria-label={'Page '+(i+1)} onClick={()=>{onPage(i)}}>{i+1}</button>)}
        <button className="iconbtn" aria-label={t('later')} disabled={position>=pageCount-1}
          onClick={()=>{onPage(position+1)}}><ChevronRight size={16}/></button>
      </div>}
      {pageCount>5&&<label>Page <input type="number" min={1} max={pageCount} key={position}
        aria-label={fr?'Aller à la page':'Go to page'} defaultValue={position+1}
        onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
        onBlur={e=>{
          const n=e.target.valueAsNumber
          if(Number.isInteger(n)&&n>=1&&n<=pageCount){onPage(n-1)}
          else e.target.value=String(position+1)
        }}/> / {pageCount}</label>}
    </nav>
  )
}
