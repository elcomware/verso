import { AnnualButton } from '../packs/PackOffers'
import { packs, canUse } from '../catalog/guidedProjects'
import { policy, usePolicy } from '../../app/Policy'
import { Check, FileImage, GalleryHorizontalEnd, Clapperboard, CalendarClock } from 'lucide-react'
import { features as modules } from '../../app/release'
import { plans, type Plan } from './plans'
import { componentPacks } from './buildAccess'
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
        const rights = policy(name, matrix)
        const { enabled } = rights
        const formats = ['png','jpg','webp','pdf','zip','mp4']
          .filter(kind => rights.exportable(kind, 1)).join(', ').toUpperCase()
        const features = [
          rights.pages + (fr ? ' pages par création' : ' pages per design'),
          enabled('packs') && packs.filter(pack => canUse(pack,name,rights.matrix)).length +
            (fr ? ' packs sectoriels' : ' industry packs'),
          enabled('packs') && enabled('tool.graphics') && Object.entries(componentPacks)
            .filter(([pack, minimum]) => enabled('pack.' + pack, minimum))
            .map(([pack]) => pack).join(', '),
          formats,
          enabled('agent') && 'Verso Agent',
          [enabled('articles') && 'Articles', enabled('books') && (fr ? 'Livres' : 'Books'),
            enabled('video') && (fr ? 'Vidéo' : 'Video')].filter(Boolean).join(', '),
          modules.planner && (enabled('publish.automatic','Ultimate')
            ? fr ? 'Publications programmées' : 'Scheduled posts'
            : enabled('publish.now','Ultimate')
              ? fr ? 'Publier maintenant' : 'Post now'
              : enabled('publish.manual') && (fr ? 'Partage manuel' : 'Manual handoff')),
        ].filter(Boolean)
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
            {!matrix && name === 'Free' && <p>{fr ? 'Créer vos publications du quotidien' : 'Create everyday posts'}</p>}
            <ul>
              {features.map((line) => (
                <li key={String(line)}>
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
