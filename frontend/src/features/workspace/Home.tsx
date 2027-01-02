import { IntroOffer } from './IntroTour'
import { Film as FilmIcon,GalleryHorizontalEnd } from 'lucide-react'
import { readStarter,formats } from '../creative/official'
import { Film } from '../creative/CreativeGallery'
import { Thumbnail } from '../articles/WritingGallery'
import { Preview } from '../rendering/Preview'
import { categoryName } from './projectLibrary'
import type { Project, Locale } from '../projects/model'
import type { Article } from '../articles/articlePlan'
import {resources} from '../../../../assets/builtin/manifest.json'
import { features } from '../../app/release'
import { ArrowRight, ArrowUpRight, FolderOpen, Plus, Images, SwatchBook, FolderClosed, Settings2, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { usePolicy } from '../../app/Policy'
import { entries, staticProofFocus } from '../creative/starterSources'
import { useFeaturedStarter, type FeaturedStarter } from './featuredStarter'
import { RecentCover } from './ProjectCover'
import { ProjectDate } from './ProjectDate'
import type { LibraryItem, LibraryCategory } from './projectLibrary'
import { categoryColor, type Category } from '../../ui/CategoryIcon'
import type { WorkProps } from './Workspace'
import { RecentActions, type ProjectOperations } from './RecentActions'
import { useSaved } from '../creation/savedTemplates'
import { routeKey } from '../plans/catalogue'
import './home.css'
import './homeDevices.css'

type Props = Omit<ProjectOperations, 'bookmark'> &
  Pick<WorkProps, 'go' | 'workspace' | 'previewOf' | 'createStarter' | 'notify'> & {
    username: string
    zone: string
    recent: LibraryItem[]
    stars: string[]
    openFile: () => void
    browse: () => void
    children?: ReactNode
    openDocument:(doc:Article)=>void
  }
// Preserve actual content type; never colour-code a project status or source.
const categoryFor=(kind:LibraryCategory):Category=>kind==='poster'?'post':kind==='mockup'?'templates':kind
function HomeKind({kind,fr}:{kind:LibraryCategory;fr:boolean}){
  return <span className="home-kind-badge" data-content-kind={kind}>{categoryName(kind,fr)}</span>
}
const featuredIds=['showcase-coastal-forms','rain-film','trail','seeds']
const fallbackIds=['showcase-in-good-hands','showcase-room-to-grow','showcase-flux-studio']
const featuredCatalog=[...featuredIds,...fallbackIds].flatMap(id=>entries.filter(e=>e.m.id===id))
function StarterCover({entry,locale}:{entry:FeaturedStarter;locale:Locale}){
  const proof=entry.proof(locale)
  const focus=staticProofFocus(entry.m.id,locale)
  const [loaded,setLoaded]=useState<{locale:Locale;doc:Project|Article}>()
  useEffect(()=>{
    if(proof)return
    let alive=true
    void entry.source(locale).then(raw=>readStarter(entry.m,raw,locale,resources)).then(doc=>{
      if(alive)setLoaded({locale,doc})
    }).catch(()=>{})
    return()=>{alive=false}
  },[entry,locale,proof])
  const doc=loaded?.locale===locale?loaded.doc:undefined
  return <span className="recent-cover" data-starter-ready={!!proof||!!doc}>
    {proof?<img src={proof} alt="" style={focus?{objectPosition:focus.x+' '+focus.y}:undefined}/>:doc?'pages' in doc?
      doc.videoProject?<Film project={doc} scene={entry.m.preview} still stillScale={.35} browse/>:<Preview p={doc.pages[entry.m.preview]} format={doc.format} lang={locale} scale={.52} still browse/>:
      <Thumbnail item={{draft:doc,name:entry.m.names[locale],group:entry.m.style,n:3}}/>:null}
    {doc&&'pages' in doc&&(doc.videoProject||doc.pages.length>1)&&<span className="home-starter-count" aria-hidden="true">{doc.videoProject?<><FilmIcon size={11}/>{Math.round(doc.pages.reduce((a,p)=>a+p.duration,0))} s</>:<><GalleryHorizontalEnd size={11}/>{doc.pages.length}</>}</span>}
  </span>
}

export function Home({
  go,
  workspace,
  previewOf,
  createStarter,
  openDocument,
  notify,
  username,
  zone,
  recent,
  show,
  save,
  renamed,historyOf,locate,
  remove,
  stars,
  toggle,
  openFile,
  browse,
  children,
}: Props) {
  const rights = usePolicy(),
    { fr } = rights,
    locale = fr ? 'fr' : 'en',
    t = (en: string, french: string) => (fr ? french : en)
  const {busy,start}=useFeaturedStarter({workspace,createStarter,notify,openDocument})
  const featured=featuredCatalog.filter(e=>{
    const kind=formats[e.m.format]
    return rights.enabled(e.m.gate)&&(kind==='book'?rights.enabled('books')&&rights.can('articles.write')&&rights.can('projects.read'):kind==='video'?features.video&&rights.enabled('video')&&rights.can('projects.write'):rights.enabled('create.'+kind)&&rights.can('projects.write'))
  }).slice(0,4)
  const { toggle: bookmark } = useSaved(workspace, notify)
  const [now, tick] = useState(() => new Date())
  useEffect(() => {
    const clock = setInterval(() => tick(new Date()), 60000)
    return () => clearInterval(clock)
  }, [])
  const hour = Number(
    now.toLocaleTimeString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: zone }),
  )
  const greeting = fr
    ? hour < 18
      ? 'Bonjour'
      : 'Bonsoir'
    : 'Good ' + (hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening')
  const firstStarter = useRef<HTMLButtonElement>(null)
  const create = useRef<HTMLButtonElement>(null)
  const empty = !recent.length
  return (
    <div className="sh-home sv-home folio-home">
      <header className="home-intro">
        <div>
          <time>
            {now.toLocaleDateString(fr ? 'fr-FR' : 'en-GB', {
              timeZone: zone,
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </time>
          <h1>
            {username ? (
              <>
                {greeting}, <em>{username.split(/\s+/)[0]}</em>
              </>
            ) : (
              <>
                {t('Welcome to', 'Bienvenue sur')} <em>Verso</em>
              </>
            )}
          </h1>
        </div>
        <div className="home-actions">
          <button onClick={openFile} aria-label={t('Open file','Ouvrir un fichier')} title={t('Open file','Ouvrir un fichier')}>
            <FolderOpen size={18} />
            <span>{t('Open file', 'Ouvrir un fichier')}</span>
          </button>
          <button ref={create} className="home-primary" onClick={() => go('create')}>
            <Plus size={18} />
            {t('New content', 'Nouveau contenu')}
          </button>
        </div>
      </header>
      {empty && rights.can('projects.write') && rights.enabled('tool.templates') && rights.enabled('create.poster') &&
        <IntroOffer fr={fr} start={()=>requestAnimationFrame(()=>firstStarter.current?.focus())}
          skip={()=> (create.current?.offsetWidth ? create.current : firstStarter.current)?.focus()}/>}
      {(!empty || rights.enabled('tool.templates')) && (
        <section className="home-recent">
          <div className="home-section">
            <h2>
              {empty
                ? t('Start with a project', 'Commencer un projet')
                : t('Recent projects', 'Projets récents')}
            </h2>
            <button onClick={empty ? browse : () => go('projects')}>
              {empty
                ? t('Browse starters', 'Voir les modèles')
                : t('View all projects', 'Voir tous les projets')}{' '}
              <ArrowRight size={16} />
            </button>
          </div>
          <div className="home-tiles">
            {empty
              ? featured.map((entry,index) => (
                  <button
                    key={entry.m.id}
                    ref={index===0?firstStarter:undefined}
                    disabled={busy}
                    data-starter={entry.m.id}
                    data-kind={formats[entry.m.format]}
                    style={categoryColor(categoryFor(formats[entry.m.format]))}
                    className="home-tile"
                    onClick={() => start(entry)}
                  >
                    <StarterCover entry={entry} locale={locale}/>
                    <b>
                      {entry.m.names[locale]}
                      <ArrowUpRight size={17} />
                    </b>
                    <small><HomeKind kind={formats[entry.m.format]} fr={fr}/> · {t('Starter','Modèle')}</small>
                  </button>
                ))
              : recent.map((item) => (
                  <div className="home-record" key={item.id}>
                    <button className="home-tile" data-kind={item.contentType} style={categoryColor(categoryFor(item.contentType))} onClick={() => show(item.id)}>
                      <span className="recent-cover">
                        <RecentCover {...{ item, workspace, previewOf }} scale={.52} browse />
                      </span>
                      <b>{item.name}</b>
                      <small>
                        <ProjectDate kind={item.contentType} kindLabel={<HomeKind kind={item.contentType} fr={fr}/>} fr={fr} stamp={item.updated} zone={zone} now={now.getTime()}/>
                      </small>
                    </button>
                    <RecentActions
                      cover={<RecentCover {...{ item, workspace, previewOf }} />}
                      {...{ item, workspace, save, renamed, historyOf, locate, bookmark, remove, notify, show, toggle }}
                      starred={stars.includes(item.id)}
                    />
                  </div>
                ))}
          </div>
        </section>
      )}
      {children}
      {features.planner && rights.can('jobs.read') && <button className="home-open-planner" onClick={()=>go('planner')}>
        {t('Open planner','Ouvrir le planning')} <ArrowRight size={16}/>
      </button>}
    </div>
  )
}

export function WorkspaceLinks({go}: Pick<WorkProps, 'go'>) {
  const {fr, can} = usePolicy()
  const links = [
    ['media', Images, fr ? 'Bibliothèque multimédia' : 'Media library'],
    ['brand', SwatchBook, fr ? 'Kits de marque' : 'Brand kits'],
    ['projects', FolderClosed, fr ? 'Mes projets' : 'My projects'],
    ['settings', Settings2, fr ? 'Paramètres de l’espace' : 'Workspace settings'],
  ] as const
  return (
    <section aria-labelledby="home-workspace-title">
      <div className="home-section">
        <h2 id="home-workspace-title">{fr ? 'Votre espace' : 'Your workspace'}</h2>
      </div>
      <div className="home-links">
        {links.map(([route, Icon, label]) => (
          route === 'media' && !can('assets.read') ? null :
          <button type="button" key={route} data-access={routeKey(route)} onClick={() => go(route)}>
            <Icon size={18} /><span>{label}</span><ChevronRight size={15} />
          </button>
        ))}
      </div>
    </section>
  )
}
