import { CalendarDays, List, ListFilter } from 'lucide-react'
import type { AgendaText } from './agendaMessages'

type ScheduleView = 'all' | 'agenda' | 'calendar'

type Props = {
  view: ScheduleView
  onChange: (view: ScheduleView) => void
  empty: boolean
  compact?: boolean
  fr: boolean
  t: AgendaText
}

export function ScheduleViews({ view, onChange, empty, compact, fr, t }: Props) {
  const list = compact && view === 'all' ? 'all' : 'agenda'
  return (
    <div className="ag-switch">
      {!empty && (!compact || view !== 'all') && (
        <button aria-pressed={view === 'all'} onClick={() => onChange('all')}>
          <ListFilter size={16} />{fr ? 'Toutes les dates' : 'All dates'}
        </button>
      )}
      <button aria-pressed={view === list} onClick={() => onChange(list)}>
        <List size={16} />{t('agenda')}
      </button>
      <button aria-pressed={view === 'calendar'} onClick={() => onChange('calendar')}>
        <CalendarDays size={15} />{t('calendar')}
      </button>
    </div>
  )
}
