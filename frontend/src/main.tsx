import { BrandPanel, PackPanel } from './Kits'
import { neutral, withBrand, type Brand } from './brand'
import { Palette, PackageOpen } from 'lucide-react'
import { useAccess, PlanButton, PlanDialog } from './Billing'
import { useCanvas } from './Canvas'
import { revise, stack } from './layers'
import { Boxes, ListTree, Scan } from 'lucide-react'
import WindowControls from './WindowControls'
import { desktop, desktopWindow } from './platform'
import { createRoot } from 'react-dom/client'
import React, { useEffect, useRef, useState } from 'react'
import {
  LayoutTemplate,
  Layers3,
  FolderOpen,
  Type,
  ImagePlus,
  Check,
  Undo2,
  Redo2,
  ChevronDown,
  CopyPlus,
  Trash2,
  Plus,
  FileDown,
  CalendarClock,
  Upload,
  Download,
  ArrowLeft,
  ArrowRight,
  Monitor,
  Smartphone,
  Square,
  Play,
  Pause,
  X,
  CheckCircle2,
  Save,
  FilePlus2,
  Sun,
  Moon,
  AlignLeft,
  AlignCenter,
  Copy,
  Maximize,
  Minimize,
  Languages,
  MessageCircle,
  LoaderCircle,
  AlertCircle,
} from 'lucide-react'
import {
  makePage,
  blankPage,
  createProject,
  clonePage,
  importProject,
  templates,
  formats,
  families,
  accents,
  type Project,
  type Summary,
  type Page,
  type Copy as Text,
  type Format,
  type Locale,
} from './model'
import { paint, photo, pattern } from './render'
import { deliver, jpeg } from './export'
import { request, useProjects } from './project'
import Planner from './Planner'
import './style.css'
const tools = [
  ['Templates', LayoutTemplate],
  ['Brand', Palette],
  ['Backgrounds', Layers3],
  ['Packs', PackageOpen],
  ['Objects', Boxes],
  ['Text', Type],
  ['Layers', ListTree],
  ['Photo', ImagePlus],
  ['Resize', Maximize],
  ['Caption', MessageCircle],
  ['Projects', FolderOpen],
] as const
type Tool = (typeof tools)[number][0]
const previews = templates.map((_, i) => makePage(i))
const types = [
  ['png', 'PNG', 'Current page'],
  ['jpg', 'JPEG', 'Current page'],
  ['webp', 'WebP', 'Current page'],
  ['pdf', 'PDF document', 'All pages'],
  ['zip', 'JPEG carousel + copy', 'ZIP · all pages'],
  ['mp4', 'MP4 motion', 'Silent · all pages'],
  ['json', 'Editable project', 'JSON · all pages'],
]
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Could not complete that action.')
function Preview({
  p,
  format = 'portrait',
  lang = 'en',
  blank = false,
}: {
  p: Page
  format?: Format
  lang?: Locale
  blank?: boolean
}) {
  const r = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = r.current!
    const tmp = document.createElement('canvas')
    let live = true
    if (blank) {
      canvas.width = 280
      canvas.height = 172
      const ctx = canvas.getContext('2d')!
      ctx.scale(280 / 1080, 280 / 1080)
      pattern(ctx, p, 1080, 663)
      return
    }
    paint(tmp, p, format, lang, 0.26)
      .then(() => {
        if (live) {
          canvas.width = tmp.width
          canvas.height = tmp.height
          canvas.getContext('2d')!.drawImage(tmp, 0, 0)
        }
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [p, lang, format, blank])
  return <canvas ref={r} />
}
function Range({
  label,
  value,
  min,
  max,
  fn,
  unit = '',
}: {
  label: string
  value: number
  min: number
  max: number
  fn: (v: number) => void
  unit?: string
}) {
  return (
    <label className="range">
      <span>
        {label}
        <b>
          {value}
          {unit}
        </b>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => fn(+e.target.value)} />
    </label>
  )
}
function Studio() {
  const { kits, p, edit, save, ready, status, canUndo, canRedo, undo, redo, replace } = useProjects()
  const [selected, select] = useState(0),
    [tool, choose] = useState<Tool>('Templates'),
    [drawer, open] = useState(false),
    [full, focus] = useState(false)
  const [list, library] = useState<Summary[]>([]),
    [modal, show] = useState(''),
    [mode, kind] = useState('png'),
    [busy, loading] = useState(''),
    [error, warn] = useState(''),
    [note, tell] = useState(''),
    [overflow, flag] = useState(false),
    [play, animate] = useState(false)
  const access = useAccess()
  const plan = (reason = '') => {
    access.explain(reason)
    show('plan')
  }
  const restricted = (format: string) =>
    !access.enabled && (format === 'mp4' || (p.pages.length > 5 && ['zip', 'pdf'].includes(format)))
  const cv = useRef<HTMLCanvasElement>(null),
    timer = useRef<number>(0)
  const i = Math.min(selected, p.pages.length - 1),
    pg = p.pages[i],
    lang = p.locale,
    copy = pg[lang],
    fmt = formats[p.format]
  const chosen = pg.brand ?? kits.data.brand ?? neutral
  const starters = React.useMemo(() => previews.map((t) => withBrand(t, chosen)), [chosen])
  const notify = (s: string) => {
    tell(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 4200)
  }
  const change = (patch: Partial<Page>, record = true) =>
    edit({ pages: p.pages.map((a, j) => (j === i ? { ...a, ...patch } : a)) }, record)
  const editor = useCanvas({
    p: pg,
    lang,
    format: p.format,
    change,
    closePanel: () => open(false),
    notify,
    inactive: !ready || play || !!modal,
  })
  const write = (k: keyof Text, v: string) => {
    const layer = stack(pg).find((l) => l.field === k)
    if (layer?.locked) return notify('Unlock this text in Layers first.')
    if (layer) change(revise(pg, layer, lang, v))
    else change({ [lang]: { ...copy, [k]: v } })
  }
  const selectTool = (t: Tool) => {
    if (t !== 'Layers' && t !== 'Objects') editor.reset()
    focus(false)
    choose(t)
    open(true)
    if (t === 'Projects') void refresh()
  }
  const refresh = async () => {
    try {
      await save()
      library(await request<Summary[]>(''))
    } catch (e) {
      notify(errMsg(e))
    }
  }
  async function switchTo(doc: Project) {
    try {
      await save()
      replace(doc)
      select(0)
      choose('Templates')
      open(false)
      animate(false)
    } catch (e) {
      notify(errMsg(e))
    }
  }
  function add(duplicate = false) {
    if (!access.enabled && p.pages.length >= 5)
      return plan('Free supports five pages. Start another project or use Pro for up to twenty.')
    if (p.pages.length === 20) return notify('A project can hold up to 20 pages.')
    const item = duplicate
      ? clonePage(pg)
      : {
          ...makePage(0, chosen),
          style: pg.style,
          light: pg.light,
          accent: pg.accent,
          background: pg.background,
          shade: pg.shade,
        }
    const pages = p.pages.slice()
    pages.splice(i + 1, 0, item)
    edit({ pages })
    select(i + 1)
  }
  function move(dir: number) {
    let a = [...p.pages]
    ;[a[i], a[i + dir]] = [a[i + dir], a[i]]
    edit({ pages: a })
    select(i + dir)
  }
  function applyBrand(b: Brand, all: boolean) {
    const pages = p.pages.map((v, j) => (all || j === i ? withBrand(v, b) : v))
    if (new Blob([JSON.stringify({ ...p, pages })]).size > 16 * 1024 * 1024)
      return notify('Try a smaller logo or apply to just one page.')
    edit({ pages })
    editor.reset()
    open(false)
    notify(all ? 'Theme applied to all pages.' : 'Theme applied to this page.')
  }
  function loadTemplate(idx: number) {
    change({
      ...(idx < 0 ? blankPage(chosen) : makePage(idx, chosen)),
      background: undefined,
      layers: undefined,
      id: pg.id,
    })
    editor.reset()
    open(false)
  }

  useEffect(() => {
    if (!ready) return
    let active = true
    let frame = 0
    const start = performance.now()
    const render = async () => {
      const t = play ? Math.min(1, (performance.now() - start) / (pg.duration * 1000)) : 0
      const tmp = document.createElement('canvas')
      try {
        const tooLong = await paint(
          tmp,
          pg,
          p.format,
          lang,
          play ? 0.6 : 1,
          t,
          editor.editing ? editor.selection : '',
        )
        if (!active || !cv.current) return
        const out = cv.current
        out.width = tmp.width
        out.height = tmp.height
        out.getContext('2d')!.drawImage(tmp, 0, 0)
        flag(tooLong)
        if (play && t < 1) frame = requestAnimationFrame(render)
        else if (play) {
          if (i < p.pages.length - 1) select(i + 1)
          else animate(false)
        }
      } catch (e) {
        notify(errMsg(e))
      }
    }
    void render()
    return () => {
      active = false
      cancelAnimationFrame(frame)
    }
  }, [ready, pg, p.format, lang, play, editor.editing, editor.selection])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal === 'plan') return
      if (e.key === 'Escape') {
        if (!busy) {
          show('')
          focus(false)
          open(false)
          animate(false)
        }
        return
      }
      if (!e.ctrlKey && !e.metaKey) return
      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save()
          .then(() => notify('Project saved locally'))
          .catch((e) => notify(errMsg(e)))
      } else if (
        e.key.toLowerCase() === 'z' &&
        !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function download() {
    if (restricted(mode)) return plan('Choose a single image or editable project to export for free.')
    warn('')
    loading('Preparing…')
    try {
      const out = await deliver(p, i, mode, loading)
      if (out !== 'cancelled') {
        show('')
        notify(out === 'shared' ? 'Share sheet opened' : 'Export ready')
      }
    } catch (e) {
      warn(errMsg(e))
    } finally {
      loading('')
    }
  }
  function field(k: keyof Text, label: string, rows = 1) {
    const props = {
      'aria-label': label,
      value: copy[k],
      maxLength: k === 'caption' ? 4000 : 600,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => write(k, e.target.value),
    }
    return (
      <label className="field">
        {label}
        {rows === 1 ? <input {...props} /> : <textarea {...props} rows={rows} />}
      </label>
    )
  }
  function colors() {
    return (
      <>
        <div className="switch">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              className={pg.light === v ? 'on' : ''}
              onClick={() => change({ light: v })}
            >
              {v ? <Sun /> : <Moon />}
              {v ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
        {pg.brand ? (
          <label className="kit-accent">
            Accent
            <input
              aria-label="Page accent"
              type="color"
              value={pg.brand.accent}
              onChange={(e) => change({ brand: { ...chosen, accent: e.target.value } })}
            />
            <button onClick={() => selectTool('Brand')}>Edit theme</button>
          </label>
        ) : (
          <div className="swatches">
            Accent{' '}
            {Object.entries(accents).map(([k, v]) => (
              <button
                key={k}
                title={k}
                aria-label={k}
                style={{ background: v }}
                onClick={() => change({ accent: k as Page['accent'] })}
              >
                {pg.accent === k && <Check />}
              </button>
            ))}
          </div>
        )}
      </>
    )
  }
  function textTools() {
    return (
      <>
        <div className="switch">
          {(['en', 'fr'] as const).map((loc) => (
            <button key={loc} className={lang === loc ? 'on' : ''} onClick={() => edit({ locale: loc })}>
              {loc === 'en' ? 'English' : 'Français'}
            </button>
          ))}
        </div>
        {field('label', 'Eyebrow')}
        {field('title', 'Headline', 3)}
        {field('body', 'Supporting text', 3)}
        {field('footer', 'Footer')}
        <Range
          label="Headline size"
          value={stack(pg).find((l) => l.field === 'title')?.size ?? pg.size}
          min={32}
          max={150}
          fn={(size) =>
            change({
              size,
              layers: stack(pg).map((l) => (l.field === 'title' ? { ...l, size: undefined } : l)),
            })
          }
        />
        <div className="switch">
          {(['left', 'center'] as const).map((align) => (
            <button
              key={align}
              className={pg.align === align ? 'on' : ''}
              onClick={() => change({ align })}
            >
              {align === 'left' ? <AlignLeft /> : <AlignCenter />}
              {align === 'left' ? 'Left' : 'Centre'}
            </button>
          ))}
        </div>
        <Range label="Vertical position" value={pg.y} min={0} max={90} unit="%" fn={(y) => change({ y })} />
        <label className="field">
          Brand signature
          <select value={pg.logo} onChange={(e) => change({ logo: e.target.value as Page['logo'] })}>
            {pg.brand ? (
              pg.brand.logo && <option value="full">My logo</option>
            ) : (
              <>
                <option value="full">Original logo</option>
                <option value="mark">Original mark</option>
              </>
            )}
            <option value="none">Hidden</option>
          </select>
        </label>
      </>
    )
  }
  async function takeFile(file: File, project = false) {
    try {
      if (project) {
        if (file.size > 16 * 1024 * 1024) throw Error('The project is larger than 16 MB.')
        await switchTo(importProject(await file.text()))
      } else {
        change({ picture: await photo(file), background: undefined })
        choose('Photo')
      }
    } catch (e) {
      notify(errMsg(e))
    }
  }

  function panel() {
    switch (tool) {
      case 'Brand':
        return <BrandPanel key={pg.id} kits={kits} page={pg} notify={notify} apply={applyBrand} />
      case 'Packs':
        return (
          <PackPanel
            kits={kits}
            notify={notify}
            apply={(background) => {
              if (
                new Blob([
                  JSON.stringify({
                    ...p,
                    pages: p.pages.map((v, j) => (i === j ? { ...v, picture: '', background } : v)),
                  }),
                ]).size >
                16 * 1024 * 1024
              )
                return notify('Choose a smaller background for this project.')
              change({ background, picture: '', shade: 30 })
              open(false)
            }}
          />
        )
      case 'Objects':
        return (
          <>
            {editor.addPanel}
            {editor.layerList}
          </>
        )
      case 'Layers':
        return (
          <>
            {editor.layerList}
            {editor.addPanel}
          </>
        )
      case 'Templates':
        return (
          <>
            <button className="lineBtn" onClick={() => loadTemplate(-1)}>
              <FilePlus2 />
              Blank canvas
            </button>
            <div className="eyebrow">
              Starter layouts <span>06</span>
            </div>
            <div className="gallery">
              {templates.map((t, j) => (
                <button
                  className={
                    'tile ' +
                    (!pg.picture && !pg.background && pg.style === starters[j].style ? 'chosen' : '')
                  }
                  key={j}
                  onClick={() => loadTemplate(j)}
                >
                  <Preview p={starters[j]} lang={lang} />
                  <span>{t.name}</span>
                </button>
              ))}
            </div>
          </>
        )
      case 'Backgrounds':
        return (
          <>
            {colors()}
            <button className="lineBtn" onClick={() => selectTool('Packs')}>
              <PackageOpen />
              My background packs
            </button>
            {pg.background && (
              <>
                <small>From your library · {pg.background.name}</small>
                <Range
                  label="Overlay"
                  min={0}
                  max={100}
                  unit="%"
                  value={pg.shade}
                  fn={(shade) => change({ shade })}
                />
              </>
            )}
            <div className="gallery">
              {[12, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5].map((j) => (
                <button
                  className={'tile ' + (!pg.picture && !pg.background && pg.style === j ? 'chosen' : '')}
                  key={j}
                  onClick={() => change({ style: j, picture: '', background: undefined })}
                >
                  <Preview p={{ ...pg, style: j }} blank />
                  <span>{families[j]}</span>
                </button>
              ))}
            </div>
            <Range
              label="Pattern scale"
              min={50}
              max={160}
              value={pg.zoom}
              fn={(zoom) => change({ zoom })}
              unit="%"
            />
            <small>Changing the pattern removes any photo background.</small>
          </>
        )
      case 'Text':
        return (
          <>
            <button className="lineBtn" onClick={editor.addText}>
              <Plus />
              New text layer
            </button>
            {textTools()}
            <div className="compact">
              <Range
                label="Scene duration"
                min={1}
                max={15}
                value={pg.duration}
                fn={(duration) => change({ duration })}
                unit="s"
              />
            </div>
          </>
        )
      case 'Photo':
        return (
          <>
            <label className="drop">
              <ImagePlus />
              Add a photo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  if (e.target.files?.[0]) void takeFile(e.target.files[0])
                  e.target.value = ''
                }}
              />
            </label>
            <small>Drop a JPG, PNG or WebP on the canvas. The project keeps a compressed copy.</small>
            {pg.picture && (
              <>
                <img className="photoPreview" src={pg.picture} alt="Page background" />
                <Range
                  label="Overlay"
                  min={0}
                  max={100}
                  value={pg.shade}
                  fn={(shade) => change({ shade })}
                  unit="%"
                />
                {colors()}
                <button className="lineBtn" onClick={() => change({ picture: '' })}>
                  <Trash2 />
                  Remove photo
                </button>
              </>
            )}
          </>
        )
      case 'Resize':
        return (
          <>
            <small>Sets the canvas size for all pages.</small>
            {Object.entries(formats).map(([k, [w, h, title, net]]) => (
              <button
                key={k}
                className={'format ' + (p.format === k ? 'chosen' : '')}
                onClick={() => {
                  edit({ format: k as Format })
                  open(false)
                }}
              >
                {w > h ? <Monitor /> : w === h ? <Square /> : <Smartphone />}
                <span>
                  {title}
                  <small>
                    {net}
                    <br />
                    {w} × {h}
                  </small>
                </span>
                {p.format === k && <Check />}
              </button>
            ))}
          </>
        )
      case 'Caption':
        return (
          <>
            {field('caption', 'Post caption', 8)}
            <small>
              {copy.caption.length} characters · {lang.toUpperCase()}
            </small>
            {field('alt', 'Alternative text', 5)}
            <button
              className="lineBtn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(copy.caption)
                  notify('Caption copied')
                } catch {
                  notify('Select the caption to copy it.')
                }
              }}
            >
              <Copy />
              Copy caption
            </button>
          </>
        )
      case 'Projects':
        return (
          <>
            <button
              className="lineBtn"
              onClick={() => void switchTo(createProject(kits.data.brand ?? neutral))}
            >
              <FilePlus2 />
              New project
            </button>
            <label className="lineBtn">
              <Upload />
              Import project
              <input
                type="file"
                accept=".json"
                hidden
                onChange={(e) => {
                  if (e.target.files?.[0]) void takeFile(e.target.files[0], true)
                }}
              />
            </label>
            <small>Saved on this device</small>
            {list.map((d) => (
              <div className="saved" key={d.id}>
                <button
                  onClick={async () => {
                    if (d.id === p.id) return
                    try {
                      await switchTo(await request<Project>('/' + d.id))
                    } catch (e) {
                      notify(errMsg(e))
                    }
                  }}
                >
                  {d.name}
                  <small>
                    v{d.revision} · {new Date(d.updated).toLocaleDateString()}
                  </small>
                </button>
                <button
                  title={'Use ' + d.name + ' as template'}
                  onClick={async () => {
                    try {
                      const doc = d.id === p.id ? p : await request<Project>('/' + d.id)
                      const duplicate = importProject(JSON.stringify(doc))
                      await switchTo(duplicate)
                    } catch (e) {
                      notify(errMsg(e))
                    }
                  }}
                >
                  <Copy />
                </button>
                {p.id !== d.id ? (
                  <button
                    aria-label="Delete project"
                    onClick={async () => {
                      if (!confirm('Delete ' + d.name + ' from this device?')) return
                      try {
                        await request('/' + d.id, {
                          method: 'DELETE',
                          headers: { 'If-Match': String(d.revision) },
                        })
                        await refresh()
                      } catch (e) {
                        notify(errMsg(e))
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                ) : (
                  <Check />
                )}
              </div>
            ))}
          </>
        )
    }
  }
  if (!ready) return <div className="boot">Opening Social Studio…</div>
  return (
    <main data-appearance={kits.appearance} className={full ? 'studio focus' : 'studio'}>
      <header className={desktop ? 'top native' : 'top'}>
        <button className="identity" onClick={() => selectTool('Projects')} title="Open projects">
          <img src="/studio.svg" alt="" />
          <b>Social Studio</b>
        </button>
        <input
          className="projectTitle"
          aria-label="Project name"
          value={p.name}
          onBlur={() => {
            if (!p.name.trim()) edit({ name: 'Untitled post' })
          }}
          onChange={(e) => edit({ name: e.target.value.slice(0, 85) })}
        />
        <button
          title={status + ' · Ctrl+S'}
          className={status.startsWith('Save failed') ? 'state bad' : 'state'}
          onClick={() =>
            void save()
              .then(() => notify('Saved locally'))
              .catch((e) => notify(errMsg(e)))
          }
        >
          {status === 'Saved locally' ? <CheckCircle2 /> : <Save />}
          <span>{status}</span>
        </button>
        <div className="grow" />
        <PlanButton access={access} open={() => plan()} />
        <button className="undo" title="Undo" disabled={!canUndo} onClick={undo}>
          <Undo2 />
        </button>
        <button className="undo" title="Redo" disabled={!canRedo} onClick={redo}>
          <Redo2 />
        </button>
        <button className="schedule" aria-label="Schedule" onClick={() => show('planner')}>
          <CalendarClock />
          <span>Schedule</span>
        </button>
        <button
          className="gold"
          onClick={() => {
            warn('')
            show('export')
          }}
        >
          <Download />
          Export
        </button>
        {desktop && <WindowControls host={desktopWindow} save={save} busy={!!busy} warn={notify} />}
      </header>
      <nav>
        {tools.map(([name, Icon]) => (
          <button
            key={name}
            title={name}
            className={tool === name ? 'current' : ''}
            onClick={() => selectTool(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
      </nav>
      <aside className={'left ' + (drawer ? 'visible' : '')}>
        <div className="section">
          <h2>{tool}</h2>
          <button aria-label="Close tools" className="mobile" onClick={() => open(false)}>
            <X />
          </button>
        </div>
        {panel()}
        {tool === 'Templates' && (
          <div className="quick-add">
            <div className="eyebrow">Insert</div>
            {editor.addPanel}
          </div>
        )}
      </aside>
      {drawer && <button aria-label="Close panel" className="scrim" onClick={() => open(false)} />}

      <section className="work">
        {editor.bar ?? (
          <div className="toolbar">
            <button onClick={() => selectTool('Resize')}>
              {fmt[2]}{' '}
              <span>
                {fmt[0]} × {fmt[1]}
              </span>
              <ChevronDown />
            </button>
            <div className="grow" />
            <button
              onClick={() => edit({ locale: lang === 'en' ? 'fr' : 'en' })}
              title="Change copy language"
            >
              <Languages />
              {lang.toUpperCase()}
            </button>
            <button aria-label="Play motion preview" onClick={() => animate(!play)}>
              {play ? <Pause /> : <Play />}
              {pg.duration}s
            </button>
            <button title="Add text" onClick={editor.addText}>
              <Type />
            </button>
            <button
              className="guide-toggle"
              title="Safe margins"
              aria-pressed={editor.guides}
              onClick={editor.toggleGuides}
            >
              <Scan />
            </button>
            <button title="Focus canvas" onClick={() => focus(!full)}>
              {full ? <Minimize /> : <Maximize />}
            </button>
          </div>
        )}
        <div
          onPointerDown={() => editor.reset()}
          className="surface"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (e.dataTransfer.files[0]) void editor.insert(e.dataTransfer.files[0])
          }}
        >
          <div
            className="artboard"
            ref={editor.frame}
            style={{
              width: 'min(100cqw, ' + (100 * fmt[0]) / fmt[1] + 'cqh)',
              aspectRatio: fmt[0] + '/' + fmt[1],
            }}
          >
            <canvas ref={cv} aria-label="Design canvas" />
            {!play && editor.overlay}
          </div>
          {overflow && (
            <button className="warning" onClick={() => selectTool('Text')}>
              <AlertCircle />
              Adjust text size or position
            </button>
          )}
        </div>
        {editor.floating}
        <div className="bottom">
          <div className="pages">
            {p.pages.map((page, j) => (
              <button
                key={page.id}
                title={'Page ' + (j + 1)}
                className={j === i ? 'active' : ''}
                onClick={() => {
                  select(j)
                  animate(false)
                }}
              >
                <Preview p={page} format={p.format} lang={lang} />
                <em>{j + 1}</em>
              </button>
            ))}
            <button className="plus" title="Add page" onClick={() => add()}>
              <Plus />
            </button>
          </div>
          <span className="zoom-readout">{Math.round(((editor.scale * 1080) / fmt[0]) * 100)}%</span>
          <span>
            {i + 1} / {p.pages.length}
          </span>
          <button title="Move left" disabled={!i} onClick={() => move(-1)}>
            <ArrowLeft />
          </button>
          <button title="Move right" disabled={i === p.pages.length - 1} onClick={() => move(1)}>
            <ArrowRight />
          </button>
          <button title="Duplicate page" onClick={() => add(true)}>
            <CopyPlus />
          </button>
          <button
            title="Delete page"
            disabled={p.pages.length === 1}
            onClick={() => {
              edit({ pages: p.pages.filter((_, j) => j !== i) })
              select(Math.max(0, i - 1))
            }}
          >
            <Trash2 />
          </button>
        </div>
      </section>
      <aside className="right">
        {editor.inspector ? (
          <>
            {editor.inspector}
            {editor.layerList}
          </>
        ) : (
          <>
            <div className="section">
              <h2>{tool === 'Text' ? 'Page settings' : 'Edit page'}</h2>
              <span>{String(i + 1).padStart(2, '0')}</span>
            </div>
            {tool !== 'Text' && textTools()}
            <Range
              label="Scene duration"
              min={1}
              max={15}
              value={pg.duration}
              fn={(duration) => change({ duration })}
              unit="s"
            />
            {tool === 'Text' && colors()}
            {editor.layerList}
          </>
        )}
      </aside>
      {modal === 'plan' && <PlanDialog save={save} access={access} close={() => show('')} />}
      {modal === 'planner' && (
        <Planner
          allowAutomatic={access.enabled}
          close={() => show('')}
          name={p.name}
          caption={copy.caption}
          alt={copy.alt}
          image={() => jpeg(p, i)}
        />
      )}
      {modal === 'export' && (
        <div
          className="shade"
          onClick={(e) => {
            if (!busy && e.target === e.currentTarget) show('')
          }}
        >
          <section className="dialog" role="dialog" aria-label="Export design">
            <div className="section">
              <h2>Export design</h2>
              <button disabled={!!busy} title="Close export" onClick={() => show('')}>
                <X />
              </button>
            </div>
            <small>
              {fmt[0]} × {fmt[1]} px · {p.pages.length} {p.pages.length === 1 ? 'page' : 'pages'} ·{' '}
              {lang.toUpperCase()}
            </small>
            <div className="types">
              {types.map(([t, title, detail]) => (
                <button
                  disabled={!!busy}
                  key={t}
                  className={t === mode ? 'chosen' : ''}
                  onClick={() => {
                    if (restricted(t))
                      return plan(
                        t === 'mp4'
                          ? 'Motion export requires Pro. You can export still images for free.'
                          : 'Pro exports longer carousels. Single images and editable backups remain available.',
                      )
                    kind(t)
                    warn('')
                  }}
                >
                  {title}
                  <small>
                    {restricted(t) ? 'Pro · ' : ''}
                    {detail}
                  </small>
                </button>
              ))}
            </div>
            {error && <p role="alert">{error}</p>}
            <button className="gold lineBtn" disabled={!!busy} onClick={download}>
              {busy ? <LoaderCircle /> : <FileDown />}
              {busy || 'Save ' + mode.toUpperCase()}
            </button>
          </section>
        </div>
      )}
      {note && (
        <div role="status" className="toast">
          {note}
        </div>
      )}
    </main>
  )
}
createRoot(document.querySelector('#root')!).render(<Studio />)
