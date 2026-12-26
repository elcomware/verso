import { Check, FileImage, GalleryHorizontalEnd, Clapperboard, CalendarClock } from 'lucide-react'
import { benefits, plans, type Plan } from './plans'
import './plans.css'

const symbols = { Free: FileImage, Mini: GalleryHorizontalEnd, Max: Clapperboard, Ultimate: CalendarClock }
type Props = {
  current?: Plan
  preview?: (choice: Plan) => void
  compact?: boolean
}
export function PlanList({ current, preview, compact = false }: Props) {
  return (
    <section className={'studio-plans' + (compact ? ' is-compact' : '')} aria-label="Plan comparison">
      {plans.map((name) => {
        const Icon = symbols[name]
        const active = name === current
        return (
          <article key={name} data-active={active}>
            <header>
              <Icon size={17} aria-hidden />
              <h3>{name}</h3>
              {active && <b>{preview ? 'Previewing' : 'Current plan'}</b>}
            </header>
            <p>{benefits[name].purpose}</p>
            <ul>
              {benefits[name].features.map((line) => (
                <li key={line}><Check size={14} aria-hidden />{line}</li>
              ))}
            </ul>
            {preview && (
              <button type="button" onClick={() => preview(name)} aria-pressed={active} disabled={active}>
                {active ? 'Testing ' : 'Preview '}{name}
              </button>
            )}
          </article>
        )
      })}
    </section>
  )
}
