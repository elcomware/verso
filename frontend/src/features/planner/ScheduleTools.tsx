import { type RefObject } from 'react'
import { Bold, Italic, List, Underline } from 'lucide-react'
import { expandSchedule, formatted, type CalendarPlan, type RepeatRule } from './socialSchedule'
import './scheduleTools.css'
import { StyledCaption } from '../../StyledCaption'

type CopyProps = {
  value: string
  rich: boolean
  set: (value: string, rich: boolean) => void
  field: RefObject<HTMLTextAreaElement | null>
  fr: boolean
  busy: boolean
}
export function CaptionTools({ value, rich, set, field, fr, busy }: CopyProps) {
  const t = (en: string, f: string) => (fr ? f : en)
  function wrap(symbol: string) {
    const node = field.current
    if (!node) return
    let a = node.selectionStart,
      b = node.selectionEnd
    if (symbol === '• ') {
      a = value.lastIndexOf('\n', a - 1) + 1
      set(value.slice(0, a) + '• ' + value.slice(a, b).split('\n').join('\n• ') + value.slice(b), rich)
    } else {
      const selection = value.slice(a, b) || t('Text', 'Texte')
      set(value.slice(0, a) + symbol + selection + symbol + value.slice(b), true)
      b = a + selection.length
    }
    requestAnimationFrame(() => {
      node.focus()
      node.setSelectionRange(a + symbol.length, b + symbol.length)
    })
  }
  return (
    <div className="sp-tools">
      <div className="sp-inline">
        {(
          [
            [Bold, '**', t('Bold', 'Gras')],
            [Italic, '*', t('Italic', 'Italique')],
            [Underline, '__', t('Underline', 'Souligné')],
            [List, '• ', t('Bullets', 'Liste')],
          ] as const
        ).map(([Icon, s, label]) => (
          <button
            type="button"
            key={s}
            disabled={busy}
            title={label}
            aria-label={label}
            onClick={() => wrap(s)}
          >
            <Icon size={15} />
          </button>
        ))}
        {rich && (
          <button type="button" disabled={busy} onClick={() => set(value, false)}>
            {t('Show literally', 'Afficher tel quel')}
          </button>
        )}
      </div>
      {rich && (
        <>
          <StyledCaption
            key={value}
            parts={formatted(value)}
            fr={fr}
            copyLabel={t('Copy formatted draft', 'Copier le texte enrichi')}
          />
          <p className="ep-note">
            {t(
              'Manual posts keep this formatting for copying. Automatic delivery and custom captions use plain text.',
              'Les envois manuels conservent le style à copier. Les envois automatiques et légendes personnalisées utilisent le texte brut.',
            )}
          </p>
        </>
      )}
    </div>
  )
}

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const zones = [
  ...new Set([localZone, 'UTC', 'Africa/Lome', ...(Intl.supportedValuesOf?.('timeZone') ?? [])]),
]
type Props = {
  fr: boolean
  busy: boolean
  zone: string
  changeZone: (zone: string) => void
  rule: RepeatRule
  setRule: (r: RepeatRule) => void
  when: string
  destinations: number
}

export function issue(plan: CalendarPlan, fr: boolean) {
  const message = {
    count: [
      'Use 2–31 posts with an interval of 1–12.',
      'Prévoyez 2 à 31 publications à un intervalle de 1 à 12.',
    ],
    gap: [
      'This time does not exist in this zone. Choose a different time.',
      'Cette heure n’existe pas dans ce fuseau. Changez l’heure.',
    ],
    fold: [
      'This clock time occurs twice. Choose which time to use.',
      'Cette heure existe deux fois. Sélectionnez une occurrence.',
    ],
    short: [
      'A month is missing this date. Choose an earlier day.',
      'Un mois ne contient pas cette date. Choisissez un jour antérieur.',
    ],
    time: ['Choose a valid future time.', 'Sélectionnez une date future valide.'],
    days: ['Choose weekdays.', 'Choisissez les jours.'],
  }
  return plan.error
    ? [message[plan.error][Number(fr)], plan.date?.replace('T', ' ')].filter(Boolean).join(' · ')
    : ''
}
export function RepeatControls({ fr, busy, zone, changeZone, rule, setRule, when, destinations }: Props) {
  const t = (en: string, f: string) => (fr ? f : en)
  const preview = expandSchedule(when, zone, rule)
  const update = (changes: Partial<RepeatRule>) => setRule({ ...rule, ...changes })
  const fallback = new Date(when + 'Z').getUTCDay()
  const chosen = rule.days.length ? rule.days : [fallback]
  return (
    <fieldset className="sp-repeat" disabled={busy}>
      <label>
        {t('Time zone', 'Fuseau horaire')}
        <select value={zone} onChange={(e) => changeZone(e.target.value)}>
          {[...new Set([zone, ...zones])].map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
      <label>
        {t('Frequency', 'Fréquence')}
        <select
          value={rule.frequency}
          onChange={(e) => update({ frequency: e.target.value as RepeatRule['frequency'], fold: '' })}
        >
          <option value="once">{t('Once', 'Une fois')}</option>
          <option value="daily">{t('Daily', 'Chaque jour')}</option>
          <option value="weekly">{t('Weekly', 'Chaque semaine')}</option>
          <option value="monthly">{t('Monthly', 'Chaque mois')}</option>
        </select>
      </label>
      {rule.frequency !== 'once' && (
        <>
          {rule.frequency === 'weekly' && (
            <div className="sp-days">
              <span>{t('Repeat on or after the first date', 'Répéter à partir de la date de début')}</span>
              <div>
                {[1, 2, 3, 4, 5, 6, 0].map((day, i) => (
                  <button
                    type="button"
                    key={day}
                    aria-pressed={chosen.includes(day)}
                    onClick={() => {
                      const days = chosen.includes(day) ? chosen.filter((d) => d !== day) : [...chosen, day]
                      if (days.length) update({ days })
                    }}
                  >
                    {
                      (fr
                        ? ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']
                        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])[i]
                    }
                  </button>
                ))}
              </div>
            </div>
          )}
          <label>
            {t('Interval', 'Intervalle')} ·{' '}
            {
              { daily: t('days', 'jours'), weekly: t('weeks', 'semaines'), monthly: t('months', 'mois') }[
                rule.frequency
              ]
            }
            <input
              type="number"
              min={1}
              max={12}
              value={rule.interval || ''}
              required
              onChange={(e) => update({ interval: Number(e.target.value) })}
            />
          </label>
          <label>
            {t('Posts per account', 'Publications par compte')}
            <input
              type="number"
              min={2}
              max={31}
              value={rule.count || ''}
              required
              onChange={(e) => update({ count: Number(e.target.value) })}
            />
          </label>
        </>
      )}
      {(preview.error === 'fold' || rule.fold) && (
        <label className="sp-wide">
          {t('Repeated clock time', 'Heure répétée')}
          <select
            value={rule.fold}
            onChange={(e) => update({ fold: e.target.value as RepeatRule['fold'] })}
          >
            <option value="">{t('Choose', 'Choisir')}</option>
            <option value="earlier">{t('First occurrence', 'Première occurrence')}</option>
            <option value="later">{t('Second occurrence', 'Seconde occurrence')}</option>
          </select>
        </label>
      )}
      {preview.error && <p className="ep-error sp-wide">{issue(preview, fr)}</p>}
      {rule.frequency !== 'once' && !preview.error && (
        <div className="sp-dates sp-wide">
          <b>
            {preview.rows.length * destinations} {t('individual approvals', 'validations individuelles')}
          </b>
          <ol>
            {preview.rows.map(({ at, wall, offset }) => (
              <li key={wall}>
                <time dateTime={at.toISOString()}>{wall.replace('T', ' · ')}</time>
                <small>{offset}</small>
              </li>
            ))}
          </ol>
          <p className="ep-note">
            {t(
              'Each account and date needs a separate approval.',
              'Chaque compte et chaque date exigent leur propre validation.',
            )}
          </p>
        </div>
      )}
    </fieldset>
  )
}
