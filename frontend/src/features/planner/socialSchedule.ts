export type RepeatRule = {
  frequency: 'once' | 'daily' | 'weekly' | 'monthly'
  interval: number
  count: number
  days: number[]
  fold: '' | 'earlier' | 'later'
}

export type CalendarDate = { at: Date; wall: string; offset: string }
export type CalendarPlan = {
  rows: CalendarDate[]
  error?: 'time' | 'gap' | 'fold' | 'count' | 'days' | 'short'
  date?: string
}

export const initialRule: RepeatRule = { frequency: 'once', interval: 1, count: 3, days: [], fold: '' }
const dayMS = 86400000
function parts(formatter: Intl.DateTimeFormat, date: Date) {
  const p = Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]))
  return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute
}
const zoneFormatter = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA-u-nu-latn', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
export function wallInZone(date: Date, zone: string) {
  return parts(zoneFormatter(zone), date)
}

// Walk calendar dates in UTC, resolve each local wall time in the selected
// zone, then round-trip it. Never add 24 hours to a previous resolved instant.
export function expandSchedule(
  wall: string,
  zone: string,
  rule: RepeatRule,
  now = Date.now(),
): CalendarPlan {
  const rows: CalendarDate[] = []
  const { frequency, count, interval, days } = rule
  const total = frequency === 'once' ? 1 : count
  if (
    frequency !== 'once' &&
    (!Number.isInteger(total) ||
      total < 2 ||
      total > 31 ||
      !Number.isInteger(interval) ||
      interval < 1 ||
      interval > 12)
  )
    return { rows, error: 'count' }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wall)) return { rows, error: 'time' }
  const start = Date.parse(wall + 'Z')
  if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 16) !== wall)
    return { rows, error: 'time' }
  const base = new Date(start)
  const weekdays = days.length ? days : [base.getUTCDay()]
  if (frequency === 'weekly' && weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    return { rows, error: 'days' }
  try {
    const format = zoneFormatter(zone)
    for (let n = 0; rows.length < total; n++) {
      if (n > 2700) return { rows, error: 'days' }
      let local = new Date(start + n * dayMS)
      if (frequency === 'weekly') {
        const week = Math.floor((n + ((base.getUTCDay() + 6) % 7)) / 7)
        if (week % interval !== 0 || !weekdays.includes(local.getUTCDay())) continue
      }
      if (frequency === 'monthly') {
        local = new Date(start)
        local.setUTCMonth(base.getUTCMonth() + n * interval)
        if (local.getUTCDate() !== base.getUTCDate())
          return { rows, error: 'short', date: wall.slice(8, 10) }
      }
      if (frequency === 'daily') local = new Date(start + n * interval * dayMS)
      if (local.getUTCFullYear() > 9999) return { rows, error: 'time' }
      const text = local.toISOString().slice(0, 16)
      const offsets = new Set<number>()
      for (const delta of [-dayMS, 0, dayMS]) {
        const test = new Date(+local + delta)
        offsets.add(Date.parse(parts(format, test) + 'Z') - test.getTime())
      }
      const candidates = [...offsets]
        .map((off) => new Date(+local - off))
        .filter((v) => parts(format, v) === text)
        .sort((a, b) => +a - +b)
      if (!candidates.length) return { rows, error: 'gap', date: text }
      if (candidates.length > 1 && !rule.fold) return { rows, error: 'fold', date: text }
      const at = candidates[rule.fold === 'later' ? candidates.length - 1 : 0]
      if (+at <= now) return { rows, error: 'time', date: text }
      const minutes = (+local - +at) / 60000
      const pad = (n: number) => String(n).padStart(2, '0')
      const abs = Math.abs(minutes)
      rows.push({
        at,
        wall: text,
        offset: 'UTC' + (minutes < 0 ? '−' : '+') + pad(Math.floor(abs / 60)) + ':' + pad(abs % 60),
      })
    }
  } catch {
    return { rows, error: 'time' }
  }
  return { rows }
}

export type Piece = { mark: 'bold' | 'italic' | 'underline' | 'text'; text: string }
// Formatting is opt-in. Literal asterisks and underscores in old drafts are
// unchanged. Never insert HTML supplied by a user into a preview.
export function formatted(value: string): Piece[] {
  const pieces: Piece[] = []
  const re = /\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*/g
  let end = 0
  for (const match of value.matchAll(re)) {
    if (match.index > end) pieces.push({ mark: 'text', text: value.slice(end, match.index) })
    pieces.push({
      mark: match[1] ? 'bold' : match[2] ? 'underline' : 'italic',
      text: match[1] || match[2] || match[3],
    })
    end = match.index + match[0].length
  }
  if (end < value.length) pieces.push({ mark: 'text', text: value.slice(end) })
  return pieces
}

export function captionText(source: string, rich: boolean) {
  return rich
    ? formatted(source)
        .map((v) => v.text)
        .join('')
    : source
}
