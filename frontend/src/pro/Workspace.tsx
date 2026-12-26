import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  CreditCard,
  FolderPlus,
  Globe,
  LayoutGrid,
  List,
  LogOut,
  Monitor,
  Pencil,
  Smartphone,
  UserRound,
  Bell,
  Bookmark,
  CalendarDays,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  Ellipsis,
  FolderClosed,
  House,
  Images,
  LayoutTemplate,
  Menu,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  SwatchBook,
  Trash2,
  Upload,
} from 'lucide-react'
import { type Project, type Summary, type Format, type Locale, formats, id } from '../model'
import type { KitData } from '../Kits'
import { request } from '../project'
import { photo } from '../render'
import { native, desktop, studioFetch } from '../platform'
import { Art, stock, gallery } from './Art'
import { Mark, Dialog } from './UI'
import { Preview } from '../Preview'
import { Agenda } from './Agenda'
import { Home, Templates } from './Home'
import { Guided } from './Guided'
import { BrandView } from './BrandView'
import { Create } from './Create'
import { Media } from './Media'
import type { View, Nav } from './types'
import './workspace.css'
export type WorkProps = {
  view: View
  go: Nav
  p: Project
  kits: KitData
  workspace: string
  open: (p: Project) => void
  start: (id: string, f?: Format, l?: Locale) => void
  windows: ReactNode
  pro: boolean
  account: () => void
  schedule: () => void
  notify: (s: string) => void
  advanced: (s?: string) => void
  media: (cb?: (url: string) => void) => void
  importFile: (file: File) => void
  stockSearch: () => void
}
const navs = [
  ['home', 'Home', House],
  ['projects', 'Projects', FolderClosed],
  ['templates', 'Templates', LayoutTemplate],
  ['brand', 'Brand kits', SwatchBook],
  ['media', 'Media library', Images],
  ['planner', 'Planner', CalendarDays],
  ['trash', 'Trash', Trash2],
  ['settings', 'Settings', Settings2],
  ['help', 'Help & support', CircleHelp],
] as const
const names: Partial<Record<View, string>> = {
  create: 'Create new',
  quick: 'Quick create',
  info: 'Infographics',
  packs: 'Industry packs',
}
function useStored<T>(key: string, def: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? def
    } catch {
      return def
    }
  })
  function write(v: T) {
    set(v)
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {}
  }
  return [value, write] as const
}
export function Workspace(x: WorkProps) {
  const { p, kits, view, go, workspace, open, windows, notify, start, pro } = x
  const [drawer, D] = useState(false),
    [collapsed, C] = useState(false),
    [dialog, S] = useState(''),
    [query, Q] = useState(''),
    [list, L] = useState<Summary[]>([])
  const [trash, bin] = useStored<string[]>(workspace + '.trash', []),
    [stars, fav] = useStored<string[]>(workspace + '.stars', []),
    [username, U] = useStored(workspace + '.profile', ''),
    [team, W] = useStored(workspace + '.team', '')
  const [avatar, A] = useStored(workspace + '.avatar', '')
  const [prefs, P] = useStored<Preferences>(workspace + '.preferences', {
    layout: 'grid',
    sort: 'Last edited',
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    language: 'en-GB',
    samples: true,
    confirm: true,
  })
  const teamName = team.trim() || 'My studio',
    profile = username.trim() || 'Your profile'
  const initials = username
    .trim()
    .split(/ +/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const picture = avatar ? (
    <img className="ws-avatar" src={avatar} alt="" />
  ) : (
    initials || <UserRound size={18} />
  )
  const file = useRef<HTMLInputElement>(null)
  const projects = list.filter((e) => !trash.includes(e.id))
  useEffect(() => {
    let live = true
    request<Summary[]>('')
      .then((rows) => {
        if (live) L(rows ?? [])
      })
      .catch((e) => notify(e.message))
    return () => {
      live = false
    }
  }, [view])
  useEffect(() => {
    D(false)
    S('')
    Q('')
    document.querySelector('.ss-body')?.scrollTo(0, 0)
  }, [view])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        S('Search studio')
      }
      if (e.key === 'Escape') D(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const title = navs.find(([v]) => v === view)?.[1] || names[view]
  const visit = (v: View) => {
    D(false)
    S('')
    go(v)
  }
  function show(id: string) {
    if (gallery.some((g) => g[0] === id)) start(id)
    else
      request<Project>('/' + id)
        .then(open)
        .catch((e) => notify(e.message))
  }
  const navItem = ([v, n, I]: (typeof navs)[number]) => (
    <button key={v} className={'snav ' + (v === view ? 'on' : '')} onClick={() => visit(v)}>
      <I size={18} />
      {n}
    </button>
  )

  const sidebar = (
    <aside className="ss-side">
      <button className="slogo" onClick={() => visit('landing')}>
        <Mark />
      </button>
      <button className="steam" onClick={() => S('Workspace')}>
        <b>{teamName.slice(0, 1)}</b>
        <span>
          <strong>{teamName}</strong>
          <small>Team workspace</small>
        </span>
        <ChevronsUpDown size={16} />
      </button>
      {navs.slice(0, 6).map(navItem)}
      <div className="slabel sx">
        Favourites
        <span className="spacer" />
        <button className="iconbtn" title="Choose favourite" onClick={() => S('Search studio')}>
          <Plus size={16} />
        </button>
      </div>
      {stars.map((id) => {
        let entry = projects.find((v) => v.id === id)
        return entry ? (
          <button className="snav" key={id} onClick={() => show(id)}>
            <Bookmark size={15} />
            {entry.name}
          </button>
        ) : null
      })}
      {prefs.samples &&
        stars.length === 0 &&
        [
          ['Maison Ora', 'hero', 'coast'],
          ['Atelier Forma', 'chair', 'forma'],
          ['Field Notes', 'valley', 'field'],
        ].map(([n, pic, id]) => (
          <button key={id} className="snav s-fav" onClick={() => show(id)}>
            <img src={stock[pic]} alt="" />
            {n}
          </button>
        ))}
      <span className="spacer" />
      {navs.slice(6).map(navItem)}
      <button className="sprofile" onClick={x.account}>
        <b>{picture}</b>
        <span>
          <strong>{profile}</strong>
          {pro && <em>PRO</em>}
          <small>Personal account</small>
        </span>
        <Ellipsis size={18} />
      </button>
    </aside>
  )
  const header = (
    <div className="ss-header">
      <button
        className="iconbtn"
        title="Toggle sidebar"
        onClick={() => (innerWidth <= 950 ? D(!drawer) : C(!collapsed))}
      >
        {innerWidth <= 950 ? <Menu size={18} /> : <PanelLeft size={18} />}
      </button>
      <i />
      <button onClick={() => visit('home')}>Workspace</button>
      <ChevronRight size={14} />
      <b>{title}</b>
      {view === 'brand' && (
        <>
          <ChevronRight size={14} />
          <b>{kits.data.brand?.name || 'Maison Ora'}</b>
        </>
      )}
      <span className="spacer" />
      <button className="ssearch" onClick={() => S('Search studio')}>
        <Search size={16} />
        <span>Search studio</span>
        <small>Ctrl K</small>
      </button>
      <button className="iconbtn" aria-label="Notifications" onClick={() => visit('planner')}>
        <Bell size={19} />
      </button>
      {windows}
    </div>
  )
  const toggle = (id: string) => fav(stars.includes(id) ? stars.filter((v) => v !== id) : [...stars, id])
  const filtered = projects.filter((v) => v.name.toLowerCase().includes(query.toLowerCase()))
  const search = (
    <input
      autoFocus
      type="search"
      placeholder="Search projects and templates"
      style={{ width: '100%', margin: '18px 0' }}
      value={query}
      onChange={(e) => Q(e.target.value)}
    />
  )
  const common = { ...x, projects, username: username.trim(), importFile: () => file.current?.click() }
  return (
    <div className={'ss s-shell ' + (drawer ? 's-drawer ' : '') + (collapsed ? 's-collapse' : '')}>
      {drawer && <button className="s-backdrop" aria-label="Close sidebar" onClick={() => D(false)} />}
      {sidebar}
      <div style={{ minWidth: 0 }}>
        {header}
        <div className={'ss-body ss-' + view}>
          <input
            type="file"
            hidden
            ref={file}
            accept=".json,.jpg,.jpeg,.png,.webp"
            onChange={(e) => {
              if (e.target.files?.[0]) x.importFile(e.target.files[0])
              e.target.value = ''
            }}
          />
          {view === 'home' && <Home {...common} />}
          {view === 'templates' && <Templates {...common} />}
          {view === 'create' && <Create go={go} open={open} />}
          {view === 'planner' && (
            <Agenda schedule={x.schedule} open={show} projects={projects} workspace={workspace} />
          )}
          {view === 'brand' && <BrandView {...x} advanced={() => x.advanced('Brand')} />}
          {view === 'media' && <Media {...x} />}
          {['quick', 'info', 'packs'].includes(view) && (
            <Guided
              mode={view as 'quick' | 'info' | 'packs'}
              onMode={go}
              open={open}
              pro={pro}
              plan={x.account}
              media={x.media}
              templates={() => go('templates')}
              workspace={workspace}
              brand={kits.data.brand}
            />
          )}
          {view === 'projects' && (
            <Projects
              {...common}
              stars={stars}
              toggle={toggle}
              prefs={prefs}
              team={teamName}
              settings={() => visit('settings')}
              trash={(v) => bin([...trash, v])}
            />
          )}
          {view === 'trash' && (
            <>
              <h1>Trash</h1>
              <p style={{ margin: '24px 0' }}>
                Projects hidden from your library stay on this device until you restore them.
              </p>
              {list
                .filter((v) => trash.includes(v.id))
                .map((v) => (
                  <div className="srow" key={v.id}>
                    <b>{v.name}</b>
                    <span className="spacer" />
                    <button className="sb" onClick={() => bin(trash.filter((id) => id !== v.id))}>
                      Restore
                    </button>
                  </div>
                ))}
              {!trash.length && <small>Trash is empty</small>}
            </>
          )}
          {view === 'settings' && (
            <Settings
              x={x}
              prefs={prefs}
              onPrefs={P}
              username={username}
              team={team}
              picture={picture}
              avatar={avatar}
              saveProfile={(name, pic) => {
                U(name)
                A(pic)
              }}
              saveTeam={W}
            />
          )}
          {view === 'help' && (
            <>
              <h1>Help & support</h1>
              <h2 style={{ margin: '32px 0 12px' }}>Start with your content</h2>
              <p>
                Paste a headline and one idea per line. Choose a style, check your pages and then open
                the editor.
              </p>
              <button className="sb dark" style={{ margin: '20px 0' }} onClick={() => go('quick')}>
                Quick create
              </button>
              {[
                'Search studio · Ctrl K',
                'Save project · Ctrl S',
                'Undo · Ctrl Z',
                'Redo · Ctrl Shift Z',
                'Edit text · Double-click the text on the canvas',
                'Export · Open a design and choose Export',
                'Online images · Review the source and credit before publishing',
                'Scheduling · Keep the app open for automatic posting',
              ].map((t) => (
                <div className="srow" key={t}>
                  {t}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      {dialog && (
        <Dialog title={dialog} close={() => S('')}>
          {dialog === 'Workspace' ? (
            <>
              <p>Rename this workspace on your device.</p>
              <input
                aria-label="Workspace name"
                placeholder="Your workspace"
                value={team}
                onChange={(e) => W(e.target.value)}
                maxLength={26}
              />
              <button className="sb dark" onClick={() => S('')}>
                Done
              </button>
            </>
          ) : (
            <>
              {search}
              {filtered.map((v) => (
                <div className="srow" key={v.id}>
                  <button onClick={() => show(v.id)}>{v.name}</button>
                  <span className="spacer" />
                  <button aria-label="Favourite" onClick={() => toggle(v.id)}>
                    <Bookmark size={17} fill={stars.includes(v.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
              ))}
              {gallery
                .filter((g) => g[1].toLowerCase().includes(query.toLowerCase()))
                .map((g) => (
                  <div className="srow" key={g[0]}>
                    <button onClick={() => show(g[0])}>{g[1]}</button>
                    <span className="spacer" />
                    <small>Template</small>
                  </div>
                ))}
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}

type Preferences = {
  layout: string
  sort: string
  zone: string
  language: string
  samples: boolean
  confirm: boolean
}
type Folder = { id: string; name: string; items: string[] }
const samples = [
  ['coast', 'Coastal Forms', 'Maison Ora'],
  ['sound', 'Sound in focus', 'Aural Studio'],
  ['field', 'Field Notes', 'Field Notes'],
  ['neroli', 'Botanical care', 'Maison Ora'],
  ['forma', 'The sling chair', 'Atelier Forma'],
]
const initialFolders = ['Maison Ora', 'Atelier Forma', 'Field Notes', 'Aural Studio'].map((name, i) => ({
  name,
  id: 'example' + i,
  items: samples.filter((s) => s[2] === name).map((s) => s[0]),
}))
const sorts = ['Last edited', 'Oldest first', 'Name A–Z', 'Name Z–A']
function Tabs({
  tabs,
  value,
  select,
}: {
  tabs: string[]
  value: string
  select: (tab: string) => void
}) {
  return (
    <div className="s-tabs">
      {tabs.map((tab) => (
        <button key={tab} className={value === tab ? 'sel' : ''} onClick={() => select(tab)}>
          {tab}
        </button>
      ))}
    </div>
  )
}
function Projects({
  projects,
  workspace,
  go,
  open,
  start,
  importFile,
  stars,
  toggle,
  prefs,
  team,
  settings,
  trash,
  notify,
}: Pick<WorkProps, 'workspace' | 'go' | 'open' | 'start' | 'notify'> & {
  projects: Summary[]
  importFile: () => void
  stars: string[]
  toggle: (id: string) => void
  prefs: Preferences
  team: string
  settings: () => void
  trash: (id: string) => void
}) {
  const [folders, save] = useStored<Folder[]>(workspace + '.folders', initialFolders)
  const [tab, T] = useState('All projects'),
    [folder, F] = useState(''),
    [query, Q] = useState(''),
    [layout, L] = useState(prefs.layout),
    [sort, S] = useState(prefs.sort),
    [format, B] = useState('All formats'),
    [page, P] = useState(0)
  const [confirm, ask] = useState(false)
  const [modal, M] = useState(''),
    [name, N] = useState(''),
    [target, A] = useState('')
  const [dims, cache] = useStored<Record<string, string>>(workspace + '.formats', {})
  const [docs, D] = useState<Record<string, Project>>({}),
    [indexing, indexingSet] = useState(false)
  const root = folders.find((f) => f.id === folder),
    edit = folders.find((f) => f.id === target)
  const demo = tab === 'All projects' && prefs.samples
  const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase())
  const visible = folders.filter(
    (f) =>
      match(f.name) &&
      (demo || !f.id.startsWith('example') || projects.some((p) => f.items.includes(p.id))),
  )
  const ordered = projects
    .filter(
      (p) =>
        match(p.name) &&
        (!root || root.items.includes(p.id)) &&
        (tab !== 'Favourites' || stars.includes(p.id)),
    )
    .sort((a, b) =>
      sort === sorts[2]
        ? a.name.localeCompare(b.name)
        : sort === sorts[3]
          ? b.name.localeCompare(a.name)
          : (Date.parse(b.updated) - Date.parse(a.updated)) * (sort === sorts[1] ? -1 : 1),
    )
  const key = (p: Summary) => p.id + '-' + p.revision
  const rows: Summary[] = [
    ...ordered.filter((p) => format === 'All formats' || dims[key(p)] === format),
    ...(demo && (format === 'All formats' || format === 'portrait')
      ? samples
          .filter(([id, name]) => match(name) && (!root || root.items.includes(id)))
          .map(([id, name]) => ({ id, name, revision: 0, updated: '' }))
      : []),
  ]
  if (sort === sorts[2] || sort === sorts[3])
    rows.sort((a, b) => a.name.localeCompare(b.name) * (sort === sorts[2] ? 1 : -1))
  const count = Math.ceil(rows.length / 5),
    num = Math.min(Math.max(0, count - 1), page)
  const current = rows.slice(num * 5, num * 5 + 5)
  const targetProject = rows.find((v) => v.id === target)
  const reset = (tab: string, folder = '') => {
    T(tab)
    F(folder)
    P(0)
    Q('')
    B('All formats')
  }
  const close = () => {
    M('')
    A('')
    N('')
    ask(false)
  }
  const openDoc = (v: Summary) => {
    if (!v.updated) start(v.id)
    else
      request<Project>('/' + v.id)
        .then(open)
        .catch((e) => notify(e.message))
  }
  const pending = ordered.filter((v) => !dims[key(v)])
  // Project summaries omit the canvas format. Index lazily and retain only the visible thumbnails.
  useEffect(() => {
    let live = true
    const items = current.filter((v) => v.updated)
    const index = { ...dims }
    async function load() {
      D({})
      indexingSet(format !== 'All formats' && pending.length > 0)
      for (const v of [
        ...items,
        ...(format !== 'All formats' ? pending.filter((v) => !items.includes(v)) : []),
      ]) {
        if (!live) return
        try {
          const doc = await request<Project>('/' + v.id)
          if (!live) return
          index[key(doc)] = doc.format
          if (items.includes(v)) D((old) => ({ ...old, [v.id]: doc }))
        } catch {
          if (live) notify('Could not preview ' + v.name)
        }
      }
      if (live) {
        indexingSet(false)
        if (Object.keys(index).length)
          cache(
            Object.fromEntries(
              projects
                .map(key)
                .filter((k) => index[k])
                .map((k) => [k, index[k]]),
            ),
          )
      }
    }
    void load()
    return () => {
      live = false
    }
  }, [current.map(key).join(), format, projects.map(key).join(), query, tab, folder])
  function saveFolder() {
    if (!name.trim()) return
    if (edit) save(folders.map((f) => (f === edit ? { ...f, name: name.trim() } : f)))
    else {
      save([{ name: name.trim(), id: id(), items: [] }, ...folders])
      reset('All projects')
    }
    close()
  }
  const move = (dest: string) => {
    save(
      folders.map((f) => ({
        ...f,
        items: [...f.items.filter((i) => i !== target), ...(dest === f.id ? [target] : [])],
      })),
    )
    close()
    notify(dest ? 'Moved to ' + folders.find((f) => f.id === dest)?.name : 'Removed from folder')
  }
  const date = (v: string) =>
    new Date(v).toLocaleString(prefs.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: prefs.zone,
    })
  return (
    <div className="ws-project">
      <div className="sx">
        <h1>Projects</h1>
        <span className="spacer" />
        <button className="sb" onClick={() => M('New folder')}>
          <FolderPlus size={17} />
          New folder
        </button>
        <button className="sb dark" onClick={() => go('create')}>
          <Plus size={17} />
          New design
          <ChevronDown size={14} />
        </button>
      </div>
      <Tabs
        tabs={['All projects', 'My designs', 'Shared with me', 'Favourites']}
        value={tab}
        select={(t) => reset(t)}
      />
      {tab === 'Shared with me' ? (
        <div className="ws-empty">
          <h2>Open a shared design</h2>
          <p>Import an editable Social Studio JSON file to work on your own copy.</p>
          <button className="sb" onClick={importFile}>
            <Upload size={16} />
            Import design
          </button>
        </div>
      ) : (
        <>
          <div className="sx ws-controls">
            <label className="sx sfield">
              <Search size={17} />
              <input
                type="search"
                placeholder="Search folders and designs"
                value={query}
                onChange={(e) => {
                  Q(e.target.value)
                  P(0)
                }}
              />
            </label>
            <select
              aria-label="Filter by format"
              value={format}
              onChange={(e) => {
                B(e.target.value)
                P(0)
              }}
            >
              <option>All formats</option>
              {Object.entries(formats).map(([k, v]) => (
                <option key={k} value={k}>
                  {v[2]}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort designs"
              value={sort}
              onChange={(e) => {
                S(e.target.value)
                P(0)
              }}
            >
              {sorts.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <div className="ws-switch">
              {['grid', 'list'].map((v, i) => (
                <button
                  key={v}
                  className="iconbtn"
                  aria-label={v + ' view'}
                  aria-pressed={v === layout}
                  onClick={() => L(v)}
                >
                  {i ? <List size={17} /> : <LayoutGrid size={17} />}
                </button>
              ))}
            </div>
          </div>
          {!root && tab === 'All projects' && (
            <>
              <div className="sx ws-sub">
                <h2>Folders</h2>
                <span className="spacer" />
                <small>
                  {visible.length} folder{visible.length === 1 ? '' : 's'}
                </small>
              </div>
              <div className="ws-folders">
                {visible.map((f) => {
                  const total = projects.filter((v) => f.items.includes(v.id)).length,
                    examples = demo ? samples.filter((s) => f.items.includes(s[0])).length : 0
                  return (
                    <div key={f.id} className="sx">
                      <button className="sx" onClick={() => reset('All projects', f.id)}>
                        <i>
                          <FolderClosed size={25} />
                        </i>
                        <span>
                          <strong>{f.name}</strong>
                          <small>
                            {total || !examples
                              ? total + ' design' + (total === 1 ? '' : 's')
                              : examples + ' example' + (examples === 1 ? '' : 's')}
                          </small>
                        </span>
                      </button>
                      <button
                        className="iconbtn"
                        aria-label={'Manage ' + f.name}
                        onClick={() => {
                          A(f.id)
                          N(f.name)
                          M('Manage folder')
                        }}
                      >
                        <Ellipsis size={17} />
                      </button>
                    </div>
                  )
                })}
                {!visible.length && <small>No folders yet.</small>}
              </div>
            </>
          )}
          <div className="sx ws-sub">
            {root && (
              <button aria-label="Back to folders" className="iconbtn" onClick={() => reset(tab)}>
                <ChevronLeft />
              </button>
            )}
            <h2>{root?.name || (tab === 'All projects' ? 'Recent designs' : tab)}</h2>
            <span className="spacer" />
            <button className="sx" onClick={settings}>
              <small>{team}</small>
              <ChevronDown size={14} />
            </button>
          </div>
          <div className={'ws-designs ws-' + layout}>
            {current.map((v) => {
              const d = docs[v.id],
                n = d?.pages.length || gallery.find((g) => g[0] === v.id)?.[3] || 1
              return (
                <div key={v.id}>
                  <button className="ws-open" onClick={() => openDoc(v)}>
                    <div className="ws-thumbnail">
                      {!v.updated ? (
                        <Art id={v.id} />
                      ) : d ? (
                        <Preview p={d.pages[0]} format={d.format} lang={d.locale} />
                      ) : (
                        <FolderClosed />
                      )}
                      {n > 1 && <i>{n} pages</i>}
                    </div>
                    <span>
                      <strong>{v.name}</strong>
                      <small>
                        {!v.updated ? 'Example · ' + (n > 1 ? 'Carousel' : 'Post') : date(v.updated)}
                      </small>
                    </span>
                  </button>
                  <button
                    className="iconbtn"
                    aria-label={'Options for ' + v.name}
                    onClick={() => {
                      A(v.id)
                      M(v.name)
                    }}
                  >
                    <Ellipsis size={18} />
                  </button>
                </div>
              )
            })}
          </div>
          {!rows.length && (
            <div className="ws-empty">
              <p>
                {indexing
                  ? 'Checking project formats…'
                  : query || format !== 'All formats'
                    ? 'No matching designs.'
                    : root
                      ? 'Choose a design’s options to move it into this folder.'
                      : tab === 'Favourites'
                        ? 'Choose a design’s options and select Add to favourites.'
                        : 'Open a template or import a design.'}
              </p>
              <button className="sb" onClick={importFile}>
                <Upload size={16} />
                Import design
              </button>
            </div>
          )}
          {rows.length > 0 && (
            <div className="sx ws-pages">
              <small>
                {num * 5 + 1}–{num * 5 + current.length} of {rows.length} designs
              </small>
              <span className="spacer" />
              <button
                className="sb"
                aria-label="Previous page"
                disabled={!num}
                onClick={() => P(num - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: count }, (_, i) => i)
                .filter((i) => i === 0 || i === count - 1 || Math.abs(i - num) <= 1)
                .map((i) => (
                  <button key={i} aria-current={num === i ? 'page' : undefined} onClick={() => P(i)}>
                    {i + 1}
                  </button>
                ))}
              <button
                className="sb"
                aria-label="Next page"
                disabled={count <= num + 1}
                onClick={() => P(num + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
      {modal && (
        <Dialog title={modal} close={close}>
          {confirm ? (
            <div className="ws-modal">
              <p>
                {edit
                  ? 'Remove this folder? All designs will be kept.'
                  : 'Move this design to trash? You can restore it later.'}
              </p>
              <button
                className="sb dark"
                onClick={() => {
                  if (edit) save(folders.filter((f) => f !== edit))
                  else trash(target)
                  close()
                }}
              >
                {edit ? 'Confirm removal' : 'Confirm move'}
              </button>
              <button className="sb" onClick={() => ask(false)}>
                Cancel
              </button>
            </div>
          ) : targetProject ? (
            <div className="ws-modal">
              <button className="sb dark" onClick={() => openDoc(targetProject)}>
                {targetProject.updated ? 'Open design' : 'Use this example'}
              </button>
              {targetProject.updated && (
                <button
                  className="sb"
                  onClick={() => {
                    toggle(target)
                    close()
                  }}
                >
                  <Bookmark size={16} />
                  {stars.includes(target) ? 'Remove from favourites' : 'Add to favourites'}
                </button>
              )}
              {folders.length > 0 && (
                <>
                  <label>Move to folder</label>
                  <select
                    aria-label="Move to folder"
                    value={folders.find((f) => f.items.includes(target))?.id || ''}
                    onChange={(e) => move(e.target.value)}
                  >
                    <option value="">No folder</option>
                    {folders
                      .filter(
                        (f) =>
                          prefs.samples ||
                          !f.id.startsWith('example') ||
                          projects.some((p) => f.items.includes(p.id)),
                      )
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </>
              )}
              {targetProject.updated && (
                <button
                  className="sb"
                  onClick={() => {
                    if (prefs.confirm) ask(true)
                    else {
                      trash(target)
                      close()
                    }
                  }}
                >
                  <Trash2 size={16} />
                  Move to trash
                </button>
              )}
            </div>
          ) : (
            <form
              className="ws-modal"
              onSubmit={(e) => {
                e.preventDefault()
                saveFolder()
              }}
            >
              <input
                autoFocus
                value={name}
                maxLength={50}
                aria-label="Folder name"
                placeholder="Folder name"
                onChange={(e) => N(e.target.value)}
              />
              <button disabled={!name.trim()} className="sb dark">
                {edit ? 'Save changes' : 'Create folder'}
              </button>
              {edit && (
                <button type="button" className="sb" onClick={() => ask(true)}>
                  Remove folder
                </button>
              )}
            </form>
          )}
        </Dialog>
      )}
    </div>
  )
}

const plans = [
  [
    'Free',
    'For the occasional post',
    'Essential design tools',
    'Starter photos and backgrounds',
    'Image and carousel exports',
  ],
  [
    'Starter',
    'For regular content creation',
    'Everything in Free',
    'Industry template collections',
    'Reusable brand presets',
  ],
  [
    'Pro',
    'For multi-brand campaigns',
    'Everything in Starter',
    'Full template and background library',
    'Motion exports and auto-publishing',
  ],
]
function Settings({
  x,
  prefs,
  onPrefs,
  username,
  team,
  picture,
  avatar,
  saveProfile,
  saveTeam,
}: {
  x: WorkProps
  prefs: Preferences
  onPrefs: (p: Preferences) => void
  username: string
  team: string
  picture: ReactNode
  avatar: string
  saveProfile: (s: string, pic: string) => void
  saveTeam: (s: string) => void
}) {
  const [tab, T] = useState('Account'),
    [modal, M] = useState(''),
    [draft, N] = useState(''),
    [image, I] = useState(''),
    [busy, B] = useState(false)
  const [status, account] = useState<{ signedIn?: boolean; email?: string }>({})
  useEffect(() => {
    let live = true
    void studioFetch('/api/billing')
      .then((r) => (r.ok ? r.json() : {}))
      .then((s) => {
        if (live && s) account(s)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const update = (change: Partial<Preferences>) => onPrefs({ ...prefs, ...change })
  const file = useRef<HTMLInputElement>(null)
  const edit = (profile: boolean) => {
    N(profile ? username : team)
    I(avatar)
    M(profile ? 'Edit profile' : 'Rename workspace')
  }
  const zones = Array.from(new Set([prefs.zone, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])]))
  const Device = desktop ? Monitor : native ? Smartphone : Globe
  const teamName = team.trim() || 'My studio'
  const workspace = (
    <>
      <h2>Default workspace</h2>
      <div className="sx ws-identity">
        <i>{teamName[0]}</i>
        <span>
          <strong>{teamName}</strong>
          <small>Team workspace · This device</small>
        </span>
        <button className="sb" onClick={() => edit(false)}>
          <Pencil size={16} />
          Rename workspace
        </button>
      </div>
    </>
  )
  const region = (
    <div className="ws-region">
      <label>
        Project date language
        <select value={prefs.language} onChange={(e) => update({ language: e.target.value })}>
          {[
            ['en-GB', 'English'],
            ['fr-FR', 'Français'],
            ['de-DE', 'Deutsch'],
            ['es-ES', 'Español'],
            ['pt-PT', 'Português'],
            ['ar', 'العربية'],
          ].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Project time zone
        <select value={prefs.zone} onChange={(e) => update({ zone: e.target.value })}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
    </div>
  )
  const row = (label: string, button: ReactNode) => (
    <div className="srow">
      {label}
      <span className="spacer" />
      {button}
    </div>
  )
  return (
    <div className="ws-settings">
      <div className="sx">
        <h1>Settings</h1>
        <span className="spacer" />
        <button className="sb" onClick={x.account}>
          {status.signedIn ? <LogOut size={16} /> : <UserRound size={16} />}
          {status.signedIn ? 'Sign out' : 'Manage account'}
        </button>
      </div>
      <Tabs
        tabs={['Account', 'Workspaces', 'Preferences', 'Publishing', 'Notifications']}
        value={tab}
        select={T}
      />
      {tab === 'Account' && (
        <>
          <div className="ws-account">
            <div>
              <h2>Account</h2>
              <div className="sx ws-identity">
                <b>{picture}</b>
                <span>
                  <strong>{username.trim() || 'Your profile'}</strong>
                  <small>{status.email || 'Personal account'}</small>
                </span>
                <button className="sb" onClick={() => edit(true)}>
                  <Pencil size={17} />
                  Edit profile
                </button>
              </div>
              {region}
              <hr />
              {workspace}
            </div>
            <aside>
              <h2>Connected devices</h2>
              <div className="sx ws-device">
                <Device size={20} />
                <span>
                  <strong>
                    {desktop
                      ? navigator.userAgent.includes('Linux')
                        ? 'Linux desktop'
                        : 'Desktop app'
                      : native
                        ? 'Mobile app'
                        : 'Web browser'}
                  </strong>
                  <small>This device</small>
                </span>
                <button
                  className="iconbtn"
                  aria-label="Device details"
                  onClick={() => M('Device details')}
                >
                  <Ellipsis size={18} />
                </button>
              </div>
              <p>
                Sign in with the same account on desktop, web and mobile to use your plan. Projects and
                preferences stay on this device.
              </p>
              <button className="sb" onClick={x.account}>
                <Settings2 size={16} />
                Manage access
              </button>
            </aside>
          </div>
          <div className="sx ws-title">
            <h2>Plans &amp; access</h2>
            <span className="spacer" />
            <small>One subscription across desktop, web and mobile.</small>
          </div>
          <div className="ws-plans">
            {plans.map(([name, subtitle, ...features], i) => {
              const current = i === (x.pro ? 2 : 0)
              return (
                <div key={name} className={current ? 'active' : ''}>
                  <div className="sx">
                    <h3>{name}</h3>
                    <span className="spacer" />
                    {current && <b>Current plan</b>}
                  </div>
                  <small>{subtitle}</small>
                  {features.map((f) => (
                    <div key={f} className="sx">
                      <Check size={16} />
                      {f}
                    </div>
                  ))}
                  <button
                    className={'sb ' + (i === 2 ? 'dark' : '')}
                    onClick={() => (i === 2 ? x.account() : M('Compare features'))}
                  >
                    {i === 2 && <CreditCard size={17} />}
                    {i === 2 ? (x.pro ? 'Manage subscription' : 'View Pro access') : 'Compare features'}
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}
      {tab === 'Workspaces' && (
        <div className="ws-pane">
          {workspace}
          {row(
            'Workspace appearance and identity',
            <button className="sb" onClick={() => x.advanced('Brand')}>
              Customise
            </button>,
          )}
          {row(
            'Design colours, fonts and logos',
            <button className="sb" onClick={() => x.go('brand')}>
              Brand kits
            </button>,
          )}
          {row(
            'Change the signed-in account',
            <button className="sb" onClick={x.account}>
              Manage account
            </button>,
          )}
        </div>
      )}
      {tab === 'Preferences' && (
        <div className="ws-pane">
          <h2>Project preferences</h2>
          {region}
          {row(
            'Default layout',
            <select
              aria-label="Default layout"
              value={prefs.layout}
              onChange={(e) => update({ layout: e.target.value })}
            >
              <option value="grid">Grid</option>
              <option value="list">List</option>
            </select>,
          )}
          {row(
            'Sort projects by',
            <select
              aria-label="Default sort"
              value={prefs.sort}
              onChange={(e) => update({ sort: e.target.value })}
            >
              {sorts.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>,
          )}
          {row(
            'Show example projects and sidebar favourites',
            <input
              aria-label="Show examples"
              type="checkbox"
              checked={prefs.samples}
              onChange={(e) => update({ samples: e.target.checked })}
            />,
          )}
        </div>
      )}
      {tab === 'Publishing' && (
        <div className="ws-pane">
          <h2>Social publishing</h2>
          {row(
            'Connect channels and schedule the current design',
            <button className="sb" onClick={x.schedule}>
              Publishing options
            </button>,
          )}
          {row(
            'Review scheduled posts and reminders',
            <button className="sb" onClick={() => x.go('planner')}>
              Open planner
            </button>,
          )}
        </div>
      )}
      {tab === 'Notifications' && (
        <div className="ws-pane">
          <h2>In-app alerts</h2>
          {row(
            'Ask before moving a project to trash',
            <input
              aria-label="Confirm trash"
              type="checkbox"
              checked={prefs.confirm}
              onChange={(e) => update({ confirm: e.target.checked })}
            />,
          )}
          {row(
            'Review post reminders and publishing issues',
            <button className="sb" onClick={() => x.go('planner')}>
              Open planner
            </button>,
          )}
        </div>
      )}
      {modal && (
        <Dialog title={modal} close={() => M('')}>
          {modal === 'Compare features' ? (
            <>
              <p>
                Starter collections are included with Pro during testing. Starter is not sold separately
                yet.
              </p>
              {plans.map(([name, subtitle, ...features]) => (
                <div key={name}>
                  <h3>{name}</h3>
                  <p>{features.join(' · ')}</p>
                </div>
              ))}
              <button
                className="sb dark"
                onClick={() => {
                  M('')
                  x.go('packs')
                }}
              >
                Browse industry packs
              </button>
            </>
          ) : modal === 'Device details' ? (
            <>
              <p>
                {status.email || 'This profile'} · {x.pro ? 'Pro' : 'Free'}
              </p>
              <p>
                Only this device is shown here. To switch accounts or manage this device’s access, open
                the account panel.
              </p>
              <button
                className="sb dark"
                onClick={() => {
                  M('')
                  x.account()
                }}
              >
                Manage account
              </button>
            </>
          ) : (
            <form
              className="ws-modal"
              onSubmit={(e) => {
                e.preventDefault()
                if (modal === 'Edit profile') saveProfile(draft.trim(), image)
                else saveTeam(draft.trim())
                M('')
                x.notify('Saved on this device.')
              }}
            >
              {modal === 'Edit profile' && (
                <div className="sx ws-identity">
                  <b>
                    {image ? (
                      <img className="ws-avatar" src={image} alt="Profile preview" />
                    ) : (
                      <UserRound />
                    )}
                  </b>
                  <input
                    type="file"
                    hidden
                    accept="image/png,image/jpeg,image/webp"
                    ref={file}
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (!f) return
                      B(true)
                      try {
                        I(await photo(f, false, 240))
                      } catch (e) {
                        x.notify(String(e))
                      } finally {
                        B(false)
                      }
                    }}
                  />
                  <button type="button" className="sb" onClick={() => file.current?.click()}>
                    Choose photo
                  </button>
                  {image && (
                    <button type="button" onClick={() => I('')}>
                      Remove
                    </button>
                  )}
                </div>
              )}
              <label>
                {modal === 'Edit profile' ? 'Display name' : 'Workspace name'}
                <input
                  autoFocus
                  value={draft}
                  placeholder={modal === 'Edit profile' ? 'Your profile' : 'My studio'}
                  maxLength={modal === 'Edit profile' ? 28 : 26}
                  onChange={(e) => N(e.target.value)}
                />
              </label>
              <button disabled={busy} className="sb dark">
                Save changes
              </button>
            </form>
          )}
        </Dialog>
      )}
    </div>
  )
}
