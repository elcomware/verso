import { AnnualButton } from './features/packs/PackOffers'
import { usePolicy } from './Policy'
import { Check, FileImage, GalleryHorizontalEnd, Clapperboard, CalendarClock } from 'lucide-react'
import { benefits, frenchBenefits, plans, type Plan } from './plans'
import './plans.css'

const symbols = {
  Free: FileImage,
  Mini: GalleryHorizontalEnd,
  Max: Clapperboard,
  Ultimate: CalendarClock,
}
type Props = {
  current?: Plan
  preview?: (choice: Plan) => void
  compact?: boolean
}
export function PlanList({ current, preview, compact = false }: Props) {
  const { base: matrix, fr } = usePolicy()
  return (
    <section
      className={'studio-plans' + (compact ? ' is-compact' : '')}
      aria-label={fr ? 'Comparer les offres' : 'Plan comparison'}
    >
      {plans.map((name) => {
        const Icon = symbols[name]
        const row = matrix?.[name.toLowerCase()]
        const fallback = (fr ? frenchBenefits : benefits)[name]
        const features = row
          ? [
              row.pages + (fr ? ' pages par création' : ' pages per design'),
              Object.keys(row).filter((k) => k.startsWith('pack.') && row[k]).length +
                (fr ? ' packs sectoriels' : ' industry packs'),
              Object.keys(row)
                .filter((k) => k.startsWith('export.') && k !== 'export.pages' && row[k])
                .map((k) => k.slice(7).toUpperCase())
                .join(', '),
              row['publish.automatic']
                ? fr
                  ? 'Publications programmées'
                  : 'Scheduled posts'
                : row['publish.now']
                  ? fr
                    ? 'Publier maintenant'
                    : 'Post now'
                  : row['publish.manual']
                    ? fr
                      ? 'Partage manuel'
                      : 'Manual handoff'
                    : fr
                      ? 'Export uniquement'
                      : 'Export only',
            ]
          : fallback.features
        const active = name === current
        return (
          <article key={name} data-active={active}>
            <header>
              <Icon size={17} aria-hidden />
              <h3>{name}</h3>
              {active && (
                <b>
                  {preview ? (fr ? 'Aperçu' : 'Previewing') : fr ? 'Offre actuelle' : 'Current plan'}
                </b>
              )}
            </header>
            {!row && <p>{fallback.purpose}</p>}
            <ul>
              {features.map((line) => (
                <li key={line}>
                  <Check size={14} aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
            {!active && !preview && name !== 'Free' && <AnnualButton offerKey={name.toLowerCase()} />}
            {preview && (
              <button
                type="button"
                onClick={() => preview(name)}
                aria-pressed={active}
                disabled={active}
              >
                {fr ? (active ? 'En essai · ' : 'Essayer ') : active ? 'Testing ' : 'Preview '}
                {name}
              </button>
            )}
          </article>
        )
      })}
    </section>
  )
}
