import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, MonitorSmartphone } from 'lucide-react'
import { useDisplayMode } from '../workspace/DisplayMode'
import { Dialog } from '../../ui/UI'
import { FormatPreview } from './FormatPreview'
import { CustomCanvas, type CanvasChoice } from './CustomCanvas'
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
  ['animation-3d', '3D animation', 'Animation 3D', 'meet-milo'],
] as const
const mockups = [
  ['website','Website','Site web'],
  ['mobile','Mobile app','Application mobile'],
  ['desktop','Desktop app','Application de bureau'],
  ['free','Free canvas','Toile libre'],
] as const
export type MockupKind = typeof mockups[number][0]

type Props = {
  mockup?: (kind:MockupKind) => void
  custom?: (choice:CanvasChoice) => void
  wizard?: () => void
  resume?: boolean
  modes: Modes
  close: () => void
  choose: (route: Modes[number][0], format?: Starter['format']) => void
}
export function FormatChooser({ modes, close, choose, wizard, resume, custom, mockup }: Props) {
  const { fr, requireAccess } = usePolicy()
  const appearance = useDisplayMode(fr)
  const [section, step] = useState<'formats'|'video'|'mockup'>('formats')
  const [sizing,size] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const previous = useRef(section)
  useLayoutEffect(() => {
    if (previous.current === section) return
    const target = section === 'formats'
      ? previous.current === 'video' ? 'videos' : 'mockup'
      : section === 'video' ? 'video' : 'website'
    panel.current?.querySelector<HTMLButtonElement>(`[data-format="${target}"]`)?.focus()
    previous.current = section
  }, [section])
  const video = section==='video'
  const top = section==='formats'
  const t = (en: string, french: string) => (fr ? french : en)
  const cards = video ? motion : choices.filter(([route]) => modes.some(([id]) => id === route))
  return (<>
    <Dialog
      width={932}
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
      onEscape={top ? undefined : () => step('formats')}
      title={top ? t('New content', 'Nouveau contenu') : video ? t('Video', 'Vidéo') : t('Mockup', 'Maquette')}
      closeLabel={t('Close', 'Fermer')}
    >
      <section className="format-chooser">
        {appearance.warning && <p role="status">{appearance.warning}</p>}
        <p>
          {video
            ? t('Choose how you want to work with motion.', 'Choisissez votre mode de création vidéo.')
            : top ? t('Choose a format to open its editor.', 'Choisissez un format pour ouvrir son éditeur.')
              : t('Choose a starting point for your design.', 'Choisissez un point de départ pour votre maquette.')}
        </p>
        <div className="format-cards" ref={panel}>
          {section==='mockup' && mockup ? mockups.map(([kind,en,french])=>(
            <button type="button" key={kind} data-format={kind} onClick={()=>mockup(kind)}>
              <span className="format-preview art-format" aria-hidden="true"><FormatPreview kind={kind} fr={fr}/></span>
              <strong>{t(en,french)}</strong>
            </button>
          )) : cards.map(([key, en, french, proof]) => {
            const route = choices.find(([id]) => id === key)?.[0] ?? 'videos'
            const format = motion.find(([id]) => id === key)?.[0]
            return (
              <button
                type="button"
                key={key}
                data-format={key}
                data-access={routeKey(route)}
                onClick={() => {
                  if (!requireAccess(routeKey(route))) return
                  if (key === 'videos' && !resume) {
                    step('video')
                    return
                  }
                  choose(route, format)
                }}
              >
                <span className="format-preview art-format" aria-hidden="true">
                  <FormatPreview kind={key} proof={proof} fr={fr}/>
                </span>
                <strong>
                  {t(en, french)}
                  {key === 'videos' && <ChevronRight size={16} />}
                </strong>
              </button>
            )
          })}
          {top && !resume && (mockup ?
            <button type="button" data-format="mockup" data-access="create.mockup" onClick={()=>requireAccess('create.mockup')&&step('mockup')}>
              <span className="format-preview art-format" aria-hidden="true"><FormatPreview kind="mockup" fr={fr}/></span>
              <strong>{t('Mockup','Maquette')}<ChevronRight size={16}/></strong>
            </button> :
            <div className="format-missing">
              <MonitorSmartphone size={27} />
              <strong>{t('Mockup', 'Maquette')}</strong>
              <small>{t('Not available in this build', 'Non disponible dans cette version')}</small>
            </div>
          )}
        </div>
        <footer>
          <button type="button" onClick={() => (top ? close() : step('formats'))}>
            <ArrowLeft size={16} />
            {!top
              ? t('All formats', 'Tous les formats')
              : resume
                ? t('Back', 'Retour')
                : t('Home', 'Accueil')}
          </button>
          {custom && top && !resume && modes.some(([id])=>id==='posters') && (
            <button type="button" data-access="control.size" onClick={()=>{
              if(requireAccess('create.poster') && requireAccess('control.size'))size(true)
            }}>
              {t('Custom size','Sur mesure')}
            </button>
          )}
          {wizard && top && (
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
    {sizing && custom && <CustomCanvas fr={fr} close={()=>size(false)}
      create={choice=>{
        if(requireAccess('create.poster') && requireAccess('control.size'))custom(choice)
      }}/>}
  </>)
}
