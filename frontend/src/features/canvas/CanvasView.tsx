import { useNarrowTools } from '../editor/useNarrowTools'
import { Grid3x3, Ruler } from 'lucide-react'
import { BoardRulers } from '../editor/Workflow'
import { Workflow, Ribbon, Group as RibbonGroup } from '../editor/Workflow'
import { InsertBlocks } from '../editor/InsertBlocks'
import { useModalFocus } from '../../ui/useModalFocus'
import { features } from '../../app/release'
import { pageForSize, sharedPatch } from '../projects/copyVariants'
import { CopyScope } from '../publishing/CopyScope'
import {usePolicy} from '../../app/Policy'
import { TypeWarning, GlyphHelp } from '../typography/TypeWarning'
import { BrandChecks } from '../brand/BrandChecks'
import { FontPicker, useLocalFaces } from '../typography/FontPicker'
import { VisualObjects } from '../editor/VisualObjects'
import { Num } from '../../ui/NumberField'
import { FormatPicker } from '../publishing/PlatformPicker'
import { PhotoControls, FeatherAction } from './PhotoControls'

import { ProjectNotes, type ReviewClock } from '../review/ProjectNotes'
import { ProjectSync } from '../teams/ProjectSync'
import { Cloud, CloudOff } from 'lucide-react'
import { PaintField } from '../../ui/PaintField'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEventHandler, type ReactNode } from 'react'
import {
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Blend,
  Bold,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Circle,
  CircleHelp,
  CloudCheck,
  Copy,
  CopyPlus,
  Crop,
  Film,
  PanelsTopLeft,
  Download,
  Ellipsis,
  Eye,
  EyeOff,
  GalleryHorizontalEnd,
  Globe2,
  Group,
  Image,
  Images,
  Italic,
  Languages,
  Layers3,
  LayoutGrid,
  LayoutTemplate,
  LockKeyhole,
  LockKeyholeOpen,
  Maximize,
  MessageSquare,
  Minus,
  MoveHorizontal,
  MoveVertical,
  ChevronsLeft,
  ChevronsRight,
  Pencil,
  Play,
  Plus,
  Redo2,
  RotateCw,
  ScanLine,
  Search,
  Settings2,
  Shapes,
  Square,
  SwatchBook,
  Trash2,
  Type,
  Underline,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { type EditorProps } from '../../app/types'
import { targetOf as guideTarget } from '../publishing/placement'
import { useCanvas } from './Canvas'
import { type Layer, update, revise } from '../layers/layers'
import { type Page, formatInfo, clonePage, blankPage } from '../projects/model'
import { paint } from '../rendering/render'
import { frameBuffer, interactionScale } from './frameBuffer'
import { Preview } from '../rendering/Preview'
import { browserDrafts, projectSaveMessage, subscribeToSync, syncForProject } from '../../adapters/platform'
import '../editor/editors.css'
import { LayerCommands, LayerFolderEditor, GroupInspector, GroupBar } from '../layers/LayerPanel'
import { LayerTree } from '../editor/LayerOutline'
import { Grip, PageOutline, plain, reorder, useEditorTarget } from '../editor/SidePanels'
import { InspectorTools, useSection } from '../editor/InspectorTools'
import { initials as initialRange, rangeKey } from './rangeKeys'
import '../editor/responsiveEditor.css'
import '../editor/precision.css'

export const limit = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export function Tool({
  title,
  icon: Icon,
  run,
  active,
  disabled,
  children,
  kind = '',
}: {
  title: string
  icon?: LucideIcon
  run: () => void
  active?: boolean
  disabled?: boolean
  children?: ReactNode
  kind?: string
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      className={'pe-btn ' + kind}
      onClick={run}
    >
      {Icon && <Icon />}
      {children}
    </button>
  )
}
export function Popup({
  title,
  children,
  close,
  onKeyDown,
}: {
  title: string
  children: ReactNode
  close: () => void
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>
}) {
  const ref = useModalFocus()
  return (
    <dialog
      ref={ref}
      className="pe-popup"
      onKeyDown={onKeyDown}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="pe-row">
          <b>{title}</b>
          <span />
          <Tool title="Close" run={close} icon={X} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
export type RailAction = [label: string, icon: LucideIcon, run: () => void, title?: string]
const commandFrench: Record<string,string> = {
  Templates:'Modèles', Insert:'Insérer', Text:'Texte', 'Free images':'Images libres',
  Media:'Médias', Backgrounds:'Fonds', Brand:'Marque', Layers:'Calques', More:'Plus',
  Inspector:'Propriétés', Effects:'Effets', Split:'Scinder', Clips:'Clips', Audio:'Audio',
  'Help & shortcuts':'Aide et raccourcis', 'Import video':'Importer une vidéo', Resize:'Redimensionner',
  'Safe area':'Zone de sécurité', 'Fit canvas':'Ajuster à la fenêtre', 'Focus canvas':'Plein écran',
}
export function Rail({
  items,
  active,
  help,
  fr,
  extra = [],
  shortcuts,
}: {
  items: RailAction[]
  active: string
  help: () => void
  fr: boolean
  extra?: RailAction[]
  shortcuts?: ReactNode
}) {
  const [query, setQuery] = useState<string | null>(null)
  const label = fr ? 'Rechercher un outil' : 'Find a tool'
  const input = useRef<HTMLInputElement>(null)
  const commands: RailAction[] = [...items, ...extra, ['Help & shortcuts', CircleHelp, help]]
  const caption = (name:string) => fr ? commandFrench[name] ?? name : name
  const results = commands.filter(([name,,,title]) => plain([name,caption(name),title].join(' ')).includes(plain(query?.trim() ?? '')))
  useEffect(() => {
    const find = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== '/' || document.querySelector('dialog[open]')) return
      e.preventDefault()
      setQuery('')
    }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [])
  useLayoutEffect(() => { if (query === '') input.current?.focus() }, [query])
  const choose = (run: () => void) => {
    setQuery(null)
    run()
  }
  const video=items.some(([name])=>name==='Clips')
  const groups = video ? [
    [fr?'Sources':'Sources',['Media','Free images','Clips']],
    [fr?'Montage':'Edit',['Text','Audio','Effects','Split']],
    [fr?'Projet':'Project',['Brand','More']],
  ] as const : [
    [fr?'Mise en page':'Layout',['Templates','Insert','Text']],
    [fr?'Illustrations':'Artwork',['Free images','Media','Backgrounds']],
    [fr?'Espace de travail':'Workspace',['Brand','Layers','Inspector','More']],
  ] as const
  return <>
    <nav className="pe-rail sv-tools" aria-label="Editor tools">
      <Ribbon fr={fr} name={fr?'Outils du projet':'Project tools'} end={<>
        <Tool title={label} kind="ss-command-find" icon={Search} run={() => setQuery('')}>
          <span>{fr?'Rechercher':'Find tool'}</span> <kbd>Ctrl /</kbd>
        </Tool>
        <Tool title="Help & shortcuts" icon={CircleHelp} run={help} />
      </>}>
        {groups.map(([label,names])=><RibbonGroup key={label} label={label}>
          {items.filter(([name])=>(names as readonly string[]).includes(name)).map(([name,Icon,fn,title])=>
            <Tool key={name} title={title ?? name} active={active===name || undefined} icon={Icon} run={fn}>
              <span className="sv-long-name">{caption(name)}</span>
              <span className="sv-mini-name">{{'Free images':fr?'Images':'Images',Backgrounds:fr?'Fond':'Fill',Insert:fr?'Ajout':'Add',Inspector:fr?'Régl.':'Edit',Layers:fr?'Plans':'Layers',Media:fr?'Média':'Media'}[name]??caption(name)}</span>
            </Tool>)}
        </RibbonGroup>)}
        {shortcuts&&<div className="sv-shortcuts">{shortcuts}</div>}
      </Ribbon>
    </nav>
    {query !== null && <Popup title={label} close={() => setQuery(null)} onKeyDown={e => {
      if (e.key === 'Escape') {e.preventDefault(); e.stopPropagation(); setQuery(null); return}
      if (!['ArrowDown','ArrowUp'].includes(e.key)) return
      e.preventDefault()
      const options = [input.current, ...e.currentTarget.querySelectorAll<HTMLButtonElement>('.ss-commands button')]
      const at = options.indexOf(e.target as HTMLButtonElement)
      options[(at + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus()
    }}>
      <input ref={input} className="ss-command-input" aria-label={label} type="search" value={query}
        placeholder={fr ? 'Nom de l’outil' : 'Search by tool name'} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && results.length) {e.preventDefault(); choose(results[0][2])}
        }}/>
      <div className="ss-commands">
        {results.map(([name, Icon, fn, title]) => <Tool key={name} title={title ?? name} icon={Icon} run={() => choose(fn)}>{fr ? caption(name) : (title ?? name)}</Tool>)}
        {!results.length && <p role="status">{fr ? 'Aucun outil trouvé' : 'No matching tools'}</p>}
      </div>
    </Popup>}
  </>
}
export function EditorHead({ x, preview, playhead, seekNote, pauseNotes, workspaceTools }: ReviewClock & { workspaceTools?:ReactNode; x: EditorProps; preview: () => void }) {
  const rights = usePolicy()
  const { p, i, edit, canUndo, canRedo, undo, redo } = x
  const syncState = useSyncExternalStore(subscribeToSync, () => syncForProject(p.id))
  const pending = syncState === 'pending' || syncState === 'conflict'
  const syncNotice = syncState === 'conflict'
    ? (p.locale === 'fr' ? 'Deux versions à comparer' : 'Two versions to compare')
    : (p.locale === 'fr' ? 'Enregistré sur cet appareil · Synchronisation en attente' : 'Saved locally · Sync pending')
  const pg = p.pages[i] || p.pages[0]
  const [modal, set] = useState(''),
    [name, rename] = useState(p.name)
  const close = () => set('')
  const open = (label: string) => {
    rename(p.name)
    set(label)
  }
  const notesTitle = p.locale === 'fr' ? 'Notes du projet' : 'Project notes'
  const openNotes = () => {
    pauseNotes?.()
    open('Project notes')
  }
  return (
    <>
      <div className="pe-head">
        <button className="pe-product" aria-label="Return to workspace" onClick={x.home}>
          <img alt="Verso" src="/verso.svg" />
        </button>
        <i className="pe-sep" />
        <Tool title="My projects" icon={ArrowLeft} run={() => x.openTool('Projects')} kind="pe-projects">
          <b>{p.locale==='fr'?'Mes projets':'My projects'}</b>
        </Tool>
        <i className="pe-sep" />
        {pg.brand?.name && (
          <span className="pe-breadcrumb" title="Project brand">
            {pg.brand.name}
            <ChevronRight />
          </span>
        )}
        <div className="pe-title">
          <b title={p.name}>{browserDrafts && (p.locale === 'fr' ? 'Hors ligne · ' : 'Offline · ')}{p.name}</b>
          <button className="pe-options" title="Project options" aria-label="Project options"
            aria-haspopup="dialog" onClick={() => open('Project options')}>
            <ChevronDown />
          </button>
        </div>
        <Tool
          title="Save project"
          icon={pending ? CloudOff : CloudCheck}
          run={() =>
            void x
              .save()
              .then(() => x.notify(projectSaveMessage(p.id)))
              .catch((e) => x.notify(e.message))
          }
        />
        <i className="pe-sep" />
        <Tool title="Undo" icon={Undo2} run={undo} disabled={!canUndo} />
        <Tool title="Redo" icon={Redo2} run={redo} disabled={!canRedo} />
        <span className="pe-drag" />
        {features.planner && x.dueCount > 0 && (
          <Tool title="Open due reminders" icon={CalendarClock} run={x.schedule}>
            <b>{x.dueCount} due</b>
          </Tool>
        )}
        {features.teams && x.signedIn && x.projectSync && (
          <Tool title="Project sync settings" icon={Cloud} run={() => open('Sync project')}>
            <b>Sync</b>
          </Tool>
        )}
        <Tool title={notesTitle} kind="pe-notes-launch" icon={MessageSquare} run={openNotes} />
        <Tool title="Preview" icon={Play} run={preview} kind="outline">
          <b>Preview</b>
        </Tool>
        <Tool title="Export" icon={Download} run={x.exportDesign} kind="black">
          <b>Export</b>
          <ChevronDown />
        </Tool>
        {x.windows}
      </div>
      <Workflow end={workspaceTools} fr={p.locale==='fr'} stage={x.workflow ?? (x.inVideo?'video':'design')} visual video={rights.enabled('video') && !!x.motion}
        onChange={next=>{
          pauseNotes?.()
          if(next==='design') x.canvas()
          else if(next==='video') x.motion?.()
          else if(next==='write') x.write?.()
          else x.publish?.()
        }} />
      {modal && (
        <Popup title={modal === 'Project notes' ? notesTitle : modal} close={close}>
          {features.teams && modal === 'Sync project' && x.projectSync ? (
            <ProjectSync x={x} close={close} />
          ) : modal === 'Project notes' ? (
            <ProjectNotes key={p.id} x={x} playhead={playhead} seekNote={seekNote} close={close} />
          ) : (
            <>
              <form
                className="pe-row"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (name.trim()) {
                    edit({ name: name.trim() })
                    close()
                  }
                }}
              >
                <input
                  aria-label="Project name"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                  maxLength={78}
                  required
                />
                <button type="submit">Rename</button>
              </form>
              {pending && <p role="status">{syncNotice}</p>}
              {x.browserStorage && (
                <button type="button" onClick={() => { close(); x.browserStorage?.() }}>
                  {p.locale === 'fr' ? 'Brouillons hors ligne' : 'Offline drafts'}
                </button>
              )}
              {features.teams && x.projectSync && (
                <Tool title="Sync project" icon={Cloud} run={() => open('Sync project')}>
                  Sync project
                </Tool>
              )}
              {features.planner && rights.can('jobs.write') && <Tool
                title="Schedule post"
                icon={CalendarClock}
                run={() => {
                  close()
                  x.schedule()
                }}
              >
                Schedule post
              </Tool>}
              <button
                className="pe-small-header"
                onClick={() => {
                  close()
                  x.openTool('Projects')
                }}
              >
                My projects
              </button>
              <button type="button" onClick={openNotes}>
                {notesTitle}
              </button>
              <Tool
                title="Edit caption"
                icon={MessageSquare}
                run={() => {
                  close()
                  x.openTool('Caption')
                }}
              >
                Edit caption
              </Tool>
            </>
          )}
        </Popup>
      )}
    </>
  )
}
const sectionIcons: Record<string,LucideIcon> = {
  Background: PanelsTopLeft, Copy: Copy, Content: Pencil, Contenu: Pencil,
  Typography: Type, Position: MoveHorizontal, Crop, Fill: SwatchBook,
  'Stack order': Layers3, Animation: Film,
}
function Section({
  title,
  children,
  open = true,
}: {
  title: string
  children: ReactNode
  open?: boolean
}) {
  const [manual, toggle] = useState(open)
  const {visible,expand} = useSection(title)
  const Icon=sectionIcons[title]??Settings2
  const show=expand||manual
  if(!visible)return null
  return (
    <div className="pe-section">
      <button className="pe-summary" aria-label={title==="Content"?"Toggle Content":title==="Contenu"?"Afficher le contenu":undefined} aria-expanded={show} disabled={expand} onClick={() => toggle(!show)}>
        <Icon aria-hidden="true"/><b>{title}</b>
        {!expand && (show ? <ChevronDown /> : <ChevronRight />)}
      </button>
      {show && children}
    </div>
  )
}
type Engine = ReturnType<typeof useCanvas>
const layerIcons = {
  element: Shapes,
  text: Type,
  brand: ScanLine,
  line: Minus,
  ellipse: Circle,
  box: Square,
  image: Image,
}
const typeNames = {
  element: 'Element',
  text: 'Text',
  brand: 'Logo',
  line: 'Line',
  ellipse: 'Ellipse',
  box: 'Rectangle',
  image: 'Image',
}
function TextTools({ a, more }: { a: Engine; more: () => void }) {
  const it = a.item
  if (a.group || !it || it.l.kind !== 'text' || it.l.hidden || it.l.locked) return null
  const al = ['left', 'center', 'right'] as const
  const Align = [AlignLeft, AlignCenter, AlignRight][al.indexOf(it.align)]
  return (
    <div
      className={'pe-text-tools' + (a.editing ? ' writing' : '')}
      aria-label="Format selected words"
      role="toolbar"
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) e.preventDefault()
      }}
    >
      <FontPicker compact label="Font family" value={a.words ? a.selectedStyle.typeface ?? it.face : it.face} onChange={face => a.words ? a.applyLetters({typeface:face}) : a.patch({face})} fr={a.fr} />
      <i className="pe-sep" />
      <Tool
        title="Decrease size"
        icon={Minus}
        disabled={it.nominal <= 8}
        run={() => a.patch({ size: it.nominal - 1 })}
      />
      <Num
        caption={<></>}
        text="Font size"
        value={it.nominal}
        min={8}
        max={400}
        change={(size) => a.patch({ size })}
      />
      <Tool
        title="Increase size"
        icon={Plus}
        disabled={it.nominal >= 400}
        run={() => a.patch({ size: it.nominal + 1 })}
      />
      <i className="pe-sep" />
      {(['bold', 'italic', 'underline'] as const).map((k, n) => (
        <Tool
          key={k}
          title={k.charAt(0).toUpperCase() + k.slice(1)}
          icon={[Bold, Italic, Underline][n]}
          active={a.active(k)}
          run={() => a.formatKey(k)}
        />
      ))}
      <i className="pe-sep" />
      <label className="pe-format">
        <Align />
        <ChevronDown />
        <select
          aria-label="Text alignment"
          value={it.align}
          onChange={(e) => a.patch({ align: e.target.value as Layer['align'] })}
        >
          {al.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <i className="pe-sep" />
      <label className="pe-color" title="Text colour" style={{ borderBottomColor: a.ink.ink ?? it.ink }}>
        A
        <input
          type="color"
          aria-label="Text colour"
          value={a.ink.ink ?? it.ink}
          onChange={(e) => a.apply({ ink: e.target.value })}
        />
      </label>
      <label
        className="pe-color pe-frame-colour"
        title="Text background colour"
        style={{ backgroundColor: it.l.textBackground }}
      >
        <PanelsTopLeft size={16} />
        <input
          type="color"
          aria-label="Text frame fill"
          value={it.l.textBackground ?? '#ffffff'}
          onChange={(e) => a.patch({ textBackground: e.target.value })}
        />
      </label>
      <Tool title="More typography settings" icon={Ellipsis} run={more} />
      <i className="pe-sep" />
      {a.editing && <Tool title="Cancel edits" icon={X} run={a.cancel} />}
      <Tool
        title={a.editing ? 'Finish editing' : 'Edit on canvas'}
        icon={a.editing ? Check : Pencil}
        kind="black"
        run={() => (a.editing ? a.finish() : a.select(it.l.id, true))}
      />
    </div>
  )
}

function TextRange({a,text,edit}:{a:Engine;text:string;edit:(value:string)=>void}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [count,set] = useState(1)
  const t = (en:string,fr:string)=>a.fr?fr:en
  function pick(initials:boolean) {
    const field=ref.current
    if(!field) return
    const [start,end] = initials ? initialRange(text,count) : [0,0]
    field.focus({preventScroll:true})
    field.setSelectionRange(start,end)
    a.selectWords(start,end)
  }
  return <>
    <textarea ref={ref} rows={3} aria-label={t('Selected text','Texte sélectionné')} value={text}
      maxLength={4000}
      onKeyDown={e=>rangeKey(e,key=>a.words?a.applyLetters({[key]:!a.selectedStyle[key]}):a.formatKey(key))}
      onSelect={e=>a.selectWords(e.currentTarget.selectionStart,e.currentTarget.selectionEnd)}
      onChange={e=>edit(e.target.value)} />
    <div className="ss-initials">
      <button type="button" disabled={!text.trim()} onClick={()=>pick(true)}>
        {t('Select first','Sélectionner')}{' '}{count===1?t('letter','la lettre'):t('letters','les lettres')}
      </button>
      <input aria-label={t('Initial character count','Nombre de caractères')} type="number"
        value={count} min={1} max={100} onChange={e=>set(Math.max(1,Math.min(100,Math.floor(+e.target.value))))} />
      <button type="button" disabled={!a.words} onClick={()=>pick(false)}>{t('Reset','Annuler')}</button>
    </div>
    <small className="ss-range-tip" role="status">{a.words ?
      t('Selection only · change type, size or colour below.','Sélection seule · modifiez la police, la taille ou la couleur.') :
      t('Select letters to style them separately.','Sélectionnez des lettres à mettre en forme.')}</small>
  </>
}
export function Inspector({
  a,
  x,
  change,
  hide,
}: {
  a: Engine
  x: EditorProps
  change: (d: Partial<Page>) => void
  hide: () => void
}) {
  const rights = usePolicy()
  const it = a.item,
    { w, h } = a.scene,
    [pw, ph] = formatInfo(x.p.format)
  const master = x.p.pages[x.i] || x.p.pages[0]
  const pg = pageForSize(master, x.p.format)
  if (a.group) return <GroupInspector key={a.group.layer.folderId} a={a} hide={hide} />
  if (!it)
    return (
      <div className="pe-inspect">
        <div className="pe-heading">
          Page {x.i + 1}
          <span />
          <Tool title="Close panel" run={hide} icon={X} />
        </div>
        <Section title="Background">
          <button className="pe-btn outline" onClick={() => x.openTool('Backgrounds')}>
            <PanelsTopLeft />
            Colour and pattern
          </button>
          <button
            className="pe-btn outline"
            onClick={() => x.media((picture) => change({ picture, background: undefined, shade: 0 }))}
          >
            <Images /> Media library
          </button>
          <button
            className="pe-btn outline"
            onClick={() =>
              x.onlineImage((picture) => change({ picture, background: undefined, shade: 0 }))
            }
          >
            <Globe2 /> Find a free background
          </button>

          {(pg.picture || pg.background) && (
            <>
              <Num
                text="Shade"
                min={0}
                max={100}
                unit="%"
                value={pg.shade}
                change={(shade) => change({ shade })}
              />
              <button onClick={() => change({ picture: '', background: undefined })}>
                Remove photo
              </button>
            </>
          )}
        </Section>
        <Section title="Copy">
          <CopyScope page={master} format={x.p.format} lang={x.p.locale} field="caption" change={change} />
          <textarea
            rows={5}
            aria-label="Caption"
            value={pg[x.p.locale].caption}
            onChange={(e) => change({ [x.p.locale]: { ...pg[x.p.locale], caption: e.target.value } })}
          />
        </Section>
      </div>
    )
  const l = it.l,
    Icon = layerIcons[l.kind]
  const opacity = (l.opacity ?? 1) * 100
  const left = (it.x / w) * pw,
    top = (it.y / h) * ph,
    width = (it.w / w) * pw,
    height = (it.h / h) * ph
  const field = (
    n: string,
    v: number,
    max: number,
    change: (v: number) => void,
    min = 0,
    caption?: ReactNode,
    unit = '',
  ) => <Num text={n} value={v} change={change} min={min} max={max} caption={caption} unit={unit} />
  const ink = (a.words ? a.selectedStyle.ink : a.ink.ink) || it.ink
  return (
    <div className="pe-inspect" role="region" aria-label={a.fr?'Inspecteur':'Inspector'}>
      <div className="pe-heading sv-layer-heading">
        <Icon />
        <b>{a.fr && l.kind === 'element' ? 'Élément' : typeNames[l.kind]}</b>
        <small>{Math.round(width)} × {Math.round(height)} px</small>
        <span />
        <Tool
          title={l.locked ? 'Unlock' : 'Lock'}
          icon={l.locked ? LockKeyhole : LockKeyholeOpen}
          run={() => a.patch({ locked: !l.locked })}
        />
        <Tool title="Close inspector" icon={X} run={hide} />
      </div>
      {l.folderId && (
        <button className="pe-btn pe-return-group" onClick={() => a.selectGroup(l.id,l.folderId!)}>
          <Group /> {a.fr ? 'Sélectionner le groupe' : 'Select group'} · {l.folderName}
        </button>
      )}
      <InspectorTools key={JSON.stringify([pg.id,l.id,x.p.locale,x.p.format])} layer={l} fr={a.fr} reset={patch=>change(update(pg,l,patch))}>
      <fieldset disabled={l.locked}>
        {l.kind === 'text' && (
          <Section title={a.fr ? 'Contenu' : 'Content'}>
            <GlyphHelp item={it} change={a.patch} />
            {l.field && <CopyScope page={master} format={x.p.format} lang={x.p.locale} field={l.field} change={change} />}
            <TextRange key={pg.id+l.id+x.p.locale} a={a} text={it.raw}
              edit={value => change(revise(pg, l, x.p.locale,value))}/>
          </Section>
        )}
        {l.kind === 'text' && (
          <Section title="Typography">
            <div className="pe-row">
              <small>{a.fr ? 'Corps' : 'Font size'}</small><span/>
              {field('Layer type size', it.nominal,400,size=>a.patch({size}),8,'Aa','px')}
            </div>
            <FontPicker label="Typeface" value={a.words ? a.selectedStyle.typeface ?? it.face : it.face} onChange={face => a.words ? a.applyLetters({typeface:face}) : a.patch({face})} fr={a.fr} />
            <div className="pe-pair">
              <div>
                <small>Line height</small>
                {field(
                  'Line height',
                  it.leading * 100,
                  250,
                  (v) => a.patch({ leading: v / 100 }),
                  80,
                  <MoveVertical />,
                  '%',
                )}
              </div>
              <div>
                <small>Tracking</small>
                <Num
                  text="Tracking"
                  min={-24}
                  max={24}
                  step={0.1}
                  value={it.tracking}
                  change={(tracking) => a.patch({ tracking })}
                  caption={<MoveHorizontal />}
                  unit="px"
                />
              </div>
            </div>
            {a.letters}
            <div className="pe-row">
              <small>Text box</small>
              <span />
              <Tool title="Auto width" active={l.w === undefined && l.x !== undefined} run={a.autoWidth}>
                Auto
              </Tool>
              <Tool title="Fixed width" active={l.w !== undefined} run={() => a.patch({ w: it.w / w })}>
                Fixed
              </Tool>
            </div>
          </Section>
        )}
        <Section title="Position">
          <div className="pe-align">
            {[
              AlignStartVertical,
              AlignCenterVertical,
              AlignEndVertical,
              AlignStartHorizontal,
              AlignCenterHorizontal,
              AlignEndHorizontal,
            ].map((ic, n) => (
              <Tool
                key={n}
                title={
                  [
                    'Align left',
                    'Centre horizontally',
                    'Align right',
                    'Align top',
                    'Centre vertically',
                    'Align bottom',
                  ][n]
                }
                icon={ic}
                run={() =>
                  a.patch(
                    n < 3
                      ? { x: Math.max(0, ((1 - it.w / w) * n) / 2) }
                      : { y: Math.max(0, ((1 - it.h / h) * (n - 3)) / 2) },
                  )
                }
              />
            ))}
          </div>
          <div className="pe-pair">
            {field('X', left, pw - width, (v) => a.patch({ x: v / pw }))}
            {field('Y', top, Math.max(0, ph - height), (v) => a.patch({ y: v / ph }))}
            {field('Width', width, pw - left, (v) => a.resize(v), Math.ceil(pw * 0.01), 'W')}
            {field(
              'Height',
              height,
              ph - top,
              (v) => a.resize(undefined, v),
              Math.ceil(ph * 0.001),
              'H',
            )}
            {field(
              'Rotation',
              l.angle ?? 0,
              180,
              (angle) => a.patch({ angle }),
              -180,
              <RotateCw />,
              '°',
            )}
            {field('Opacity', opacity, 100, (v) => a.patch({ opacity: v / 100 }), 0, <Blend />, '%')}
          </div>
        </Section>
        {l.kind === 'image' ? (
          <Section title="Crop">
            {x.inVideo ? <button className="pe-btn" onClick={x.canvas}>{a.fr?'Recadrer dans Canvas':'Crop on Canvas'}</button> : <PhotoControls a={a} hide={hide} />}
            <Tool title="Replace image" icon={Images} run={() => x.media((photo) => a.patch({ photo }))}>
              Replace from library
            </Tool>
            <Tool
              title="Replace with a free image"
              icon={Globe2}
              run={() => x.onlineImage((photo) => a.patch({ photo }))}
            >
              Replace with a free image
            </Tool>
            {field(
              'Zoom',
              (l.zoom || 1) * 100,
              400,
              (v) => a.patch({ zoom: v / 100 }),
              100,
              undefined,
              '%',
            )}
            {field('Horizontal', (l.cropX ?? 0.5) * 100, 100, (v) => a.patch({ cropX: v / 100 }))}
            {field('Vertical', (l.cropY ?? 0.5) * 100, 100, (v) => a.patch({ cropY: v / 100 }))}
          </Section>
        ) : (
          l.kind !== 'brand' && (
            <Section title="Fill">
              <PaintField
                name={a.fr && l.kind === 'element' ? 'Couleur du calque' : 'Layer colour'}
                value={ink}
                change={(ink) => l.kind === 'element' ? a.patch({ ink }) : a.words ? a.applyLetters({ink}) : a.apply({ ink })}
                palette={pg.brand ? [pg.brand.ink, pg.brand.paper, pg.brand.accent] : []}
              />
              {l.kind === 'element' && (
                <PaintField
                  name={a.fr ? 'Fond de l’élément' : 'Element background'}
                  value={l.elementPaper}
                  change={elementPaper => a.patch({ elementPaper })}
                  clear={() => a.patch({ elementPaper: undefined })}
                  palette={pg.brand ? [pg.brand.ink, pg.brand.paper, pg.brand.accent] : []}
                />
              )}
              {l.kind === 'text' && (
                <PaintField
                  name="Text background"
                  value={l.textBackground}
                  change={(textBackground) => a.patch({ textBackground })}
                  clear={() => a.patch({ textBackground: undefined })}
                />
              )}
              <div className="pe-row">
                <small>Opacity {Math.round(opacity)}%</small>
                <span />
                <Tool
                  title={l.hidden ? 'Show layer' : 'Hide layer'}
                  icon={l.hidden ? EyeOff : Eye}
                  run={() => a.patch({ hidden: !l.hidden })}
                />
              </div>
            </Section>
          )
        )}
        <Section title="Stack order" open={false}>
          <div className="pe-row">
            <Tool title="Lower" icon={ArrowDown} disabled={a.z === 0} run={() => a.reorder(-1)}>
              Lower
            </Tool>
            <Tool
              title="Raise"
              icon={ArrowUp}
              disabled={a.z === a.scene.items.length - 1}
              run={() => a.reorder(1)}
            >
              Raise
            </Tool>
          </div>
        </Section>
        {rights.enabled('video') && <Section title="Animation">
          {pg.timing?.source ? (
            <div className="pe-num">
              Clip duration <b>{pg.duration.toFixed(1)} s</b>
            </div>
          ) : (
            field(
              'Duration',
              pg.duration,
              15,
              (n) => change({ duration: Math.round(n) }),
              1,
              undefined,
              's',
            )
          )}
        </Section>}
      </fieldset>
      </InspectorTools>
      <div className="pe-edit-foot">
        <Tool title="Duplicate object" icon={Copy} run={a.duplicate}>
          Duplicate
        </Tool>
        <i className="pe-sep" />
        <Tool title="Delete object" icon={Trash2} run={a.remove} disabled={l.locked}>
          Delete
        </Tool>
      </div>
    </div>
  )
}
export function CanvasView(x: EditorProps & { sheetOpen?: boolean; sizing?: boolean }) {
  const rights=usePolicy()
  const { p, edit, select, openTool, notify } = x,
    i = limit(x.i, 0, p.pages.length - 1),
    master = p.pages[i]
  const pg = useMemo(() => pageForSize(master, p.format), [master, p.format])
  const [pw, ph] = formatInfo(p.format),
    ratio = pw / ph
  const [docked, dock] = useState(innerWidth <= 1100)
  const [panel, setPanel] = useState(innerWidth > 1100 ? 'Layers' : ''),
    [inspect, setInspect] = useState(innerWidth > 1100)
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1101px)')
    const sync = () => {
      dock(!wide.matches)
      setPanel(wide.matches ? 'Layers' : '')
      setInspect(wide.matches)
    }
    wide.addEventListener('change', sync)
    return () => wide.removeEventListener('change', sync)
  }, [])
  const [modal, show] = useState(''),
    [zoom, Z] = useState(1),
    [collapsed, collapse] = useState(false),
    [focus, F] = useState(false)
  const [search, query] = useState(''),
    [find, toggle] = useState(false),
    [open, expand] = useState(true)
  const [fit, resize] = useState(450)
  const faces = useLocalFaces()
  const cv = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null)
  const change = (d: Partial<Page>, remember = true, group?: symbol) =>
    edit({ pages: p.pages.map((g, n) => (i === n ? { ...g, ...sharedPatch(master, p.format, d) } : g)) }, remember, group)
  const [frames] = useState(frameBuffer)
  const a = useCanvas({
    board:cv,
    onPreviewStart:frames.clear,
    p: pg,
    lang: p.locale,
    format: p.format,
    platform: guideTarget(p),
    change,
    cancelEdit: x.cancelEdit || x.undo,
    closePanel: () => {
      if (innerWidth <= 1100) {
        setPanel('')
        setInspect(false)
      }
    },
    notify,
    inactive: false,
  })
  const { item, scene } = a
  function insertLayers(added:Layer[], label:string, target?:Layer) {
    if (!a.insertLayers(added,label,target)) return
    query('')
    toggle(false)
    expand(true)
    setPanel(docked ? '' : 'Layers')
    if(docked) setInspect(false)
  }
  useEditorTarget(x, pg, a)
  useEffect(() => {
    const mounted = cv.current
    return () => {
      frames.clear()
      if (mounted) mounted.width = 0
    }
  }, [frames])
  const liveScale = a.editing ? interactionScale(pw, ph, scene.w * a.scale, window.devicePixelRatio) : 1
  useEffect(() => frames.submit(
    c => paint(c, pg, p.format, p.locale, liveScale, 0, a.editing ? a.selection : '', false, undefined, a.preparedScene),
    () => a.preview.current ? null : cv.current,
    () => notify('Could not render this page.'),
  ), [frames, docked, liveScale, pg, p.format, p.locale, a.preparedScene, a.editing, a.editing ? a.selection : '', faces, a.restoreFrame])
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([r]) =>
      resize(
        Math.max(
          80,
          Math.min(r.contentRect.width - 32, (r.contentRect.height - 22) * ratio),
        ),
      ),
    )
    ob.observe(stage.current!)
    return () => ob.disconnect()
  }, [ratio, docked])
  const close = () => show('')
  const movePage = (from: number, to: number) => {
    if (from === to || to < 0 || to >= p.pages.length) return
    const {pages,index}=reorder(p.pages,i,from,to)
    edit({ pages })
    select(index)
  }
  const append = (copy = false) => {
    if (p.pages.length >= rights.pages)
      return notify(
        !features.plans || rights.matrix ? 'Page limit · '+rights.pages : x.currentPlan !== 'Free'
          ? 'Each design supports up to 20 pages.'
          : 'Free designs support five pages.',
      )
    const pages = p.pages.slice()
    pages.splice(i + 1, 0, copy ? clonePage(master) : blankPage(pg.brand))
    edit({ pages })
    select(i + 1)
  }
  const pageDelete = () => {
    if (p.pages.length < 2) return
    edit({ pages: p.pages.filter((_, n) => n !== i) })
    select(Math.min(i, p.pages.length - 2))
    close()
  }
  const menu = (which: string) => {
    setPanel(panel === which ? '' : which)
    if (innerWidth <= 1100) setInspect(false)
  }
  const details = () => {
    F(false)
    setInspect(true)
    if (innerWidth <= 1100) setPanel('')
  }
  const inspectText = (id: string) => {
    close()
    a.selectMember(id)
    details()
  }
  const active = panel
  const narrow = useNarrowTools()
  useEffect(()=>{
    if(narrow==='full' && modal==='More tools') show('')
  },[narrow,modal])
  const rail: RailAction[] = [
    ['Templates', LayoutTemplate, () => openTool('Templates')],
    ['Insert', Shapes, () => menu('Insert')],
    [
      'Text',
      Type,
      () => {
        a.addText()
        if (innerWidth > 1100) setPanel('Layers')
      },
    ],
    ['Free images', Globe2, () => x.onlineImage((url) => a.add('image', url)), 'Find free images'],
    ['Media', Images, () => x.media((url) => a.add('image', url)), 'Media library'],
    ['Backgrounds', PanelsTopLeft, () => openTool('Backgrounds')],
    ['Brand', SwatchBook, () => openTool('Brand')],
    ['Layers', Layers3, () => menu('Layers')],
    ...(docked ? [['Inspector', Settings2, details, 'Open inspector'] as RailAction] : []),
    ...(narrow==='full' ? [] : [['More', Ellipsis, () => show('More tools')] as RailAction]),
  ]
  const split = !!(docked && !focus && (panel || inspect))
  // Temporarily fit the artwork while a panel is open. Restore the chosen zoom on close.
  const width = fit * (split || x.sheetOpen ? 1 : zoom)
  useEffect(() => {
    if (!split) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]') ||
          (event.target as HTMLElement)?.matches('input,textarea,select,[contenteditable]')) return
      event.preventDefault()
      setInspect(false)
      setPanel('')
    }
    window.addEventListener('keydown', dismiss, true)
    return () => window.removeEventListener('keydown', dismiss, true)
  }, [split])
  const brand = pg.brand
  const swatches = brand
    ? [
        ...new Set([
          brand.ink,
          brand.accent,
          ...(brand.name === 'Maison Ora' ? ['#e2c6a4', '#729db9'] : []),
          brand.paper,
          '#ffffff',
        ]),
      ]
    : ['#202124', '#c84221', '#e2c6a4', '#729db9', '#fff']
  const navigatePreview: KeyboardEventHandler<HTMLDialogElement> = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (event.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return
    const target = event.key === 'ArrowLeft' ? i - 1 : event.key === 'ArrowRight' ? i + 1 :
      event.key === 'Home' ? 0 : event.key === 'End' ? p.pages.length - 1 : null
    if (target === null) return
    event.preventDefault()
    if (target >= 0 && target < p.pages.length && target !== i) select(target)
  }
  const pageLabel = p.locale === 'fr'
    ? `Page ${i + 1} sur ${p.pages.length}` : `Page ${i + 1} of ${p.pages.length}`
  const grid = (large = false) =>
    p.pages.map((g, n) => (
      <button
        key={g.id}
        className="pe-tile"
        draggable
        onDragStart={(e) => e.dataTransfer.setData('application/x-social-page', String(n))}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const v = e.dataTransfer.getData('application/x-social-page')
          if (v !== '') movePage(Number(v), n)
        }}
        title={'Page ' + (n + 1)}
        aria-label={'Page ' + (n + 1)}
        aria-pressed={i === n}
        onClick={() => {
          select(n)
          if (large) close()
        }}
      >
        <Preview p={g} format={p.format} lang={p.locale} scale={large ? 0.26 : docked ? 0.1 : 0.12}
          lazy={p.pages.length > 12} defer={n === i && a.editing && !large} />
        <small>{n + 1}</small>
      </button>
    ))
  // Keep the selection bar outside the artwork so zooming or moving a layer never hides a command.
  const selectionTools = (
    <>
      <TextTools a={a} more={() => show('Text settings')} />
      {docked && a.group && <GroupBar a={a} details={details} />}
      {!a.group && item?.l.kind === 'image' && !a.cropping && !item.l.hidden && !item.l.locked && (
        <div
          className="pe-text-tools pe-image-tools"
          role="toolbar"
          aria-label="Image actions"
        >
          <Tool title="Crop on canvas" icon={Crop} run={a.beginCrop}>
            Crop
          </Tool>
          <FeatherAction a={a} />
          <Tool title="Duplicate selected image" icon={CopyPlus} run={a.duplicate}>
            Duplicate
          </Tool>
          <Tool title="Delete selected image" icon={Trash2} run={a.remove} />
        </div>
      )}
      {item && !a.group && !['text', 'image'].includes(item.l.kind) && !item.l.hidden && (
        <div className="pe-text-tools pe-image-tools" role="toolbar" aria-label="Object actions">
          <Tool title="Object settings" icon={Settings2} run={details}>
            {a.fr && item.l.kind === 'element' ? 'Élément' : typeNames[item.l.kind]}
          </Tool>
          <Tool title="Duplicate selected object" icon={CopyPlus} run={a.duplicate}>
            Duplicate
          </Tool>
          <Tool title="Delete selected object" icon={Trash2} run={a.remove} disabled={item.l.locked} />
        </div>
      )}
    </>
  )
  const [gridLines, showGrid] = useState(false)
  const [rulers, showRulers] = useState(false)
  const thumbnails = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (docked)
      thumbnails.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({
        inline: 'nearest',
        block: 'nearest',
      })
  }, [docked, i, collapsed, focus])
  return (
    <div
      className={'pe-root sv-workspace sv-visual' + (focus ? ' pe-focus' : '') + (a.editing ? ' pe-writing' : '')}
      data-layout={x.sheetOpen ? 'sheet' : split ? 'split' : 'canvas'}
    >
      <EditorHead x={x} preview={() => show('Preview')} workspaceTools={<div className="sv-aids">
          <Tool title={a.fr?'Règles':'Rulers'} icon={Ruler} run={()=>showRulers(!rulers)} active={rulers}>{a.fr?'Règles':'Rulers'}</Tool>
          <Tool title={a.fr?'Grille':'Grid'} icon={Grid3x3} run={()=>showGrid(!gridLines)} active={gridLines}>{a.fr?'Grille':'Grid'}</Tool>
          {!docked&&<Tool title={a.fr?'Afficher les propriétés':'Toggle inspector'} icon={Settings2} active={inspect} run={()=>{F(false);setInspect(!inspect)}}>{a.fr?'Propriétés':'Inspector'}</Tool>}
        </div>}/>
        <Rail items={rail} fr={a.fr} active={active}
          shortcuts={<RibbonGroup label="Pages">
            <Tool title={a.fr?'Nouvelle page':'New page'} icon={Plus} run={()=>append()}>{a.fr?'Nouvelle':'New page'}</Tool>
            <Tool title={a.fr?'Dupliquer cette page':'Copy this page'} icon={CopyPlus} run={()=>append(true)}>{a.fr?'Dupliquer':'Duplicate'}</Tool>
            <Tool title={a.fr?'Afficher toutes les pages':'See all pages'} icon={LayoutGrid} run={()=>show('Pages')}>{a.fr?'Aperçu':'Overview'}</Tool>
          </RibbonGroup>}
          extra={[
            ['Resize', Maximize, () => openTool('Resize'), 'Change platform and size'],
            ['Safe area', ScanLine, a.toggleGuides],
            ['Fit canvas', Maximize, () => Z(1)],
            ['Focus canvas', Eye, () => F(!focus)],
            ...(!docked ? [['Inspector', Settings2, details] as RailAction] : []),
          ]} help={() => show('Help & shortcuts')} />
      <div className="pe-work">
        {panel && (
          <div className="pe-layers">
            {panel==='Layers'&&<PageOutline x={x} select={select} move={movePage}/>}
            <div className="pe-heading">
              {panel}
              <span />
              {panel === 'Layers' && (
                <Tool
                  title="Search layers"
                  active={find}
                  run={() => {
                    toggle(!find)
                    query('')
                  }}
                  icon={Search}
                />
              )}
              <Tool title="Collapse panel" run={() => setPanel('')} icon={docked ? X : ChevronsLeft} />
            </div>
            {panel === 'Insert' ? (
              <div className="pe-insert-scroll">
                {a.addPanel}
                <Tool title="Browse backgrounds" icon={Images} run={() => openTool('Backgrounds')}>
                  Browse backgrounds
                </Tool>
                <InsertBlocks page={pg} format={p.format} group={a.group} media={x.media} insert={insertLayers}/>
                {rights.enabled('tool.graphics') ? <VisualObjects page={pg} format={p.format} lang={p.locale}
                  insert={added=>insertLayers(added,added[0]?.folderName || (a.fr?'Graphique':'Graphic'))} /> : features.plans && <small>Insert graphics · {rights.unlock('tool.graphics')}</small>}
              </div>
            ) : (
              <>
                <LayerCommands a={a} />
                {find && (
                  <input
                    type="search"
                    aria-label="Search layers"
                    autoFocus
                    value={search}
                    onChange={(e) => query(e.target.value)}
                  />
                )}
                <button className="pe-cover" aria-expanded={open} onClick={() => expand(!open)}>
                  <small>{String(i + 1).padStart(2, '0')}</small>
                  {i ? 'Page ' + (i + 1) : 'Cover'}
                  <span />
                  {open ? <ChevronDown /> : <ChevronRight />}
                </button>
                <div className="pe-tree">
                  {open && <LayerTree a={a} page={pg} change={change} search={search} done={() => { if(docked) setPanel('') }} />}
                  {open && pg.picture && !search && (
                    <button
                      className="pe-cover"
                      onClick={() => {
                        a.reset()
                        details()
                      }}
                    >
                      <img src={pg.picture} alt="" />
                      Cover photo
                      <span />
                      <LockKeyhole />
                    </button>
                  )}
                </div>
              </>
            )}
            <div className="pe-kit">
              <small>BRAND KIT</small>
              <button title="Edit brand kit" onClick={() => openTool('Brand')}>
                <span style={{ background: brand?.ink || '#202124' }}>
                  {brand?.logo ? (
                    <img src={brand.logo} alt="" />
                  ) : brand?.name === 'Maison Ora' ? (
                    'ORA'
                  ) : (
                    brand?.name.charAt(0) || 'S'
                  )}
                </span>
                {brand?.name || 'Set up brand'}
                <span />
                <ChevronsUpDown />
              </button>
              <div className="pe-row">
                {swatches.map((c) => (
                  <button
                    key={c}
                    style={{ background: c }}
                    title={'Apply ' + c}
                    onClick={() =>
                      item && !a.group && !item.l.locked
                        ? a.apply({ ink: c })
                        : notify('Select an unlocked text or shape layer.')
                    }
                  />
                ))}
              </div>
            </div>
            <label className="pe-lang">
              <Languages />
              <select
                aria-label="Language"
                value={p.locale}
                onChange={(e) => edit({ locale: e.target.value as 'fr' | 'en' })}
              >
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
            </label>
          </div>
        )}
        {panel && <Grip side="outline" fr={a.fr}/>}
        <div className="pe-centre">
          <div className="pe-tools">
            {!panel && <Tool title="Show layers" icon={ChevronsRight} run={() => menu('Layers')} />}
            <FormatPicker p={p} choose={() => openTool('Resize')} />
            <span />
            <Tool title="Safe area" active={a.guides} run={a.toggleGuides} icon={ScanLine} />
            <i className="pe-sep" />
            <Tool title="Zoom out" icon={Minus} run={() => Z(Math.max(0.25, zoom - 0.15))} />
            <label className="ss-zoom">
              <span>{Math.round((width / pw) * 100)}%</span><ChevronDown />
              <select aria-label={a.fr?'Zoom du canevas':'Canvas zoom'} value={zoom === 1 ? 'fit' : 'custom'}
                onChange={e => Z(e.target.value==='fit' ? 1 : Number(e.target.value)*pw/fit/100)}>
                <option disabled hidden value="custom">{Math.round((width/pw)*100)}%</option>
                <option value="fit">{a.fr?'Ajuster au canevas':'Fit canvas'}</option>
                {[25,50,75,100,125,150,200].filter(n => n*pw/fit/100 <= 4).map(n=>
                  <option key={n} value={n}>{n}%</option>)}
              </select>
            </label>
            <Tool title="Zoom in" icon={Plus} run={() => Z(Math.min(4, zoom + 0.15))} />
            <i className="pe-sep" />
            <Tool title="Focus canvas" active={focus} run={() => F(!focus)} icon={Maximize} />
            {!inspect && <Tool title="Inspector" icon={Settings2} run={details} />}
          </div>
          {!docked && <div className="ss-context">
            {selectionTools}
            {a.group && <div className="ss-context-group">
              <Group/><b>{a.group.layer.folderName}</b>
              <Tool title={a.fr?'Propriétés du groupe':'Group properties'} icon={Settings2} run={details}>
                {a.fr?'Propriétés':'Properties'}
              </Tool>
              <Tool title={a.fr?'Copier la sélection':'Copy selection'} icon={Copy} run={a.layerTools.copy}/>
            </div>}
            {!a.group && (!item || item.l.hidden || item.l.locked || a.cropping) &&
              <small>{a.cropping ? (a.fr?'Recadrage':'Cropping') : item?.l.locked ? (a.fr?'Calque verrouillé':'Layer locked') :
                item?.l.hidden ? (a.fr?'Calque masqué':'Layer hidden') : (a.fr?'Sélectionnez un calque':'Select a layer to edit')}</small>}
          </div>}
          <div className="pe-stage" ref={stage}>
            <div className="pe-board" style={{ width, height: width / ratio }}>
              {gridLines&&<div className="sv-grid" aria-hidden/>}
              <div className="artboard" ref={a.frame}>
                <canvas ref={cv} />
                {!x.sizing && a.overlay}
              </div>
            </div>
          </div>
          {rulers && <BoardRulers w={pw} h={ph} screenWidth={width} />}
          {docked && selectionTools}
          <TypeWarning scene={scene} inspect={inspectText} />
          <div className={'pe-pages ' + (collapsed ? 'mini' : '')}>
            <button onClick={() => show('Pages')}>
              <GalleryHorizontalEnd />
              <b>Pages</b>
              <small>
                {i + 1} / {p.pages.length}
              </small>
            </button>
            {!collapsed && (
              <div className="pe-thumbs" ref={thumbnails}>
                {grid()}
                <button className="pe-tile empty" title="Add page" onClick={() => append()}>
                  <Plus />
                </button>
              </div>
            )}
            <div className="pe-row">
              <Tool title="Duplicate page" icon={CopyPlus} run={() => append(true)} />
              <Tool
                title="Delete current page"
                icon={Trash2}
                disabled={p.pages.length < 2}
                run={() => show('Delete page ' + (i + 1) + '?')}
              />
              <Tool title="Page overview" icon={LayoutGrid} run={() => show('Pages')} />
              <Tool
                title={collapsed ? 'Expand pages' : 'Collapse pages'}
                icon={collapsed ? ChevronUp : ChevronDown}
                run={() => collapse(!collapsed)}
              />
            </div>
          </div>
        </div>
        {inspect && <Grip side="inspector" fr={a.fr}/>}
        {inspect && <Inspector a={a} x={x} change={change} hide={() => setInspect(false)} />}
      </div>
      {a.layerTools.folderDialog && (
        <Popup
          title={a.layerTools.folderDialog.folder ? (a.fr ? 'Modifier le groupe' : 'Edit group') : (a.fr ? 'Grouper les calques' : 'Group layers')}
          close={a.layerTools.closeFolder}
        >
          <LayerFolderEditor a={a} page={pg} change={change} />
        </Popup>
      )}
      {modal && (
        <Popup title={modal} close={close} onKeyDown={modal === 'Preview' ? navigatePreview : undefined}>
          {modal.startsWith('Delete page ') && (
            <>
              <p>This removes the page and its layers. You can undo this change.</p>
              <div className="pe-row">
                <Tool title="Cancel" run={close}>
                  Cancel
                </Tool>
                <span />
                <Tool title="Delete page" kind="black" icon={Trash2} run={pageDelete}>
                  Delete page
                </Tool>
              </div>
            </>
          )}
          {modal === 'Preview' && (
            <>
              <Preview p={pg} format={p.format} lang={p.locale} scale={1}
                description={pg[p.locale].alt?.trim() || scene.items
                  .filter(({ l }) => l.kind === 'text' && !l.hidden && l.opacity !== 0)
                  .map(({ raw }) => raw.trim()).filter(Boolean).join(' · ') || pageLabel}
              />
              <TypeWarning scene={scene} inspect={inspectText} />
              <div className="pe-row">
                <Tool title="Previous" icon={ChevronLeft} disabled={!i} run={() => select(i - 1)} />
                <div role="status" aria-live="polite" aria-atomic="true" aria-label={pageLabel} lang={p.locale}>
                  {i + 1} / {p.pages.length}
                </div>
                <Tool
                  title="Next"
                  icon={ChevronRight}
                  disabled={i === p.pages.length - 1}
                  run={() => select(i + 1)}
                />
                <span />
                {features.planner && rights.can('jobs.write') && <Tool
                  title="Schedule"
                  icon={CalendarClock}
                  run={() => {
                    close()
                    x.schedule()
                  }}
                >
                  Schedule
                </Tool>}
              </div>
              <BrandChecks page={pg} format={p.format} locale={p.locale} inspect={inspectText} change={change} />
            </>
          )}
          {modal === 'Pages' && (
            <>
              <div className="pe-grid">{grid(true)}</div>
              <div className="pe-row">
                <Tool title="Move left" icon={ArrowLeft} disabled={!i} run={() => movePage(i, i - 1)} />
                <Tool
                  title="Move right"
                  icon={ArrowRight}
                  disabled={i === p.pages.length - 1}
                  run={() => movePage(i, i + 1)}
                />
                <Tool title="Add page" icon={Plus} run={() => append()} />
                <Tool title="Duplicate page" icon={Copy} run={() => append(true)} />
                <Tool
                  title="Delete page"
                  icon={Trash2}
                  disabled={p.pages.length <= 1}
                  run={pageDelete}
                />
              </div>
            </>
          )}
          {modal === 'Help & shortcuts' && (
            <p>
              Use Free images to search online or Library for built-in images and uploads. Double-click
              text to edit it. Drag any handle to resize. Double-tap an image to crop it. In Layers, use
              Group to move and resize layers together. Pick a child row to edit it alone. Ctrl+C copies a layer or group, Ctrl+V pastes
              it on this or another page, and Ctrl+D duplicates it. Ctrl+G opens the group settings.
              Ctrl+Shift+G ungroups. Use the arrow keys to nudge, or hold Shift to move ten pixels. Drag
              pages to reorder them. Ctrl+B, Ctrl+I and Ctrl+U format selected words. On Mac, use Command
              instead of Ctrl. Escape cancels an inline edit. Ctrl+Enter saves your text. In Preview, use
              the left and right arrows to change pages, or Home and End for the first and last page.
            </p>
          )}
          {modal === 'Text settings' && a.inspector}
          {modal === 'More tools' && (
            <>
              {narrow==='phone' && <>
                <button onClick={()=>{close();openTool('Templates')}}>{a.fr?'Modèles':'Templates'}</button>
                <button onClick={()=>{close();openTool('Brand')}}>{a.fr?'Marque':'Brand'}</button>
              </>}
              <button aria-pressed={rulers} onClick={()=>{close();showRulers(!rulers)}}>{a.fr?'Règles':'Rulers'}</button>
              <button aria-pressed={gridLines} onClick={()=>{close();showGrid(!gridLines)}}>{a.fr?'Grille':'Grid'}</button>
              <button onClick={()=>show('Help & shortcuts')}>{a.fr?'Aide et raccourcis':'Help & shortcuts'}</button>
            </>
          )}
        </Popup>
      )}
    </div>
  )
}
