import { ActionIcon } from '../../ui/ActionIcon'
import { groupContiguously } from '../workspace/projectDiscovery'
import { routeKey } from '../plans/catalogue'
import { workspaceLabel } from '../workspace/workspaceLabels'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowRight,
  BookOpen,
  Newspaper,
  Bookmark,
  CalendarDays,
  CircleHelp,
  FileImage,
  FolderOpen,
  Globe2,
  House,
  Images,
  LayoutTemplate,
  Film,
  ListOrdered,
  ListTree,
  PencilLine,
  ClipboardPaste,
  Network,
  Package,
  Plus,
  Search,
  Settings2,
  SwatchBook,
  Trash2,
  Upload,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { SmallCover } from '../workspace/ProjectCover'
import type { PreviewLookup } from '../projects/project'
import type { Summary } from '../projects/model'
import type { LibraryItem } from '../workspace/projectLibrary'
import { browserDrafts } from '../../adapters/platform'
import type { View } from '../../app/types'
import { componentPacks } from '../plans/buildAccess'
import { Dialog } from '../../ui/UI'
import { useAssetSearch } from './useAssetSearch'
import type { Pack } from '../brand/brand'
import { installed, mediaRule, photoAccess } from '../media/mediaStore'
import './findTool.css'

type Props = {
  previewOf?: PreviewLookup
  packs: Pack[]
  workspace: string
  asset: (id: string) => void
  close: () => void
  go: (v: View) => void
  account: () => void
  image: (query?: string, source?: string) => void
  loadFile: () => void
  wizard: () => void
  build: () => void
  write?: () => void
  diagram: () => void
  show: (id: string) => void
  projects: (Summary|LibraryItem)[]
  stars: string[]
  toggle: (id: string) => void
}

type Item = {
  access?:string
  group: string
  title: string
  icon: LucideIcon
  aliases: string
  run: () => void
  cover?: Summary
  assetId?: string
  id?: string
  detail?: string
}

const sources = [
  ['Openverse', 'openverse', 'open source creative commons cc0'],
  ['Wikimedia Commons', 'wikimedia', 'wiki wikipedia commons'],
  ['Art Institute of Chicago', 'artic', 'museum gallery public domain'],
]
const clean = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export default function FindTool({
  workspace, asset, packs, previewOf,
  close,
  go,
  account,
  image,
  loadFile,
  wizard,
  build,
  write,
  diagram,
  show,
  projects,
  stars,
  toggle,
}: Props) {
  const [query, change] = useState('')
  const [cursor, move] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const name = useId()
  const { can, fr, requireAccess, enabled, label: assetLabel } = usePolicy()
  const label=(text:string)=>workspaceLabel(text,fr)
  const q = clean(query)
  const words = q.split(/\s+/)
  const media = can('assets.read')
  const assets = useAssetSearch(workspace, media && enabled("menu.media") && !!q)
  const entries: Item[] = []
  function tool(
    title: string,
    icon: LucideIcon,
    to: View | (() => void),
    aliases: string,
    detail?: string,
  ) {
    if (!media && (to === 'media' || title === 'Find free images')) return
    entries.push({
      group: title === 'Find free images' ? 'Image sources' : 'Tools',
      access:to===wizard?'wizard':typeof to==='string'?routeKey(to):title==='Find free images'?'assets.online':undefined,
      title:label(title),
      icon,
      aliases:fr?title+' '+aliases:aliases,
      run: typeof to === 'string' ? () => go(to) : to,
      detail,
    })
  }
  tool(
    'Find free images',
    Globe2,
    () => image(),
    'stock online media photos pictures photography backgrounds search api open source public domain cc0 free photos free images online images',
    'Online',
  )
  tool('New content', Plus, 'create', 'create new design templates starters post graphic ' + Object.keys(componentPacks).join(' '))
  tool(
    'Media library',
    Images,
    'media',
    'images uploads offline built-in backgrounds saved photos collections',
    'On device',
  )
  tool('Upload a file', Upload, loadFile, 'import upload project photo png jpeg webp verso versopack')
  if(features.agent) tool(fr ? 'Assistant de contenu' : 'Content wizard', ListTree, wizard,
    'Verso Agent content wizard assistant de contenu', fr ? 'Hors ligne' : 'Offline')
  if (write) tool('Blank post', PencilLine, write, 'write draft text blank post raw content outline')
  tool('Build from text', ClipboardPaste, build, 'quick create carousel infographic paste outline slides lines')
  tool('Poster templates', FileImage, 'posters', 'poster posters prints flyers affiches gallery')
  tool('Carousel templates', ListOrdered, 'quick', 'quick create carousel slides gallery')
  tool('Infographic templates', Network, 'info', 'steps workflows process charts data procedure')
  tool('Diagrams', LayoutTemplate, 'diagrams', 'flowcharts mind maps planning logigramme workflow organisation hierarchy')
  tool(fr?'Diagramme vierge':'Blank diagram', Network, diagram, 'start from scratch empty diagram landscape')
  if (!browserDrafts && features.articles && can('projects.read')) {
    tool('Articles', Newspaper, 'articles', 'write writing articles editable drafts publication rédaction')
    tool('Books', BookOpen, 'books', 'books chapters manuscript livres chapitres')
  }
  if (features.video) tool('Video templates', Film, 'videos', 'motion clips reels shorts')
  if (features.packs) tool('Pack store', Package, 'packs', 'industry packs collections industries sectors specialty')
  tool('Brand kits', SwatchBook, 'brand', 'branding colours colors fonts logo identity')
  if (features.planner && can('jobs.read')) tool('Planner', CalendarDays, 'planner', 'publish social schedule calendar queue')
  tool('My projects', FolderOpen, 'projects', 'folders files favourites favorites designs')
  tool('Home', House, 'home', 'workspace dashboard studio')
  tool('Settings', Settings2, 'settings', 'workspace preferences profile appearance rename')
  tool('Account', UserRound, account, features.plans ? 'sign in billing licence subscription plan mini max ultimate' : 'sign in')
  tool('Trash', Trash2, 'trash', 'delete restore')
  tool('Help & support', CircleHelp, 'help', 'shortcuts tips help')
  const favourites = new Set(stars)
  for (const project of projects) {
    const saved = favourites.has(project.id)
    const type = project.contentType
    entries.push({
      group: saved ? 'Favourites' : 'My projects',
      id: project.id,
      cover: saved && type !== 'book' && type !== 'article' ? {...project, contentType:type} : undefined,
      detail: type ? type[0].toUpperCase()+type.slice(1) : 'Poster',
      title: project.name,
      icon: type==='book' ? BookOpen : type==='article' ? Newspaper : FileImage,
      aliases: (saved ? 'favourite favorite saved ' : '') +
        (type==='book'?'book livre':type==='article'?'article':''),
      run: () => show(project.id),
    })
  }
  for (const a of (media && q && enabled('menu.media') && enabled('packs') ? [...assets, ...installed(packs)] : assets)) {
    const rule = mediaRule(a)
    if (rule && !photoAccess(rule).every(k => enabled(k))) continue
    const title = fr && rule && assetLabel(rule) !== rule ? assetLabel(rule) : a.name
    entries.push({
      group:'Media library', title, assetId:a.id, access:routeKey('media'), icon:Images,
      aliases:[a.name,a.tags,a.kind,a.category,a.source].join(' '),
      detail: a.kind === 'Background' ? (fr ? 'Arrière-plan' : 'Background') : 'Photo',
      run: () => asset(a.id),
    })
  }
  for (const [title, source, synonyms] of media ? sources : []) {
    const subject = query
      .trim()
      .replace(
        new RegExp(
          '^(' + title + '|' + source + '|' + (source === 'wikimedia' ? 'wiki' : title) + ')(?:\\s+|$)',
          'i',
        ),
        '',
      )
    entries.push({
      group: 'Image sources', access:'assets.online',
      title,
      icon: Globe2,
      aliases: 'stock free images photos api online ' + source + ' ' + synonyms,
      detail: 'Online',
      run: () => image(subject === query.trim() ? '' : subject, source),
    })
  }
  function rank(e: Item) {
    const title = clean(e.title)
    if (!q) {
      if (e.group === 'Favourites') return 0
      if (e.group === 'My projects') return 1
      if (e.title === label('Find free images')) return 3
      if (['New content','Media library','Brand kits','Planner'].some(s => label(s) === e.title)) return 2
      return e.group === 'Tools' ? 4 : 5
    }
    if (title === q) return 0
    if (title.startsWith(q)) return 1
    if (title.includes(q)) return 2
    if (
      e.group === 'Image sources' &&
      (q.startsWith(title + ' ') ||
        (e.title === 'Wikimedia Commons' && /^wiki(media)?\s/.test(q)) ||
        (e.title === 'Art Institute of Chicago' && /^artic\s/.test(q)))
    )
      return 1
    const tokens = clean([title, e.group, e.aliases].join(' '))
    return words.every((word) => tokens.includes(word)) ? 3 : 4
  }
  const ranked = entries
    .map((e) => ({ e, n: rank(e) }))
    .filter(({ n }) => !q || n < 4)
    .sort((a, b) => a.n - b.n)
    .map(({ e }) => e)
  const found=q?ranked:groupContiguously(ranked)
  if (
    media && q &&
    !/^(api|stock|wiki|free photos|free images|openverse|artic|wikimedia)$/.test(q)
  )
    found.push({
      group: 'Online', access:'assets.online',
      title: fr?'Trouver des photos de « '+query.trim()+' »':'Find photos of “' + query.trim() + '”',
      aliases: '',
      icon: Globe2,
      detail: 'Open image search',
      run: () => image(query.trim()),
    })
  const at = Math.min(cursor, found.length - 1)
  const run = (entry: Item) => {
    if(entry.access&&!requireAccess(entry.access))return
    close()
    entry.run()
  }
  useEffect(() => {
    input.current?.focus()
  }, [])
  useEffect(() => {
    list.current?.querySelector('[data-current=true]')?.scrollIntoView({ block: 'nearest' })
  }, [at, q])
  const search = (s: string) => {
    move(0)
    change(s)
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!found.length) return
      input.current?.focus()
      move((at + (e.key === 'ArrowUp' ? -1 : 1) + found.length) % found.length)
    } else if (e.key === 'Enter' && e.target === input.current) {
      e.preventDefault()
      if (found[at]) run(found[at])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  }
  return (
    <Dialog title={label("Search Verso")} close={close} closeLabel={fr ? "Fermer" : "Close"} width={630}>
      <div className="ft" onKeyDown={key}>
        <div className="ft-search">
          <Search size={18} />
          <input
            ref={input}
            aria-label={fr?"Rechercher des outils, projets et modèles":"Search tools, projects and templates"}
            aria-controls={name}
            autoComplete="off"
            placeholder={fr?"Rechercher des projets, médias et outils":"Find projects, media and tools"}
            value={query}
            maxLength={100}
            onChange={(e) => search(e.target.value)}
          />
          {query && (
            <button
              aria-label={fr?"Effacer la recherche":"Clear search"}
              onClick={() => {
                search('')
                input.current?.focus()
              }}
            >
              <X size={16} />
            </button>
          )}
          <button className="ft-close" aria-label={fr?'Fermer':'Close'} onClick={close}>Esc</button>
        </div>
        <div className="ft-list" ref={list} id={name}>
          {!found.length && <p>{fr ? 'Aucun résultat' : 'No results'}</p>}
          {found.map((entry, i) => {
            const Icon = entry.icon
            return (
              <div
                key={entry.group + '-' + (entry.id || entry.assetId || entry.title)}
                className="ft-option"
                data-current={i === at}
              >
                {!q && (i === 0 || found[i-1].group !== entry.group) && (
                  <strong className="ft-heading">{label(entry.group)}</strong>
                )}
                <button
                  className="ft-run" data-access={entry.access}
                  aria-label={entry.title}
                  onFocus={() => move(i)}
                  onClick={() => run(entry)}
                >
                  {entry.cover && i < 4
                    ? <SmallCover item={entry.cover} workspace={workspace} previewOf={previewOf} />
                    : <ActionIcon icon={Icon} size={18}/>}
                  <span>
                    <b>{entry.title}</b>
                    <small>
                      {q ? label(entry.group) : ''}
                      {entry.detail && (q || entry.id) ? (q ? ' · ' : '') + label(entry.detail) : ''}
                    </small>
                  </span>
                  {!entry.id && <ArrowRight size={15} />}
                </button>
                {entry.id && (
                  <button
                    className="ft-pin"
                    aria-label={(fr?'Favori ':'Favourite ') + entry.title}
                    aria-pressed={favourites.has(entry.id)}
                    onClick={() => toggle(entry.id!)}
                  >
                    <Bookmark size={16} fill={favourites.has(entry.id) ? 'currentColor' : 'none'} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <span role="status" className="ft-live">
          {found[at] && [found[at].title, label(found[at].group), (at+1) + (fr?' sur ':' of ') + found.length].join(', ')}
        </span>
        <div className="ft-hint"><kbd>↑</kbd> <kbd>↓</kbd> {fr?'Naviguer':'Navigate'}　<kbd>{fr?'Entrée':'Enter'}</kbd> {fr?'Ouvrir':'Open'}　<kbd>Esc</kbd> {fr?'Fermer':'Close'}</div>
      </div>
    </Dialog>
  )
}
