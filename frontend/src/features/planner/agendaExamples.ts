import type { AgendaText } from './agendaMessages'
import { type Job, add, zoned } from './agendaModel'

export function examples(today: Date, zone: string, t: AgendaText): Job[] {
  function sample(
    example: string,
    project: string,
    channel: string,
    account: string,
    format: string,
    caption: string,
    day: number,
    hh: number,
    mm: number,
    auto = false,
  ): Job {
    const d = add(today, day)
    d.setHours(hh, mm)
    const offset = zoned(d, zone).getTime() - d.getTime()
    return {
      id: 'sample-' + example,
      example,
      project,
      format,
      channel,
      account,
      caption,
      alt: project,
      scheduledAt: new Date(d.getTime() - offset).toISOString(),
      status: example === 'forma' ? 'draft' : 'queued',
      auto,
    }
  }
  const upcoming = [
    sample(
      'coast',
      t('coastProject'),
      'instagram',
      '@maisonora',
      t('coastFormat'),
      t('coastCaption'),
      0,
      10,
      30,
      true,
    ),
    sample(
      'sound',
      t('soundProject'),
      'linkedin',
      'Aural Studio',
      t('image'),
      t('soundCaption'),
      0,
      14,
      0,
      true,
    ),
    sample(
      'film',
      t('filmProject'),
      'tiktok',
      '@maisonora',
      t('filmFormat'),
      t('filmCaption'),
      1,
      9,
      0,
    ),
    sample(
      'forma',
      t('chairProject'),
      'instagram',
      '@atelierforma',
      t('image'),
      t('chairCaption'),
      1,
      17,
      30,
    ),
  ]
  const past: [number, string, number][] = [
    [-5, 'linkedin', 1],
    [-5, 'instagram', 0],
    [-4, 'tiktok', 2],
    [-3, 'instagram', 3],
    [-3, 'facebook', 0],
    [-2, 'linkedin', 1],
  ]
  const history = past.map(([day, channel, index], i): Job => {
    const row = upcoming[index]
    const date = add(today, day)
    date.setHours(10 + (i % 2) * 4, 30)
    return {
      ...row,
      id: 'past-' + i,
      channel,
      scheduledAt: new Date(2 * date.getTime() - zoned(date, zone).getTime()).toISOString(),
      status: 'published',
    }
  })
  return [...upcoming, ...history]
}
