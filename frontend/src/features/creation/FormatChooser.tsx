import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronRight, Lightbulb, Maximize, MonitorSmartphone, MessageSquareText } from 'lucide-react'
import { useDisplayMode } from '../workspace/DisplayMode'
import { Dialog } from '../../ui/UI'
import { FormatPreview } from './FormatPreview'
import { CustomCanvas, type CanvasChoice } from './CustomCanvas'
import { routeKey } from '../plans/catalogue'
import { usePolicy } from '../../app/Policy'
import type { Modes } from './CreationModes'
import type { Starter } from '../creative/official'
import { entries } from '../creative/starterSources'
import { useFeaturedStarter, type FeaturedStarterContext } from '../workspace/featuredStarter'
import './formatChooser.css'
import { CategoryIcon, categoryColor, formatCategory } from '../../ui/CategoryIcon'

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

const quickOrder=['posters','quick','info','diagrams','videos','whiteboard','animation-2d','animation-3d','articles','books'] as const
const quickFeatured=['showcase-coastal-forms','showcase-room-to-grow']
  .map(id=>entries.find(e=>e.m.id===id)).filter(e=>e!==undefined)

function QuickStarters({featured,close,browse}:{featured:FeaturedStarterContext;close:()=>void;browse:()=>void}) {
  const {fr,can,enabled}=usePolicy(),locale=fr?'fr':'en'
  const {busy,start}=useFeaturedStarter(featured)
  if(!can('projects.write')||!enabled('tool.templates')||!enabled('create.poster'))return null
  return <div className="format-quick-starters">
    <header><h3>{fr?'Projets modèles':'Starter projects'}</h3>
      <button type="button" onClick={browse}>{fr?'Tout voir':'See all'}<ArrowUpRight size={14}/></button></header>
    <div>{quickFeatured.map(entry=><button type="button" key={entry.m.id} data-quick-starter={entry.m.id}
        disabled={busy} data-access={entry.m.gate} onClick={async()=>{if(await start(entry))close()}}>
        <img src={entry.proof(locale)} alt=""/><strong>{entry.m.names[locale]}</strong>
        <small>{fr?'Affiche':'Poster'}</small></button>)}</div>
    <p>{fr?'Utiliser un modèle crée une copie.':'Using a starter creates a copy.'}</p>
  </div>
}

type Props = {
  featured?:FeaturedStarterContext
  caption?:()=>void
  mockup?: (kind:MockupKind) => void
  custom?: (choice:CanvasChoice) => void
  wizard?: () => void
  resume?: boolean
  modes: Modes
  close: () => void
  choose: (route: Modes[number][0], format?: Starter['format']) => void
}
export function FormatChooser({ modes, close, choose, wizard, resume, custom, mockup, featured, caption }: Props) {
  const { fr, requireAccess } = usePolicy()
  const appearance = useDisplayMode(fr)
  const [section, step] = useState<'formats'|'video'|'mockup'>('formats')
  const [sizing,size] = useState(false)
  const [phone,setPhone]=useState(()=>matchMedia('(max-width:510px)').matches)
  useEffect(()=>{
    const query=matchMedia('(max-width:510px)')
    const update=()=>setPhone(query.matches)
    query.addEventListener('change',update)
    return ()=>query.removeEventListener('change',update)
  },[])
  const panel = useRef<HTMLDivElement>(null)
  const previous = useRef(section)
  useLayoutEffect(() => {
    if (previous.current === section) return
    const target = section === 'formats'
      ? previous.current === 'video' ? 'videos' : 'mockup'
      : section === 'video' ? 'video' : 'website'
    panel.current?.closest('section')?.querySelector<HTMLButtonElement>(`[data-format="${target}"]`)?.focus()
    previous.current = section
  }, [section])
  const video = section==='video'
  const top = section==='formats'
  const compact=top&&!resume
  const t = (en: string, french: string) => (fr ? french : en)
  const cards = video ? motion : choices.filter(([route]) => modes.some(([id]) => id === route))
  return (<>
    <Dialog
      width={compact?730:932}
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
      title={compact ? phone?t('New content','Nouveau contenu'):t('What would you like to create?', 'Que souhaitez-vous créer ?') : top ? t('New content', 'Nouveau contenu') : video ? t('Video', 'Vidéo') : t('Mockup', 'Maquette')}
      closeLabel={t('Close', 'Fermer')}
    >
      <section className={'format-chooser'+(compact?' format-quick':'')}>
        {appearance.warning && <p role="status">{appearance.warning}</p>}
        <p>
          {video
            ? t('Choose how you want to work with motion.', 'Choisissez votre mode de création vidéo.')
            : top ? t('Choose a format to open its editor.', 'Choisissez un format pour ouvrir son éditeur.')
              : t('Choose a starting point for your design.', 'Choisissez un point de départ pour votre maquette.')}
        </p>
        {compact ? <div className="format-cards format-quick-grid" ref={panel}>
          {quickOrder.map(key=>{
            const direct=choices.find(([id])=>id===key)
            const motionChoice=motion.find(([id])=>id===key)
            const route=direct?.[0]??'videos'
            if(!modes.some(([id])=>id===route))return null
            const label=direct??motionChoice!
            const category=formatCategory(key)
            return <button type="button" key={key} data-format={key} data-category-surface={category} style={categoryColor(category)} data-access={routeKey(route)}
              onClick={()=>{if(!requireAccess(routeKey(route)))return
                if(key==='videos')step('video')
                else choose(route,motionChoice?.[0])}}>
              <span className="format-quick-icon" data-category-badge={category} style={categoryColor(category)}><CategoryIcon kind={category} size={20}/></span><strong>{t(label[1],label[2])}</strong>
            </button>
          })}
          {caption&&<button type="button" data-format="caption" data-access="action.canvas.edit_caption" onClick={()=>requireAccess('action.canvas.edit_caption')&&caption()}>
            <span className="format-quick-icon"><MessageSquareText size={20}/></span><strong>{t('Caption','Légende')}</strong>
          </button>}
          {custom&&modes.some(([id])=>id==='posters')&&<button type="button" data-format="custom" data-access="control.size"
            onClick={()=>{if(requireAccess('create.poster')&&requireAccess('control.size'))size(true)}}>
            <span className="format-quick-icon"><Maximize size={20}/></span><strong>{t('Custom size','Sur mesure')}</strong>
          </button>}
        </div> : <div className="format-cards" ref={panel}>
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
                data-category-surface={formatCategory(key)} style={categoryColor(formatCategory(key))}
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
                  <span className="format-category-label"><CategoryIcon kind={formatCategory(key)} size={16}/>{t(en, french)}</span>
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
        </div>}
        {compact&&featured&&<QuickStarters featured={featured} close={close} browse={()=>choose('create')}/>}
        {compact&&wizard&&<div className="format-idea">
          <span><Lightbulb size={22}/></span><div><strong>{t('Start with an idea','Partir d’une idée')}</strong>
          <small>{t('Choose a format with the guided content wizard.','Choisissez un format avec l’assistant de contenu.')}</small></div>
          <button type="button" data-access="wizard" onClick={()=>requireAccess('wizard')&&wizard()}>
            {t('Open wizard','Ouvrir l’assistant')}<ChevronRight size={16}/></button>
        </div>}
        <footer>
          <button type="button" onClick={() => (top ? close() : step('formats'))}>
            <ArrowLeft size={16} />
            {!top
              ? t('All formats', 'Tous les formats')
              : resume
                ? t('Back', 'Retour')
                : t('Home', 'Accueil')}
          </button>
          {custom && top && !resume && !compact && modes.some(([id])=>id==='posters') && (
            <button type="button" data-access="control.size" onClick={()=>{
              if(requireAccess('create.poster') && requireAccess('control.size'))size(true)
            }}>
              {t('Custom size','Sur mesure')}
            </button>
          )}
          {wizard && top && !compact && (
            <button
              type="button"
              data-access="wizard"
              onClick={() => requireAccess('wizard') && wizard()}
            >
              {t('Open wizard', 'Ouvrir l’assistant')}
            </button>
          )}
          {compact&&mockup&&<button type="button" data-format="mockup" data-access="create.mockup" onClick={()=>requireAccess('create.mockup')&&step('mockup')}>
            <MonitorSmartphone size={16}/>{t('Mockup','Maquette')}<ChevronRight size={14}/></button>}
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
