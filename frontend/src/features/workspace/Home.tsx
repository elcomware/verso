import { ArrowRight, ArrowUpRight, FolderOpen, Plus, FileText, Bookmark, Ellipsis } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { entries } from '../creative/starterSources'
import { readStarter } from '../creative/official'
import { canReuseLayers, layerAccessKeys } from '../creative/access'
import { request } from '../projects/project'
import type { Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { categoryNames, type LibraryItem } from './projectLibrary'
import type { WorkProps } from './Workspace'
import './home.css'

type Props = Pick<WorkProps, 'go' | 'workspace' | 'previewOf' | 'createStarter' | 'notify'> & {
  username: string
  zone: string
  recent: LibraryItem[]
  show: (id: string) => void
  stars: string[]
  toggle: (id: string) => void
  openFile: () => void
  browse: () => void
  children?: ReactNode
}
const featured = ['coastal-forms', 'in-good-hands', 'room-to-grow', 'flux-studio']
  .map((id) => entries.find((e) => e.m.id === 'showcase-' + id)!)
  .filter(Boolean)

function RecentCover({
  item,
  workspace,
  previewOf,
}: { item: LibraryItem } & Pick<Props, 'workspace' | 'previewOf'>) {
  const [doc, set] = useState<Project>()
  useEffect(() => {
    if (item.document || !previewOf) return
    const ac = new AbortController()
    const row = { ...item, contentType: undefined }
    const cached = previewOf?.(row, workspace)
    if (cached) set(cached)
    else
      request<Project>('/' + encodeURIComponent(item.id), { signal: ac.signal })
        .then((p) => {
          if (!ac.signal.aborted && p.id === item.id) set(p)
        })
        .catch(() => {})
    return () => ac.abort()
  }, [item.id, item.revision, workspace, previewOf])
  return doc?.pages[0] ? (
    <Preview p={doc.pages[0]} format={doc.format} lang={doc.locale} still />
  ) : (
    <span className="recent-paper">
      <FileText />
      {item.document?.excerpt || item.name}
    </span>
  )
}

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
  const [menu, select] = useState('')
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
          <button onClick={openFile}>
            <FolderOpen size={18} />
            {t('Open file', 'Ouvrir un fichier')}
          </button>
          <button className="home-primary" onClick={() => go('create')}>
            <Plus size={18} />
            {t('New content', 'Nouveau contenu')}
          </button>
        </div>
      </header>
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
              ? featured.map((entry) => (
                  <button
                    key={entry.m.id}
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
                  <div
                    className="home-record"
                    key={item.id}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        select('')
                        e.currentTarget.querySelector('button.home-more')?.closest('button')?.focus()
                      }
                    }}
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) select('')
                    }}
                  >
                    <button className="home-tile" onClick={() => show(item.id)}>
                      <span className="recent-cover">
                        <RecentCover {...{ item, workspace, previewOf }} />
                      </span>
                      <b>{item.name}</b>
                      <small>
                        {item.contentType
                          ? categoryNames[item.contentType][Number(fr)]
                          : t('Design', 'Création')}{' '}
                        · {new Date(item.updated).toLocaleDateString(locale, { timeZone: zone })}
                      </small>
                    </button>
                    <button
                      className="home-more"
                      aria-expanded={menu === item.id}
                      aria-label={t('Options for ', 'Options pour ') + item.name}
                      onClick={() => select(menu === item.id ? '' : item.id)}
                    >
                      <Ellipsis size={17} />
                    </button>
                    {menu === item.id && (
                      <button
                        className="home-pin"
                        onClick={() => {
                          toggle(item.id)
                          select('')
                        }}
                      >
                        <Bookmark size={16} />
                        {stars.includes(item.id)
                          ? t('Remove favourite', 'Retirer des favoris')
                          : t('Add favourite', 'Ajouter aux favoris')}
                      </button>
                    )}
                  </div>
                ))}
          </div>
        </section>
      )}
      {children}
    </div>
  )
}
