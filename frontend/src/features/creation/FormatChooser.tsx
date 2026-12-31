import { useState } from 'react'
import { ArrowLeft, ChevronRight, MonitorSmartphone } from 'lucide-react'
import { useDisplayMode } from '../workspace/DisplayMode'
import { Dialog } from '../../ui/UI'
import { entries } from '../creative/starterSources'
import { routeKey } from '../plans/catalogue'
import { usePolicy } from '../../app/Policy'
import type { Modes } from './CreationModes'
import type { Starter } from '../creative/official'
import './formatChooser.css'

const choices = [
  ['posters', 'Poster', 'Affiche', 'coastal-forms'],
  ['quick', 'Carousel', 'Carrousel', 'built-for-learning'],
  ['info', 'Infographic', 'Infographie', 'a-greener-city'],
  ['diagrams', 'Diagram', 'Diagramme', 'orbit'],
  ['articles', 'Article', 'Article', 'the-art-of-making-shade'],
  ['books', 'Book', 'Livre', 'open-air-cover'],
  ['videos', 'Video', 'Vidéo', 'in-good-hands'],
] as const
const motion = [
  ['video', 'Edit video', 'Montage vidéo', 'in-good-hands'],
  ['whiteboard', 'Whiteboard', 'Tableau blanc', 'study-notes'],
  ['animation-2d', '2D animation', 'Animation 2D', 'meet-milo'],
  ['animation-3d', '3D animation', 'Animation 3D', 'orbit'],
] as const
type Props = {
  wizard?: () => void
  resume?: boolean
  modes: Modes
  close: () => void
  choose: (route: Modes[number][0], format?: Starter['format']) => void
}
export function FormatChooser({ modes, close, choose, wizard, resume }: Props) {
  const { fr, requireAccess } = usePolicy()
  const appearance = useDisplayMode(fr)
  const [video, step] = useState(false)
  const t = (en: string, french: string) => (fr ? french : en)
  const cards = video ? motion : choices.filter(([route]) => modes.some(([id]) => id === route))
  return (
    <Dialog
      width={936}
      headerActions={
        <div className="format-theme" role="group" aria-label={appearance.title}>
          {appearance.options.map(([mode, Icon, label]) => (
            <button
              key={mode}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={appearance.selected === mode}
              onClick={() => appearance.choose(mode)}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
      }
      close={close}
      onEscape={video ? () => step(false) : undefined}
      title={video ? t('Video', 'Vidéo') : t('New content', 'Nouveau contenu')}
      closeLabel={t('Close', 'Fermer')}
    >
      <section className="format-chooser">
        {appearance.warning && <p role="status">{appearance.warning}</p>}
        <p>
          {video
            ? t('Choose how you want to work with motion.', 'Choisissez votre mode de création vidéo.')
            : t('Choose a format to open its editor.', 'Choisissez un format pour ouvrir son éditeur.')}
        </p>
        <div className="format-cards">
          {cards.map(([key, en, french, proof]) => {
            const route = choices.find(([id]) => id === key)?.[0] ?? 'videos'
            const format = motion.find(([id]) => id === key)?.[0]
            const art = entries.find((e) => e.m.id === 'showcase-' + proof)
            return (
              <button
                type="button"
                key={key}
                data-format={key}
                data-access={routeKey(route)}
                onClick={() => {
                  if (!requireAccess(routeKey(route))) return
                  if (key === 'videos' && !resume) {
                    step(true)
                    return
                  }
                  choose(route, format)
                }}
              >
                <span className="format-preview" aria-hidden="true">
                  {key === 'diagrams' ? (
                    <svg viewBox="0 0 156 110" fill="white" stroke="#344b59" strokeWidth="2">
                      <path d="M40 31h69v48H49V50" fill="none" />
                      <rect x="12" y="18" width="35" height="25" rx="4" />
                      <path d="M69 14l17 17-17 17-17-17z" />
                      <rect x="98" y="18" width="45" height="25" rx="4" />
                      <rect x="27" y="66" width="43" height="26" rx="4" />
                    </svg>
                  ) : (
                    <img src={art?.proof(fr ? 'fr' : 'en')} alt="" />
                  )}
                </span>
                <strong>
                  {t(en, french)}
                  {key === 'videos' && <ChevronRight size={16} />}
                </strong>
              </button>
            )
          })}
          {!video && !resume && (
            <div className="format-missing">
              <MonitorSmartphone size={27} />
              <strong>{t('Mockup', 'Maquette')}</strong>
              <small>{t('Not available in this build', 'Non disponible dans cette version')}</small>
            </div>
          )}
        </div>
        <footer>
          <button type="button" onClick={() => (video ? step(false) : close())}>
            <ArrowLeft size={16} />
            {video
              ? t('All formats', 'Tous les formats')
              : resume
                ? t('Back', 'Retour')
                : t('Home', 'Accueil')}
          </button>
          {wizard && !video && (
            <button
              type="button"
              data-access="wizard"
              onClick={() => requireAccess('wizard') && wizard()}
            >
              {t('Open wizard', 'Ouvrir l’assistant')}
            </button>
          )}
          {!resume && (
            <button type="button" onClick={() => choose('create')}>
              {t('Browse templates', 'Voir les modèles')}
              <ChevronRight size={16} />
            </button>
          )}
        </footer>
      </section>
    </Dialog>
  )
}
