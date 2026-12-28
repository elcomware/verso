import { workspaceLabel } from '../workspace/workspaceLabels'
import { frenchKinds } from '../catalog/diagrams'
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
import type { Summary } from '../projects/model'
import type { LibraryItem } from '../workspace/projectLibrary'
import { browserDrafts } from '../../adapters/platform'
import type { View } from '../../app/types'
import { gallery, cardPreview } from '../catalog/Art'
import { Dialog } from '../../ui/UI'
import './findTool.css'

type Props = {
  close: () => void
  go: (v: View) => void
  account: () => void
  image: (query?: string, source?: string) => void
  loadFile: () => void
  wizard: () => void
  build: () => void
  write?: () => void
  diagram: (n: number) => void
  show: (id: string) => void
  projects: (Summary|LibraryItem)[]
  stars: string[]
  toggle: (id: string) => void
}

type Item = {
  group: string
  title: string
  icon: LucideIcon
  aliases: string
  run: () => void
  id?: string
  thumb?: string
  detail?: string
}

const diagramNames = [
  ['Blank diagram', 'start from scratch empty diagram landscape'],
  ['Genogram', 'family clinical care'],
  ['Flowchart', 'decisions paths workflow diagram'],
  ['Org Chart', 'organization organisation people team hierarchy'],
  ['Mind Map', 'ideas branches mindmap'],
  ['Brainstorming', 'sticky notes ideas'],
  ['Kanban', 'board swimlanes tasks'],
  ['Gantt Chart', 'timeline dependencies tasks'],
  ['Monthly Timeline', 'calendar month planning'],
  ['SWOT Analysis', 'strategy quadrants strengths weaknesses opportunities threats'],
]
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
  const { can, fr, enabled } = usePolicy()
  const label=(text:string)=>workspaceLabel(text,fr)
  const q = clean(query)
  const words = q.split(/\s+/)
  const entries: Item[] = []
  function tool(
    title: string,
    icon: LucideIcon,
    to: View | (() => void),
    aliases: string,
    detail?: string,
  ) {
    entries.push({
      group: 'Tools',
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
  tool(
    'Media library',
    Images,
    'media',
    'images uploads offline built-in backgrounds saved photos collections',
    'On device',
  )
  tool('Upload a file', Upload, loadFile, 'import upload project photo png jpeg webp json')
  tool('New content', Plus, 'create', 'create new design templates starters post graphic')
  if(enabled('agent')) tool(fr ? 'Assistant de contenu' : 'Content wizard', ListTree, wizard,
    'Verso Agent content wizard assistant de contenu', fr ? 'Hors ligne' : 'Offline')
  if (write) tool('Blank post', PencilLine, write, 'write draft text blank post raw content outline')
  tool('Build from text', ClipboardPaste, build, 'quick create carousel infographic paste outline slides lines')
  if (enabled('tool.templates')) tool('Poster templates', FileImage, 'posters', 'poster posters prints flyers affiches gallery')
  tool('Carousel templates', ListOrdered, 'quick', 'quick create carousel slides gallery')
  tool('Infographic templates', Network, 'info', 'steps workflows process charts data procedure')
  tool('Diagrams', LayoutTemplate, 'diagrams', 'flowcharts mind maps planning')
  if (!browserDrafts && features.articles && can('projects.read')) {
    if(enabled('articles')) tool('Articles', Newspaper, 'articles', 'write writing articles editable drafts publication rédaction')
    if(enabled('books')) tool('Books', BookOpen, 'books', 'books chapters manuscript livres chapitres')
  }
  if (enabled('video')) tool('Video templates', Film, 'videos', 'motion clips reels shorts')
  if (enabled('packs')) tool('Pack store', Package, 'packs', 'industry packs collections industries sectors specialty')
  tool('Brand kits', SwatchBook, 'brand', 'branding colours colors fonts logo identity')
  if (features.planner) tool('Planner', CalendarDays, 'planner', 'publish social schedule calendar queue')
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
      title: project.name,
      icon: type==='book' ? BookOpen : type==='article' ? Newspaper : FileImage,
      aliases: (saved ? 'favourite favorite saved ' : '') +
        (type==='book'?'book livre':type==='article'?'article':''),
      run: () => show(project.id),
    })
  }
  for (const [id, title, topic, , key] of gallery.filter(([, , category]) => enabled('tool.templates') && (enabled('video') || category !== 'Video')))
    entries.push({
      group: 'Templates',
      title,
      icon: LayoutTemplate,
      thumb: cardPreview(key),
      aliases: topic + ' ' + (id === 'film' ? 'motion video editor' : ''),
      run: () => show(id),
    })
  diagramNames.forEach(([title, aliases], n) =>
    entries.push({ group: 'Diagrams', title:fr?frenchKinds[n]:title, icon: Network, aliases:fr?title+' '+aliases:aliases, run: () => diagram(n) }),
  )
  for (const [title, source, synonyms] of sources) {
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
      group: 'Image sources',
      title,
      icon: Globe2,
      aliases: 'stock free images photos api online ' + source + ' ' + synonyms,
      detail: 'Online',
      run: () => image(subject === query.trim() ? '' : subject, source),
    })
  }
  function rank(e: Item) {
    const title = clean(e.title)
    if (!q && entries.slice(0, 4).includes(e)) return 0
    if (!q)
      return e.group === 'Favourites' ? 1 : e.group === 'My projects' ? 2 : e.group === 'Tools' ? 3 : 4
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
  const found = entries
    .map((e) => ({ e, n: rank(e) }))
    .filter(({ n }) => !q || n < 4)
    .sort((a, b) => a.n - b.n)
    .map(({ e }) => e)
  if (
    q &&
    !/^(api|stock|wiki|free photos|free images|openverse|artic|wikimedia)$/.test(q)
  )
    found.push({
      group: 'Online',
      title: fr?'Trouver des photos de « '+query.trim()+' »':'Find photos of “' + query.trim() + '”',
      aliases: '',
      icon: Globe2,
      detail: 'Open image search',
      run: () => image(query.trim()),
    })
  const at = Math.min(cursor, found.length - 1)
  const run = (entry: Item) => {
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
      input.current?.focus()
      move((at + (e.key === 'ArrowUp' ? -1 : 1) + found.length) % found.length)
    } else if (e.key === 'Enter' && e.target === input.current) {
      e.preventDefault()
      run(found[at])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  }
  return (
    <Dialog title={label("Search Verso")} close={close} width={620}>
      <div className="ft" onKeyDown={key}>
        <div className="ft-search">
          <Search size={18} />
          <input
            ref={input}
            aria-label={fr?"Rechercher des outils, projets et modèles":"Search tools, projects and templates"}
            aria-controls={name}
            autoComplete="off"
            placeholder={fr?"Images libres, logigramme ou nom de projet":"Try free photos, flowchart or a project name"}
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
        </div>
        <div className="ft-list" ref={list} id={name}>
          {found.map((entry, i) => {
            const Icon = entry.icon
            return (
              <div
                key={entry.group + '-' + (entry.id || entry.title)}
                className="ft-option"
                data-current={i === at}
              >
                <button
                  className="ft-run"
                  aria-label={entry.title}
                  onFocus={() => move(i)}
                  onClick={() => run(entry)}
                >
                  {entry.thumb ? <img alt="" src={entry.thumb} /> : <Icon size={18} />}
                  <span>
                    <b>{entry.title}</b>
                    <small>
                      {label(entry.group)}
                      {entry.detail ? ' · ' + label(entry.detail) : ''}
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
          {found[at].title}, {label(found[at].group)}, {at + 1} {fr?'sur':'of'} {found.length}
        </span>
        <div className="ft-hint">↑ ↓ Navigate　 Enter Open　 Esc Close</div>
      </div>
    </Dialog>
  )
}
