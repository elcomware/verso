import { Preview } from './Preview'
import { BrandPanel, PackPanel } from './Kits'
import { PaintField } from './pro/PaintField'
import { contrast, neutral, withBrand, type Brand } from './brand'
import { includesPlan } from './plans'
import { useAccess, PlanDialog } from './Billing'
import { revise, stack } from './layers'
import WindowControls from './WindowControls'
import { desktop, desktopWindow, native } from './platform'
import { createRoot } from 'react-dom/client'
import React, { useEffect, useRef, useState } from 'react'
import {
  Sun,
  Moon,
  FilePlus2,
  PackageOpen,
  Trash2,
  ImagePlus,
  Check,
  FileDown,
  X,
  Copy,
  LoaderCircle,
} from 'lucide-react'
import {
  makePage,
  blankPage,
  createProject,
  importProject,
  templates,
  families,
  formats,
  accents,
  type Project,
  type Summary,
  type Page,
  type Copy as Text,
  type Platform,
  type Format,
  type Locale,
} from './model'
import { photo } from './render'
import { deliver, jpeg } from './export'
import { request, useProjects } from './project'
import Planner, { useDueReminders } from './Planner'
import './style.css'
import './pro/pro.css'
import './pro/adaptive.css'
import { Landing } from './pro/Landing'
import { Workspace } from './pro/Workspace'
import { MediaPicker } from './pro/Media'
import { Stock } from './pro/Stock'
import { PlatformSettings, targetOf, type Target } from './pro/PlatformPicker'
import { ToolDrawer } from './pro/ToolDrawer'
import { CanvasView } from './pro/CanvasView'
import { MotionView } from './pro/MotionView'
import { buildDesign, jpegSource } from './pro/catalog'
import type { View, Tool, EditorProps } from './pro/types'
import { localNamespace, projectSaveMessage } from './platform'
import './pro/titlebar.css'

if (desktop) document.documentElement.dataset.host = 'desktop'
const routes: View[] = [
  'landing',
  'home',
  'projects',
  'templates',
  'brand',
  'media',
  'planner',
  'settings',
  'trash',
  'help',
  'quick',
  'info',
  'packs',
  'canvas',
  'motion',
  'create',
  'diagrams',
  'videos',
]
// Installed apps open in the workspace, even when an old bookmark or
// the WebView's history points to the public website.
function hostView(view: View): View {
  return native && view === 'landing' ? 'home' : view
}
function readView(): View {
  const key = location.hash.slice(1)
  // Earlier bookmarks and native quick-start now land in the same canvas.
  if (key === 'advanced') return 'canvas'
  if (routes.includes(key as View)) return hostView(key as View)
  return new URLSearchParams(location.search).get('start') === 'post' ? 'canvas' : hostView('landing')
}

const previews = templates.map((_, i) => makePage(i))
const types = [
  ['png', 'PNG', 'Current page'],
  ['jpg', 'JPEG', 'Current page'],
  ['webp', 'WebP', 'Current page'],
  ['pdf', 'PDF document', 'All pages'],
  ['zip', 'PNG + JPEG carousel', 'ZIP · images, copy and manifest'],
  ['mp4', 'MP4 motion', 'All pages · optional audio'],
  ['json', 'Editable project', 'JSON · all pages'],
]
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Could not complete that action.')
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
  const [view, setView] = useState<View>(readView)
  const [pick, setPick] = useState<{
    choose?: (url: string) => void
    tab?: 'Saved'
    online?: boolean
    query?: string
    source?: string
  } | null>(null)
  function go(target: View) {
    const v = hostView(target)
    if (location.hash !== '#' + v) location.hash = v
    setView(v)
    open(false)
    show('')
    setPick(null)
  }
  useEffect(() => {
    const f = () => {
      const next = readView()
      if ((next === 'canvas' || (native && next === 'home')) && location.hash !== '#' + next) {
        history.replaceState(history.state, '', '#' + next)
      }
      setView(next)
      open(false)
      show('')
      setPick(null)
    }
    f()
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  const { kits, p, edit, cancelEdit, save, ready, canUndo, canRedo, undo, redo, replace } = useProjects()
  const [selected, select] = useState(0),
    [tool, choose] = useState<Tool>('Templates'),
    [drawer, open] = useState(false)
  const [modal, show] = useState(''),
    [mode, kind] = useState('png'),
    [busy, loading] = useState(''),
    [error, warn] = useState(''),
    [note, tell] = useState('')
  const dueCount = useDueReminders(ready && !modal && (view === 'canvas' || view === 'motion'))
  const access = useAccess()
  const plan = (reason = '') => {
    access.explain(reason)
    show('plan')
  }
  const restricted = (format: string) =>
    (format === 'mp4' && !includesPlan(access.current, 'Max')) ||
    (access.current === 'Free' && p.pages.length > 5 && ['zip', 'pdf'].includes(format))
  const timer = useRef<number>(0)
  const i = Math.min(selected, p.pages.length - 1),
    pg = p.pages[i],
    lang = p.locale,
    copy = pg[lang],
    fmt = formats[p.format]
  const opened = useRef('')
  useEffect(() => {
    if (!ready || (view !== 'canvas' && view !== 'motion')) return
    try {
      const key = 'studio.page.' + p.id
      if (opened.current !== p.id) {
        opened.current = p.id
        const last = localStorage.getItem(key)
        const index = p.pages.findIndex((v) => v.id === last)
        if (index >= 0 && index !== i) {
          select(index)
          return
        }
      }
      localStorage.setItem(key, pg.id)
    } catch {
      /* Preferences are optional in private browsing. */
    }
  }, [ready, view, p.id, pg.id, i, p.pages])
  const chosen = pg.brand ?? kits.data.brand ?? neutral
  const [collection, setCollection] = useState<typeof import('./editions')>()
  useEffect(() => {
    void import('./editions')
      .then(setCollection)
      .catch(() => notify('Photo library unavailable. Reopen Studio to retry.'))
  }, [])
  const starters = React.useMemo(
    () => [
      ...(collection?.editions ?? []).map((t) => ({
        ...t,
        page: kits.data.brand ? withBrand(t.page, kits.data.brand) : t.page,
      })),
      ...previews.map((page, i) => ({
        name: templates[i].name,
        category: 'Graphics',
        page: withBrand(page, chosen),
      })),
    ],
    [collection, kits.data.brand, chosen],
  )
  const notify = (s: string) => {
    tell(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 4200)
  }
  const change = (patch: Partial<Page>, record = true, group?: symbol) =>
    edit({ pages: p.pages.map((a, j) => (j === i ? { ...a, ...patch } : a)) }, record, group)
  const write = (k: keyof Text, v: string) => {
    const layer = stack(pg).find((l) => l.field === k)
    if (layer?.locked) return notify('Unlock this text in Layers first.')
    if (layer) change(revise(pg, layer, lang, v))
    else change({ [lang]: { ...copy, [k]: v } })
  }
  const [target, setTarget] = useState<Target | null>(null)
  // The preview stays outside the saved project and undo stack. Always reflow
  // from the original so exploring several sizes cannot accumulate changes.
  const candidate = React.useMemo(() => {
    if (!drawer || tool !== 'Resize' || !target) return p
    return {
      ...p,
      ...target,
      pages: target.format === p.format ? p.pages : p.pages.map(
        (page) => collection?.reflow(page, p.format, target.format) ?? page,
      ),
    }
  }, [drawer, tool, target, p, collection])
  const selectTool = (t: Tool) => {
    if (t === 'Resize') {
      tell('')
      setTarget({ platform: targetOf(p), format: p.format })
    }
    choose(t)
    open(true)
  }
  async function switchTo(doc: Project, next?: View) {
    try {
      await save()
      replace(doc)
      if (next) go(next)
      select(next === 'motion' && !doc.revision && doc.pages[0].edition === 'film' ? 1 : 0)
      open(false)
    } catch (e) {
      notify(errMsg(e))
    }
  }
  function applyBrand(b: Brand, all: boolean, includeOverrides: boolean) {
    const pages = p.pages.map((v, j) => {
      if (all ? v.ownTheme && !includeOverrides : j !== i) return v
      return { ...withBrand(v, b), ownTheme: all ? undefined : true }
    })
    if (new Blob([JSON.stringify({ ...p, pages })]).size > 16 * 1024 * 1024)
      return notify('Try a smaller logo or apply to just one page.')
    edit({ pages })
    open(false)
    notify(
      all
        ? pages.some((page) => page.ownTheme)
          ? 'Page overrides preserved.'
          : 'Theme applied to all pages.'
        : 'This page now has its own theme.',
    )
  }
  function loadTemplate(idx: number) {
    change({
      background: undefined,
      fill: undefined,
      layers: undefined,
      edition: undefined,
      ...(idx < 0
        ? blankPage(kits.data.brand ?? neutral)
        : (collection?.reflow(starters[idx].page, 'portrait', p.format) ?? starters[idx].page)),
      id: pg.id,
    })
    open(false)
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        modal === 'plan' ||
        !['canvas', 'motion'].includes(view) ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.key === 'Escape') {
        if (!busy) {
          show('')
          open(false)
        }
        return
      }
      if (!e.ctrlKey && !e.metaKey) return
      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save()
          .then(() => notify(projectSaveMessage(p.id)))
          .catch((e) => notify(errMsg(e)))
      } else if (
        e.key.toLowerCase() === 'z' &&
        !(
          e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.matches('input,textarea,select'))
        )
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
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        write(k, e.target.value),
    }
    return (
      <label className="field">
        {label}
        {rows === 1 ? <input {...props} /> : <textarea {...props} rows={rows} />}
      </label>
    )
  }
  // Some templates use editable cover layers above the page background.
  // Hide those layers reversibly so a selected background is immediately visible.
  const coverOf = (page: Page) =>
    page.layers?.find(
      (l) =>
        ((l.id === 'photograph' && l.kind === 'image') || (l.id === 'paper' && l.kind === 'box')) &&
        !l.angle &&
        (l.x ?? 0) === 0 &&
        (l.y ?? 0) === 0 &&
        l.w === 1 &&
        l.h === 1,
    )
  const cover = coverOf(pg)
  function backdrop(page: Page, visible = false): Partial<Page> {
    const cover = coverOf(page)
    return cover
      ? {
          layers: page.layers?.map((l) =>
            l === cover || l.id === 'wash' ? { ...l, hidden: !visible } : l,
          ),
        }
      : {}
  }
  const solidPaint = (page: Page, fill: string): Page => {
    const theme = page.brand ?? neutral
    const light = contrast(fill, theme.ink) >= contrast(fill, theme.paper)
    return {
      ...page,
      ...backdrop(page),
      fill,
      light,
      style: 12,
      picture: '',
      background: undefined,
      shade: 0,
    }
  }
  function colors() {
    return (
      <>
        <div className="switch">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              className={pg.light === v ? 'on' : ''}
              onClick={() => change({ light: v, fill: undefined })}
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
  async function takeFile(file: File) {
    try {
      change({ ...backdrop(pg), picture: await photo(file), background: undefined })
    } catch (e) {
      notify(errMsg(e))
    }
  }

  function panel(which: Tool = tool) {
    switch (which) {
      case 'Brand':
        return (
          <BrandPanel
            hasOverrides={p.pages.some((page) => page.ownTheme)}
            key={pg.id}
            kits={kits}
            page={pg}
            notify={notify}
            apply={applyBrand}
          />
        )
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
              change({ ...backdrop(pg), background, picture: '', shade: 30 })
              open(false)
            }}
          />
        )
      case 'Templates':
        return (
          <>
            <button className="lineBtn" onClick={() => loadTemplate(-1)}>
              <FilePlus2 />
              Blank canvas
            </button>
            <div className="eyebrow">
              Starter layouts <span>{starters.length}</span>
            </div>
            <div className="gallery">
              {starters.map((t, j) => (
                <button
                  className={
                    'tile ' +
                    (!pg.picture && !pg.background && pg.style !== 12 && pg.style === t.page.style
                      ? 'chosen'
                      : '')
                  }
                  key={j}
                  onClick={() => loadTemplate(j)}
                >
                  <Preview p={t.page} lang={lang} />
                  <span>{t.name}</span>
                </button>
              ))}
            </div>
          </>
        )
      case 'Backgrounds':
        return (
          <>
            {cover && (
              <div className="cover-switch">
                <span>
                  {cover.hidden
                    ? 'Template cover hidden'
                    : 'New backgrounds will hide the template cover.'}
                </span>
                <button onClick={() => change(backdrop(pg, !!cover.hidden))}>
                  {cover.hidden ? 'Restore cover' : 'Hide cover'}
                </button>
              </div>
            )}
            <PaintField
              name="Page colour"
              value={
                pg.style === 12 && !pg.picture && !pg.background
                  ? (pg.fill ?? (pg.light ? chosen.paper : chosen.ink))
                  : undefined
              }
              palette={[chosen.ink, chosen.paper, chosen.accent]}
              change={(fill) => change(solidPaint(pg, fill))}
            />
            {p.pages.length > 1 && pg.fill && pg.style === 12 && !pg.picture && !pg.background && (
              <button
                className="lineBtn"
                onClick={() => {
                  edit({ pages: p.pages.map((v) => solidPaint(v, pg.fill!)) })
                  notify('Background applied to all pages. Undo to restore.')
                }}
              >
                <Copy />
                Apply colour to all {p.pages.length} pages
              </button>
            )}
            <button className="lineBtn" onClick={() => selectTool('Photo')}>
              <ImagePlus />
              Photo backgrounds
            </button>
            <button title="Packs" className="lineBtn" onClick={() => selectTool('Packs')}>
              <PackageOpen />
              My background packs
            </button>
            <div className="eyebrow">Pattern colours</div>
            {colors()}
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
                  onClick={() =>
                    change({ ...backdrop(pg), style: j, picture: '', background: undefined })
                  }
                >
                  <Preview p={{ ...pg, style: j, picture: '', background: undefined }} blank />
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
      case 'Photo':
        return (
          <>
            <button
              className="lineBtn"
              onClick={() =>
                setPick({
                  online: true,
                  choose: (url) => {
                    creditedEdit({
                      pages: p.pages.map((page, index) =>
                        index === i
                          ? {
                              ...page,
                              ...backdrop(page),
                              picture: url,
                              background: undefined,
                              shade: 38,
                            }
                          : page,
                      ),
                    })
                    open(false)
                  },
                })
              }
            >
              <ImagePlus />
              Find free images
            </button>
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
            <small>
              Use a photo behind your layers. To replace an existing image, select it on the canvas.
            </small>
            <div className="gallery">
              {collection?.photos.map(([name, src]) => (
                <button
                  className="tile"
                  key={name}
                  onClick={() =>
                    change({ ...backdrop(pg), picture: src, background: undefined, shade: 38 })
                  }
                >
                  <img src={src} alt="" />
                  <span>{name}</span>
                </button>
              ))}
            </div>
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
        return target && (
          <PlatformSettings
            value={target}
            set={setTarget}
            pages={p.pages.length}
            apply={() => {
              if (target.format !== p.format || p.platform !== target.platform)
                edit({ ...target, pages: candidate.pages })
              open(false)
            }}
          />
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
    }
  }
  const openTool = (t: Tool | 'Projects') => {
    if (t === 'Projects') {
      void save()
        .then(() => go('projects'))
        .catch((e) => notify(errMsg(e)))
      return
    }
    selectTool(t)
  }
  const openPro = (doc: Project) =>
    void switchTo(doc, doc.videoProject || ['film', 'running'].includes(doc.pages[0].edition || '') ? 'motion' : 'canvas')
  const startDesign = (id: string, format?: Format, locale?: Locale, platform?: Platform) =>
    void buildDesign(id, format, locale)
      .then(doc => openPro({ ...doc, platform }))
      .catch((e) => notify(errMsg(e)))
  const windows = desktop ? (
    <WindowControls host={desktopWindow} save={save} busy={!!busy} warn={notify} />
  ) : null
  const workspace = localNamespace()
  const media = (choose?: (url: string) => void, tab?: 'Saved') => setPick({ choose, tab })
  const stockCredit = useRef<{ url: string; credit: string } | null>(null)
  const useImage = async (source: string, credit = '') => {
    try {
      const url = await jpegSource(source)
      if (pick?.choose) {
        stockCredit.current = credit ? { url, credit } : null
        pick.choose(url)
      } else {
        const page = blankPage(kits.data.brand ?? neutral)
        page.layers = [
          { kind: 'image', id: 'photograph', w: 1, h: 1, x: 0, y: 0, photo: url, name: 'Photograph' },
        ]
        page.en.caption = page.fr.caption = credit
        openPro({ ...createProject(), pages: [page], name: 'Photo post' })
      }
    } catch (e) {
      notify(errMsg(e))
    }
  }
  const importFile = async (file: File) => {
    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        if (file.size > 16 * 1024 * 1024) throw Error('Choose a project under 16 MB.')
        const copy = importProject(await file.text())
        // Decode each distinct embedded image before saving or leaving the current design.
        const sources = new Set(
          copy.pages.flatMap((page) => [
            page.picture,
            page.brand?.logo,
            page.background?.src,
            ...stack(page).map((layer) => layer.photo),
          ]),
        )
        for (const src of sources) {
          if (!src) continue
          if (typeof src !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/.test(src))
            throw Error('This project contains unsupported media.')
          const image = new Image()
          image.src = src
          try {
            await image.decode()
          } catch {
            throw Error('The project contains a damaged image.')
          }
        }
        await save()
        const meta = await request<Summary>('/' + copy.id, {
          method: 'PUT',
          body: JSON.stringify(copy),
          headers: { 'Content-Type': 'application/json' },
        })
        openPro({ ...copy, ...meta })
      } else await useImage(await photo(file))
    } catch (e) {
      notify(errMsg(e))
    }
  }
  const creditedEdit: EditorProps['edit'] = (patch, remember, group) => {
    const selected = stockCredit.current
    if (selected && patch.pages) {
      const { credit, url } = selected
      patch = {
        ...patch,
        pages: patch.pages.map((page) => {
          if (
            page.picture !== url &&
            page.background?.src !== url &&
            !page.layers?.some((l) => l.photo === url)
          )
            return page
          stockCredit.current = null
          const add = (value: string) =>
            value.includes(credit) ? value : [value, credit].filter(Boolean).join('\n\n')
          return {
            ...page,
            en: { ...page.en, caption: add(page.en.caption) },
            fr: { ...page.fr, caption: add(page.fr.caption) },
          }
        }),
      }
    }
    edit(patch, remember, group)
  }
  const common: EditorProps = {
    signedIn: access.status.signedIn,
    accountEmail: access.status.email,
    accountSettings: () => plan(),
    inVideo: view === 'motion',
    p: candidate,
    i,
    select,
    edit: creditedEdit,
    save,
    undo,
    redo,
    canUndo,
    canRedo,
    cancelEdit,
    home: () => {
      void save()
        .then(() => go('home'))
        .catch((e) => notify(errMsg(e)))
    },
    openTool,
    exportDesign: () => {
      warn('')
      show('export')
    },
    dueCount,
    schedule: () => show('planner'),
    windows,
    notify,
    media,
    onlineImage: (choose) => setPick({ online: true, choose }),
    currentPlan: access.current,
    motion: () => go('motion'),
    canvas: () => go('canvas'),
  }
  if (!ready) return <div className="boot">Opening Social Studio…</div>
  return (
    <>
      {view === 'landing' ? (
        <Landing account={() => plan()} go={go} windows={windows} start={startDesign} />
      ) : view === 'canvas' ? (
        <CanvasView {...common} sheetOpen={drawer && !pick} sizing={drawer && tool === 'Resize'} />
      ) : view === 'motion' ? (
        <MotionView {...common} sheetOpen={drawer && !pick} />
      ) : (
        <Workspace
          key={workspace}
          {...common}
          media={media}
          workspace={workspace}
          kits={kits}
          account={() => plan()}
          go={go}
          importFile={importFile}
          open={openPro}
          newVideo={doc => { void switchTo({ ...doc, videoProject: true }, 'motion') }}
          view={view}
          start={startDesign}
          accountStatus={access.status}
          previewPlan={access.preview}
          stockSearch={(query, source) => setPick({ online: true, query, source })}
        />
      )}
      {drawer && !pick && (
        <ToolDrawer
          tool={tool}
          close={() => open(false)}
          back={() => selectTool('Backgrounds')}
          page={i + 1}
          message={note}
        >
          {panel()}
        </ToolDrawer>
      )}
      {pick?.online ? (
        <Stock
          initialSource={pick.source}
          initialQuery={pick.query}
          onOffline={() => media(pick.choose)}
          onPick={useImage}
          close={() => setPick(null)}
        />
      ) : pick ? (
        <MediaPicker
          tab={pick.tab}
          workspace={workspace}
          choose={(url, credit) => {
            void useImage(url, credit)
            setPick(null)
          }}
          close={() => setPick(null)}
        />
      ) : null}
      {modal === 'plan' && <PlanDialog save={save} access={access} close={() => show('')} />}
      {modal === 'planner' && (
        <Planner
          allowAutomatic={includesPlan(access.current, 'Ultimate')}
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
                          ? 'Motion export requires Max or Ultimate. You can export still images for free.'
                          : 'Mini or higher exports longer carousels. Single images and editable backups remain available.',
                      )
                    kind(t)
                    warn('')
                  }}
                >
                  {title}
                  <small>
                    {restricted(t) ? (t === 'mp4' ? 'Max · ' : 'Mini · ') : ''}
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
    </>
  )
}
createRoot(document.querySelector('#root')!).render(<Studio />)
