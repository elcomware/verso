import { IntroOffer } from './IntroTour'
import { features } from '../../app/release'
import { ArrowRight, ArrowUpRight, FolderOpen, Plus, Images, SwatchBook, FolderClosed, Settings2, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { entries } from '../creative/starterSources'
import { readStarter } from '../creative/official'
import { canReuseLayers, layerAccessKeys } from '../creative/access'
import { RecentCover } from './ProjectCover'
import { ProjectDate } from './ProjectDate'
import type { LibraryItem } from './projectLibrary'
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
  }
const featured = ['coastal-forms', 'in-good-hands', 'room-to-grow', 'flux-studio']
  .map((id) => entries.find((e) => e.m.id === 'showcase-' + id)!)
  .filter(Boolean)

export function Home({
  go,
  workspace,
  previewOf,
  createStarter,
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
  const [busy, wait] = useState(false)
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
  const begin = useOperation(workspace, rights.plan, rights.matrix, rights.licences, locale)
  async function start(entry: (typeof featured)[number]) {
    if (busy || !rights.requireAccess(entry.m.gate)) return
    const guard = begin()
    wait(true)
    try {
      const doc = readStarter(entry.m, await entry.source(locale), locale, [])
      guard()
      if (!('pages' in doc)) throw Error()
      const layers = doc.pages.flatMap((p) => p.layers ?? [])
      const available = () => {
        guard()
        return (
          rights.can('assets.read') &&
          rights.can('projects.write') &&
          doc.pages.length <= rights.projectLimit(doc) &&
          [
            'tool.templates',
            'tool.graphics',
            'create.poster',
            entry.m.gate,
            ...layerAccessKeys(layers),
          ].every((k) => rights.enabled(k)) &&
          canReuseLayers(layers, rights)
        )
      }
      if (!available()) throw Error()
      await createStarter(doc, available)
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        notify(t('Check access and available storage.', 'Vérifiez les droits et le stockage.'))
    } finally {
      wait(false)
    }
  }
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
                    className="home-tile"
                    onClick={() => start(entry)}
                  >
                    <span className="recent-cover">
                      <img src={entry.proof(locale)} alt="" />
                    </span>
                    <b>
                      {entry.m.names[locale]}
                      <ArrowUpRight size={17} />
                    </b>
                    <small>{t('Poster · Starter', 'Affiche · Modèle')}</small>
                  </button>
                ))
              : recent.map((item) => (
                  <div className="home-record" key={item.id}>
                    <button className="home-tile" onClick={() => show(item.id)}>
                      <span className="recent-cover">
                        <RecentCover {...{ item, workspace, previewOf }} />
                      </span>
                      <b>{item.name}</b>
                      <small>
                        <ProjectDate kind={item.contentType} fr={fr} stamp={item.updated} zone={zone} now={now.getTime()}/>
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
