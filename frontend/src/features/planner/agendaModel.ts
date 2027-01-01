import type { AgendaKey, AgendaText } from './agendaMessages'
import type { Target } from './ConnectedAccounts'
import type { Approval } from './DeliveryApproval'
import type { ArticleRow } from '../articles/articlePlan'

export type Job = {
  article?: string
  styles?:import('./socialSchedule').Piece[]
  target?: Target
  seriesId?: string
  id: string
  project: string
  channel: string
  account: string
  scheduledAt: string
  caption: string
  alt: string
  approval?: Approval
  status:
    | 'awaiting'
    | 'held'
    | 'queued'
    | 'sending'
    | 'manual'
    | 'confirmed'
    | 'cancelled'
    | 'published'
    | 'unknown'
    | 'failed'
    | 'draft'
  auto: boolean
  error?: string
  replacedBy?: string
  receipt?: string
  manualPostLink?: string
  verifiedAt?: string
  retryAt?: string
  checkedAt?: string
  confirmedAt?: string
  example?: string
  format?: string
}
export const socialNames: Record<string, string> = {
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  mastodon: 'Mastodon',
  bluesky: 'Bluesky',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
  x: 'X',
  threads: 'Threads',
  whatsapp: 'WhatsApp',
}
export const statusFilters: Record<string, AgendaKey> = {
  scheduled: 'filterScheduled',
  ready: 'filterReady',
  attention: 'filterAttention',
  completed: 'filterCompleted',
  cancelled: 'filterCancelled',
}
// Articles share the schedule and filters with social deliveries. They always
// keep their own review state and never use a social delivery endpoint.
export function articleJobs(rows:ArticleRow[], now:number): Job[] {
  return rows.flatMap(a=>{
    if(a.kind==='book' || a.status==='draft' || !Number.isFinite(Date.parse(a.scheduledAt))) return []
    const site = a.site.split('/')[2]
    return [{id:'article:'+a.id,article:a.id,project:a.title,channel:'article',format:'Article',
      account:site||a.cms,scheduledAt:a.scheduledAt,caption:a.excerpt,alt:'',auto:false,
      status:a.status==='queued' && Date.parse(a.scheduledAt)<=now?'manual':a.status}]
  })
}
export function phase(row: Job) {
  if (row.replacedBy || row.status === 'cancelled') return 'cancelled'
  if (row.status === 'queued' || row.status === 'sending') return 'scheduled'
  if (row.status === 'manual') return 'ready'
  if (row.status === 'confirmed' || row.status === 'published') return 'completed'
  return 'attention'
}
export function label(row: Job, t: AgendaText) {
  if (row.replacedBy) return t('rescheduled')
  return row.status === 'queued' ? t(row.auto ? 'auto' : 'reminder') : t(row.status)
}
export const endpoint = (entry: Job) => '/api/deliveries/' + encodeURIComponent(entry.id)
const pad = (n: number) => String(n).padStart(2, '0')
export const key = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
export const wall = (d: Date) => key(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
export const add = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12)
export const first = (d: Date) => add(d, -((d.getDay() + 6) % 7))
// The smallest set of complete Monday-start weeks covering the actual
// local calendar month. Shared by the Home widget and Planner full month.
export function monthCellCount(date:Date) {
  const monthFirst=new Date(date.getFullYear(),date.getMonth(),1,12)
  const leading=(monthFirst.getDay()+6)%7
  const daysInMonth=new Date(date.getFullYear(),date.getMonth()+1,0,12).getDate()
  return Math.ceil((leading+daysInMonth)/7)*7
}
export const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
export function zoned(date: Date, zone: string) {
  if (zone === localZone) return date
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  )
  return new Date(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute)
}
export const dateOf = (row: Job, zone: string) => zoned(new Date(row.scheduledAt), zone)
export const clock = (row: Job, zone: string) => wall(dateOf(row, zone)).slice(-5)
