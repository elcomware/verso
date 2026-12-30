import { useState } from 'react'
import { ArrowLeft, ChevronRight, MonitorSmartphone } from 'lucide-react'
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
  modes: Modes
  close: () => void
  choose: (route: Modes[number][0], format?: Starter['format']) => void
}
export function FormatChooser({ modes, close, choose }: Props) {
  const { fr, requireAccess } = usePolicy()
  const [video, step] = useState(false)
  const t = (en: string, french: string) => (fr ? french : en)
  const cards = video ? motion : choices.filter(([route]) => modes.some(([id]) => id === route))
  return (
    <Dialog
      width={960}
      close={close}
      title={video ? t('Video', 'Vidéo') : t('New content', 'Nouveau contenu')}
      closeLabel={t('Close', 'Fermer')}
    >
      <section
        className="format-chooser"
        onKeyDown={(event) => {
          if (video && event.key === 'Escape') {
            event.stopPropagation()
            event.preventDefault()
            step(false)
          }
        }}
      >
        <p>
          {video
            ? t('Choose how you want to work with motion.', 'Choisissez votre mode de création vidéo.')
            : t('Choose a format to get started.', 'Choisissez un format pour commencer.')}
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
                  if (key === 'videos') {
                    step(true)
                    return
                  }
                  choose(route, format)
                }}
              >
                <img src={art?.proof(fr ? 'fr' : 'en')} alt="" />
                <strong>
                  {t(en, french)}
                  {key === 'videos' && <ChevronRight size={16} />}
                </strong>
              </button>
            )
          })}
          {!video && (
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
            {video ? t('All formats', 'Tous les formats') : t('Home', 'Accueil')}
          </button>
          <button type="button" onClick={() => choose('create')}>
            {t('Browse templates', 'Voir les modèles')}
            <ChevronRight size={16} />
          </button>
        </footer>
      </section>
    </Dialog>
  )
}
