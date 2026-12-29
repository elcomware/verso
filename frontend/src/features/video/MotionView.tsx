import { getMotionAccess, getSceneAccess, optionKey } from '../animation/motionAccess'
import { TimelineGrip } from './TimelineGrip'
import { builtinId } from './soundLibrary'
import { drawGroup } from '../animation/groupDrawing'
import { AudioIcon, kinds, ProjectTracks, TrackNames, TrackLanes } from './AudioTracks'
import { AudioLibrary } from './AudioLibrary'
import { audioIssues, extendVideo } from './timelineSafety'
import { motionIssues, fitAnimations, extendAnimations, startDrawing } from '../animation/fitMotion'
import Elements from '../layers/elements/ElementPicker'
import {flowPatch} from '../layers/containerFlow'
import { InspectorFold, revealSetting } from '../editor/InspectorFold'
import { useOutlineSections } from '../editor/OutlineBar'
import { useNarrowTools } from '../editor/useNarrowTools'
import { Group as RibbonGroup } from '../editor/Workflow'
import { Captions as CaptionIcon } from 'lucide-react'
import { Generate, type Mode } from '../ai/Generate'
import { credited } from '../media/recordingProject'
import type { Creation } from '../ai/generation'
import { isPreset } from '../animation/brandMotion'
import { BrandPresets } from '../brand/BrandPresets'
import { pageForSize, sharedPatch } from '../projects/copyVariants'
import {usePolicy} from '../../app/Policy'
import { StepControl } from '../../ui/StepControl'
import { CaptionEditor } from '../publishing/CaptionEditor'
import { FormatPicker } from '../publishing/PlatformPicker'

import { useLocalFaces } from '../typography/FontPicker'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AudioLines,
  Clock3,
  Crop,
  Gauge,
  Timer,
  ChevronLeft,
  ChevronRight,
  Minimize,
  Clapperboard,
  CopyPlus,
  DiamondPlus,
  Film,
  Fullscreen,
  Images,
  Globe2,
  Ellipsis,
  Maximize,
  Mic,
  Minus,
  MousePointer2,
  Music2,
  LayoutTemplate,
  Pause,
  Play,
  Plus,
  Repeat2,
  RotateCcw,
  ScanLine,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Component,
  Spline,
  SwatchBook,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { EditorProps } from '../../app/types'
import { useCanvas } from '../canvas/Canvas'
import { targetOf } from '../publishing/placement'
import { ProjectOutline } from '../editor/ProjectOutline'
import { Grip, plain, reorder, useEditorTarget } from '../editor/SidePanels'
import { Inspector, EditorHead, Popup, Rail, Tool, limit, type RailAction } from '../canvas/CanvasView'
import { clonePage, blankPage, id, formatInfo, type Page } from '../projects/model'
import { timeline as animationTimeline } from '../animation/engine'
import { content, fields, stack, update } from '../layers/layers'
import { photo } from '../rendering/render'
import {
  defaults,
  clipKey,
  MissingClip,
  renderer,
  retrieve,
  localVideo,
  saveClip,
  type Motion,
} from './motion'
import { available, cutLayers, frameClock, frameRates, splitTiming, tenths, trim } from '../animation/timing'
import './motion.css'
import { useClipPreview } from './useClipPreview'
import { releaseVideo } from './clipPreview'
import { useMotionAudio } from './useMotionAudio'
import { audioKind, slotLabel, slots, type Slot, type AudioKind } from './audioMix'
import './motionAudio.css'
import '../editor/responsiveEditor.css'
import './motionCuts.css'
import { SampleClips, matchingClips } from './SampleClips'
import { ObjectTimeline } from './ObjectTimeline'
import { MotionText, sceneTitle } from './MotionText'
import { Preview } from '../rendering/Preview'
import './motionStudio.css'
import './audioTracks.css'

const builtIns = ['hero', 'veil', 'arch', 'petal', 'audio', 'run']
const timer = (t: number) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + (t % 60).toFixed(2).padStart(5, '0')
const pic = (g: Page) => stack(g).find((l) => l.kind === 'image')?.photo || g.picture || g.background?.src
const describe = (g: Page, n: number) =>
  String(n + 1).padStart(2, '0') +
  ' • ' +
  (g.edition === 'film' ? ['Coast', 'Silk', 'Terrace'][n] || 'Scene' : g.background?.name || 'Scene')
function Slider({
  access,
  label,
  n,
  min,
  max,
  step = 1,
  change,
  unit = '',
}: {
  access: string
  label: string
  n: number
  min: number
  max: number
  step?: number
  change: (v: number) => void
  unit?: string
}) {
  const rights=usePolicy()
  const set=(value:number)=>{if(rights.requireAccess(access))change(value)}
  return (
    <div className="pm-slider" data-access={access}>
      <span>{label}</span>
      <StepControl name={label} min={min} max={max} value={n} step={step} change={set}>
      <input
        type="range"
        aria-label={label}
        value={n}
        min={min}
        max={max}
        step={step}
        onChange={(e) => set(+e.target.value)}
      />
      </StepControl>
      <output>
        {n}
        {unit}
      </output>
    </div>
  )
}
export function MotionView(x: EditorProps & { sheetOpen?: boolean }) {
  return usePolicy().enabled('video') ? <VideoStudio {...x} /> : null
}

const tabAccess=(name:string):string|undefined=>({
  Audio:'video.audio', Text:'video.text', Motion:'motion.scene',
  Animate:'motion.enabled', Colour:'video.colour',
} as Record<string,string>)[name]

function VideoStudio(x: EditorProps & { sheetOpen?: boolean }) {
  const rights=usePolicy()
  const [generation,setGeneration]=useState<Mode>('generate')
  const { p, edit, notify, select } = x
  const track = p.locale === 'fr' ? p.captionsFr : p.captions
  const [w, h] = formatInfo(p.format),
    i = limit(x.i, 0, p.pages.length - 1),
    pg = p.pages[i]
  const [playing, play] = useState(false),
    [safe, guide] = useState(true),
    [full, expand] = useState(false),
    [repeat, loop] = useState(false),
    [tab, setTab] = useState('Video'),
    [panelOpen, showOptions] = useState(false),
    [search, query] = useState(''),
    [bin, switchBin] = useState('Project'),
    [dialog, show] = useState(''),
    [zoom, Z] = useState(1),
    [scale, setScale] = useState(1)
  const options = useRef<HTMLDivElement>(null)
  function open(label: string, group?: string) {
    const key=tabAccess(label)
    if(key&&!rights.requireAccess(key))return
    play(false)
    showTimelineTools(false)
    setTab(label)
    if (window.matchMedia('(max-width:810px), (max-width:1100px) and (max-height:530px)').matches) {
      expand(false)
      showOptions(true)
    }
    // Only direct editing shortcuts expand a particular group. Regular
    // tab navigation leaves all property headers available independently.
    if (group) requestAnimationFrame(() => {
      const fold = options.current?.querySelector('details.'+group)
      if (!fold) return
      revealSetting(fold)
      fold.scrollIntoView({block:'nearest'})
      if (group === 'pm-edit-text') sceneText.current?.focus()
    })
  }
  useEffect(() => {
    if (dialog || x.sheetOpen) play(false)
  }, [dialog, x.sheetOpen])
  const [cutTool, editCut] = useState('Cut')
  const [layerSearch, searchLayer] = useState('')
  const scenePage = useMemo(() => pageForSize(pg,p.format), [pg,p.format])
  function changeArtwork(next:Partial<Page>, record=true, group?:symbol) {
    play(false)
    const patch=sharedPatch(pg,p.format,flowPatch(scenePage,next,p.format,p.locale))
    edit({pages:p.pages.map((g,n)=>n===i?{...g,...patch}:g)},record,group)
  }
  const artwork=useCanvas({p:scenePage,lang:p.locale,format:p.format,platform:targetOf(p),
    change:changeArtwork, cancelEdit:x.cancelEdit||x.undo, closePanel:()=>showOptions(false),
    notify, inactive:true})
  useEditorTarget(x,scenePage,artwork)
  const windowID=artwork.group?'':artwork.selection
  const sceneText = useRef<HTMLTextAreaElement>(null)
  function chooseTarget(id:string) {
    play(false)
    if(id) artwork.selectMember(id)
    else artwork.reset()
  }
  function editHeading() {
    if(!rights.requireAccess('video.text'))return
    const layers=stack(scenePage).filter(l=>l.kind==='text'&&!l.hidden)
    const title=(tab==='Animate'?layers.find(l=>l.id===windowID):undefined)??layers.find(l=>l.field==='title' && content(scenePage,l,p.locale).trim()) ??
      layers.find(l=>content(scenePage,l,p.locale).trim()) ?? layers.find(l=>l.field==='title') ?? layers[0]
    if(title) chooseTarget(title.id)
    open('Text','pm-edit-text')
  }
  const [timelineTools, showTimelineTools] = useState(false)
  const timeline = useRef<HTMLDivElement>(null)
  // Scroll when the active clip changes rather than fighting a manual pan.
  useEffect(() => {
    if (innerWidth <= 1100)
      timeline.current?.querySelector('.pm-clip[aria-pressed="true"]')?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
  }, [i, zoom, full])
  const m = retrieve(p.id, pg) || defaults
  // An untouched page contains the four shared writing fields even before
  // anyone types. Never treat hidden layers or another language as disposable.
  const emptyScene = pg.style === 12 && pg.logo === 'none' && !pg.picture && !m.source &&
    !pg.layers?.length && !pg.containers?.length && !pg.background && !pg.artwork && !pg.fill &&
    !pg.copyOverrides && fields.every(key => !pg.en[key] && !pg.fr[key])
  const useEmptyScene = emptyScene && !m.keys.length && m.effect === defaults.effect &&
    !m.overlay && m.speed === 1 && m.start === 0
  const [missing, setMissing] = useState('')
  const [revision, reloaded] = useState(0)
  useEffect(() => {
    const changed = (event: Event) => {
      if ((event as CustomEvent).detail?.id !== p.id) return
      play(false)
      setMissing('')
      reloaded(n => n + 1)
    }
    window.addEventListener('studio:drive-replaced', changed)
    return () => window.removeEventListener('studio:drive-replaced', changed)
  }, [p.id])
  const linkInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // Keep preview and MP4 on the same settings across devices.
    if (p.pages.some((g) => !g.timing))
      edit(
        { pages: p.pages.map((g) => (g.timing ? g : { ...g, timing: retrieve(p.id, g) ?? defaults })) },
        false,
      )
  }, [p.id])
  const preview = useClipPreview(p.id, m, pg.duration, revision)
  const soundtrack = useMotionAudio(p.id, notify, p.pages, revision, x.audioSync)
  const { sound, tracks, slot, selectSlot, busy, mix, choose, failure, anyFailure, clipFailure } = soundtrack
  const fr = p.locale === 'fr'
  const narrow = useNarrowTools(true)
  const sections = useOutlineSections(narrow==='phone'||narrow==='landscape','pages')
  const slotName = (key:Slot)=>slotLabel(key,fr)
  const kind=audioKind(slot)
  const voice=kind==='voice'
  const [deleting,confirmRemove]=useState<Slot>()
  const [atCursor,fromCursor]=useState(false)
  const audioAllowed=(key:Slot,replace=false)=>rights.requireAccess(replace?'audio.replace':'audio.add')&&
    rights.requireAccess('audio.'+audioKind(key))
  const muted = sound?.muted ?? false,
    gain = sound?.gain ?? 0.7
  const crop = m.crop || { x: 0.5, y: 0.5, zoom: 1 }
  const timedLayers = stack(pg).filter(
    (l) => !l.hidden && !l.locked && !(l.kind === 'brand' && pg.logo === 'none'),
  )
  const layer = timedLayers.find((l) => l.id === windowID) ?? (m.source ? undefined : timedLayers[0])
  const overlay = layer
    ? { start: (layer.window?.start ?? 0) * pg.duration, end: (layer.window?.end ?? 1) * pg.duration }
    : m.overlay || { start: 0, end: pg.duration }
  function visibility(value?: { start: number; end: number }) {
    play(false)
    if (layer) {
      const window = value && { start: value.start / pg.duration, end: value.end / pg.duration }
      updateScene(update(pg, layer, { window }))
    } else if (m.source) patch({ overlay: value })
  }
  const clock = useRef<(() => number) | undefined>(undefined)
  // Physical WebViews can lack container units. Observe the real monitor
  // bounds so the preview fits after rotating or collapsing the timeline.
  const screen = useRef<HTMLDivElement>(null)
  const [previewWidth, setPreviewWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setPreviewWidth(Math.min(width * 0.94, (height * w) / h))
    })
    observer.observe(screen.current!)
    return () => observer.disconnect()
  }, [w, h])
  const canvas = useRef<HTMLCanvasElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    audioInput = useRef<HTMLInputElement>(null)
  function pickClip() {
    if(!rights.requireAccess('video.import'))return
    play(false)
    fileInput.current?.click()
  }
  const faces = useLocalFaces()
  const engine = useMemo(() => renderer(), [p.id, revision, faces])
  useEffect(() => () => engine.dispose(), [engine])
  const timelineClock = useMemo(() => frameClock(p.pages), [p.pages])
  const { duration, cuts } = timelineClock
  const timingReview=useMemo(()=>motionIssues(p),[p])
  const cutsAudio=useMemo(()=>audioIssues(Object.fromEntries(slots.flatMap(key=>{
    const track=tracks[key]
    return track?[[key,{...track,duration:track.buffer.duration}]]:[]
  })),duration),[tracks,duration])
  const loss=cutsAudio.find(issue=>issue.slot===slot)
  const activeTracks=slots.filter(key=>tracks[key]||soundtrack.problems[key])
  const availableSlot=(category?:AudioKind)=>slots.find(key=>!activeTracks.includes(key)&&(!category||audioKind(key)===category))
  const requested=useRef<number|undefined>(undefined)
  const draw=rights.can('assets.read')&&rights.can('projects.write')?()=>{
    if(!rights.requireAccess('video.draw')||!rights.requireAccess('tool.graphics'))return
    play(false)
    show('Illustrations')
  }:undefined
  const drawLabel=fr?'Dessiner une illustration':'Draw an illustration'
  const starts = cuts.map((cut) => cut.start)
  const { fps, count } = cuts[i]
  const [time, T] = useState(starts[i])
  const startAt=atCursor&&time<duration?time:0
  const offset = limit(time - starts[i], 0, pg.duration)
  // Show the finished drawing on insertion. Play replays from its start until
  // the user deliberately moves the playhead.
  const drawingPreview=useRef<{scene:string;at:number}|undefined>(undefined)
  const current = useRef(time)
  const selected = useRef(i)
  selected.current = i
  current.current = time
  function seek(to: number, manual = true) {
    drawingPreview.current=undefined
    const t = limit(to, 0, duration)
    if (manual) play(false)
    const n = starts.filter((s) => s <= t).length - 1
    if (n !== selected.current) {
      selected.current = Math.max(n, 0)
      select(selected.current)
    }
    current.current = t
    T(t)
  }
  const exactFrame = (n: number) => seek(timelineClock.nearest(n))
  const step = (by: number) => {
    if(rights.requireAccess('video.step'))seek(timelineClock.timeAt(timelineClock.indexAt(time) + by))
  }
  function reorderScene(from:number,to:number) {
    if(!rights.requireAccess('video.reorder'))return
    if (to<0 || to>=p.pages.length || from===to) return
    play(false)
    const {pages,index}=reorder(p.pages,i,from,to)
    edit({pages})
    select(index)
    T(pages.slice(0,index).reduce((t,page)=>t+page.duration,0)+offset)
  }
  function move(by:number) { reorderScene(i,i+by) }
  const latest = useRef(p)
  latest.current = p
  function captureCover() {
    play(false)
    queue.current = queue.current.then(async () => {
      try {
        const picture = await engine.poster(p, pg, Math.min((count - 1) / fps, offset), m)
        if (latest.current !== p) return notify('The cut changed. Choose a frame again.')
        updateScene({ picture })
        notify('Cover saved for this clip.')
      } catch (e) {
        notify(e instanceof Error ? e.message : 'Unable to set the cover.')
      }
    })
  }
  function updateScene(next: Partial<Page>, group?: symbol) {
    edit({ pages: p.pages.map((g, n) => (n === i ? { ...g, ...next } : g)) }, true, group)
  }
  function patch(d: Partial<Motion>) {
    const active=getSceneAccess(m)
    if(getSceneAccess({...m,...d}).some(key=>!active.includes(key)&&!rights.requireAccess(key)))return
    if ('clipGain' in d) play(false)
    updateScene({ timing: { ...m, ...d } })
  }
  function cut(value: Parameters<typeof trim>[2]) {
    play(false)
    try {
      const next = trim(m, pg.duration, value)
      updateScene(next)
      T(starts[i] + (value.start !== undefined ? 0 : Math.min(offset, next.duration)))
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Check this video trim.')
    }
  }
  useEffect(() => {
    if (!playing) {
      soundtrack.silence()
      clock.current = undefined
      return
    }
    let frame = 0
    let origin = performance.now() - current.current * 1000
    function animate(now: number) {
      // Use audio time when available, otherwise elapsed time. Only draw
      // distinct project frames, even on a high refresh rate screen.
      const t = clock.current?.() ?? (now - origin) / 1000
      if (t >= duration) {
        if (!repeat) {
          seek(duration)
          return
        }
        clock.current = soundtrack.start(0)
        origin = now
        seek(0, false)
      } else {
        const at = timelineClock.timeAt(timelineClock.indexAt(t))
        // The first animation timestamp can precede the Play click. Don't
        // step back across a scene boundary and remount its inspector.
        if (at > current.current) seek(at, false)
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [playing, repeat, duration, sound?.buffer, timelineClock])
  useEffect(() => {
    if (time < starts[i] || time > starts[i] + pg.duration) T(starts[i])
  }, [pg.id, duration])
  const queue = useRef(Promise.resolve())
  useEffect(() => {
    let live = true
    queue.current = queue.current
      .then(async () => {
        if (!live || !canvas.current) return
        try {
          await engine.draw(canvas.current, p, pg, offset, m, Math.min(1, 900 / h), preview.video)
          if (live) setMissing('')
        } catch (error) {
          if (!(error instanceof MissingClip) || !live) throw error
          play(false)
          setMissing(pg.id)
          await engine.draw(
            canvas.current,
            p,
            pg,
            offset,
            { ...m, source: undefined, dissolve: undefined },
            Math.min(1, 900 / h),
          )
        }
      })
      .catch((err) => {
        if (live) {
          play(false)
          notify(err.message)
        }
      })
    return () => {
      live = false
    }
  }, [pg, p.locale, p.format, track, starts[i], offset, m, engine, preview.video])
  function toggle(from?: number, reviewed=false) {
    if (playing) {
      exactFrame(clock.current?.() ?? current.current)
      return
    }
    if (missing === pg.id) {
      editCut('Cut')
      open('Video','pm-clip-actions')
      return notify('Relink this video to play it on this device.')
    }
    if (clipFailure) {
      open('Audio','pm-clip-audio')
      return notify(clipFailure)
    }
    if (busy) return notify('Please wait for the audio track to load.')
    if (!reviewed && (timingReview.length||cutsAudio.length)){
      requested.current=from
      show('Timing')
      return
    }
    if(from===undefined&&drawingPreview.current?.scene===pg.id)from=drawingPreview.current.at
    if (from !== undefined) seek(from)
    else if (time >= duration) seek(0)
    showOptions(false)
    clock.current = soundtrack.start(current.current)
    play(true)
  }
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (
        dialog ||
        x.sheetOpen ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest('input,button,textarea,select,dialog,summary')
      )
        return
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      } else if (e.key === 'Escape') {
        expand(false)
        showOptions(false)
      } else if (e.key === ',' || e.key === '.') {
        e.preventDefault()
        step(e.key === ',' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })
  function sceneLimit() {
    notify((p.locale === 'fr' ? 'Limite de scènes · ' : 'Scene limit · ') + rights.pages)
  }
  function insert(g: Page, option: Motion = defaults) {
    if (p.pages.length >= rights.pages) return sceneLimit()
    const pages = p.pages.slice()
    pages.splice(i + 1, 0, { ...g, timing: option })
    edit({ pages })
    play(false)
    select(i + 1)
    T(starts[i] + pg.duration)
  }
  const newSceneLabel = fr ? 'Nouvelle scène' : 'New scene'
  function newScene() {
    if(!rights.requireAccess('video.new'))return
    if (p.pages.length >= rights.pages) return sceneLimit()
    show('')
    showOptions(false)
    setTab('Video')
    switchBin('Project')
    insert(blankPage(pg.brand), { ...defaults, fps })
  }
  function placeMedia(g: Page, option: Motion, credit = '') {
    // Import into the empty scene itself instead of leaving a five-second
    // blank lead-in. Keep its ID, writing metadata, brand and frame rate.
    if (!useEmptyScene) return insert(credited(g, credit), option)
    const timing = option.source ? { ...m, source: option.source, effect: option.effect } : m
    const page = credited({ ...pg, picture: g.picture, shade: 0, timing,
      duration: option.source ? g.duration : pg.duration }, credit)
    edit({pages:p.pages.map((scene,n) => n === i ? page : scene)})
    seek(starts[i])
  }
  function split() {
    if(!rights.requireAccess('video.split'))return
    if (p.pages.length >= rights.pages) return notify('Scene limit reached.')
    const span = m.source ? Math.round(offset * 10) / 10 : Math.round(offset)
    if (span < 1 || span > pg.duration - 1 + 1e-6)
      return notify('Move the playhead at least one second inside the clip.')
    const pages = p.pages.slice()
    const [left, right] = splitTiming(m, span, pg.duration)
    const fraction = span / pg.duration
    pages.splice(
      i, 1,
      { ...pg, ...left, layers: cutLayers(pg.layers, 0, fraction) },
      { ...clonePage(pg), ...right, layers: cutLayers(pg.layers, fraction, 1, Math.round(span*1000)) },
    )
    edit({ pages })
    select(i + 1)
    play(false)
    T(starts[i] + span)
  }
  function remove() {
    if (p.pages.length < 2) return
    play(false)
    edit({ pages: p.pages.filter((g) => g.id !== pg.id) })
    select(Math.min(i, p.pages.length - 2))
    T(i < p.pages.length - 1 ? starts[i] : starts[i - 1])
  }
  async function generated(c:Creation){
    if(c.engine.kind==='audio'||c.engine.kind==='voice'){
      if(!rights.requireAccess('video.audio'))return
      const target=availableSlot(c.engine.kind==='voice'?'voice':'soundtrack')
      if(!target)throw Error(fr?'Les quatre pistes de ce type sont utilisées.':'All four tracks of this type are in use.')
      if(!audioAllowed(target))return
      if(!await choose(c.file,target))throw Error(fr?'Ce son est indisponible.':'Cannot add this track.')
      if(c.credit)edit({pages:p.pages.map((g,n)=>n===i?credited(g,c.credit):g)})
      open('Audio','pm-audio-source')
    }else{
      if(!useEmptyScene && p.pages.length>=rights.pages)throw Error(fr?'Limite de scènes atteinte.':'Scene limit reached.')
      await source(c.file,false,c)
    }
    switchBin('Project')
    show('')
    query('')
  }
  async function source(file: File, relink = false, creation?:Creation) {
    play(false)
    try {
      if (file.type.startsWith('audio/')) {
        if(!rights.requireAccess('audio.import'))return
        play(false)
        const target=availableSlot(tab==='Audio'?kind:'soundtrack')??availableSlot()
        if(!target)return notify(fr?'Les 12 pistes sont utilisées.':'All 12 tracks are in use.')
        if(!audioAllowed(target))return
        await choose(file,target)
        open('Audio','pm-audio-source')
        return
      }
      // Avoid orphaning an original in local storage when insertion is unavailable.
      if (!relink && !useEmptyScene && p.pages.length >= rights.pages) return sceneLimit()
      const g = blankPage(pg.brand),
        opts = { ...defaults }
      if (file.type.startsWith('video/')) {
        if (file.size > 200e6)
          throw Error(p.locale === 'fr' ? 'Choisissez une vidéo de 200 Mo maximum.' : 'Use a video up to 200 MB.')
        const el = await localVideo(file, p.locale),
          cv = document.createElement('canvas')
        try {
          if (el.duration < 1 || el.duration > 86400)
            throw Error(
              p.locale === 'fr'
                ? 'Choisissez une vidéo entre une seconde et 24 heures.'
                : 'Choose a video at least one second long and no longer than 24 hours.',
            )
          if (relink) {
            if (
              !m.source ||
              Math.abs(m.source.seconds - el.duration) > 0.05 ||
              m.source.seconds > el.duration + 1e-6
            )
              throw Error('Choose the original clip. The duration differs from the saved source.')
            await saveClip(clipKey(p.id, m.source.asset), file)
            reloaded((n) => n + 1)
            setMissing('')
            notify('Video relinked for all cuts from this source.')
            return
          }
          const ratio = Math.min(1, 1280 / Math.max(el.videoWidth, el.videoHeight))
          cv.width = Math.max(1, Math.round(ratio * el.videoWidth))
          cv.height = Math.max(1, Math.round(ratio * el.videoHeight))
          cv.getContext('2d')!.drawImage(el, 0, 0, cv.width, cv.height)
          g.picture = cv.toDataURL('image/jpeg', 0.84)
          g.duration = limit(tenths(el.duration), 1, 15)
          opts.source = { asset: id(), seconds: el.duration }
          opts.effect = 'None'
          editCut('Cut')
          await saveClip(clipKey(p.id, opts.source.asset), file)
          open('Video')
        } finally {
          cv.width = 0
          releaseVideo(el)
        }
      } else g.picture = await photo(file)
      g.shade = 0
      placeMedia(g, opts, creation?.credit)
    } catch (e) {
      if(creation)throw e
      notify(e instanceof Error ? e.message : 'Cannot import media.')
    }
  }
  const titles = useMemo(
    () => new Map(p.pages.map((g) => [g.id, sceneTitle(pageForSize(g, p.format), p.locale)])),
    [p.pages, p.locale, p.format],
  )
  const title = (g: Page) => titles.get(g.id) || ''
  const match = (label: string) => label.toLowerCase().includes(search.trim().toLowerCase())
  const stockMedia = builtIns.filter(match)
  const samples = matchingClips(fr, match)
  const sampleTab = fr ? 'Exemples' : 'Samples'
  function showSamples() {
    if(!rights.requireAccess('video.samples'))return
    play(false)
    expand(false)
    showOptions(false)
    query('')
    switchBin('Samples')
    show('Project media')
  }
  function editTrack(key:Slot) {
    if(!rights.requireAccess('audio.'+audioKind(key)))return
    show('')
    selectSlot(key)
    open('Audio',tracks[key]?'pm-audio-level':'pm-audio-source')
  }
  function addTrack(category?:AudioKind) {
    if(!rights.requireAccess('audio.add'))return
    // Keep Add audio useful when the owner only allows some track types.
    const target=category?availableSlot(category):slots.find(k=>!activeTracks.includes(k)&&
      rights.enabled('audio.'+audioKind(k)))??availableSlot()
    if(target&&!audioAllowed(target))return
    if(!target || busy)return
    show('')
    selectSlot(target)
    fromCursor(audioKind(target)==='effects'&&time<duration)
    open('Audio','pm-audio-source')
    requestAnimationFrame(()=>{if(options.current)options.current.scrollTop=0})
  }
  function audio() {
    show('')
    if(!busy&&!activeTracks.length)return addTrack()
    open('Audio')
  }
  async function chooseAudio(file:File,target:Slot) {
    if(busy||!audioAllowed(target,!!tracks[target]))return false
    play(false)
    const start=tracks[target]?Math.min(tracks[target]!.start,Math.max(0,duration-.1)):startAt
    const added=await choose(file,target,start)
    if(added)open('Audio','pm-audio-source')
    return added
  }
  async function removeAudio(target:Slot){
    if(busy||!rights.requireAccess('audio.remove'))return
    play(false)
    const removed=await choose(undefined,target)
    confirmRemove(undefined)
    if(!removed)return
    const next=activeTracks.find(key=>key!==target)
    selectSlot(slot!==target&&sound?slot:next??'soundtrack')
    fromCursor(false)
    if(!next)open('Audio','pm-audio-source')
  }
  const trackControls={
    fr, active:activeTracks, selected:slot, tracks, edit:editTrack, add:()=>addTrack(),
    busy, full:activeTracks.length===slots.length,
  }
  const narrationLabel = fr ? 'Voix off' : 'Voiceover'
  const animateLabel = fr ? 'Animer les calques' : 'Animate layers'
  const editNarration = () => {
    if(!rights.requireAccess('audio.voice'))return
    show('')
    selectSlot('voice')
    fromCursor(false)
    open('Audio','pm-audio-source')
  }
  const animateLayers = () => { show(''); open('Animate') }
  const design = () => { play(false); x.canvas() }
  const audioStatus = busy
    ? x.audioSync?.progress || (fr ? 'Chargement…' : 'Loading track…')
    : failure
      ? fr ? 'Vérifiez le stockage audio' : 'Check audio storage'
      : sound
        ? muted || gain === 0
          ? fr ? 'Piste muette' : slotName(slot) + ' muted'
          : loss ? loss.loss.toFixed(2)+(fr?' s coupées à la fin':' s cut from the end')
          : !sound.approved
            ? fr ? 'Autorisation requise' : 'Permission required'
            : sound.start >= duration
              ? fr ? 'Hors du montage' : 'Outside timeline'
              : fr ? 'Incluse dans le MP4' : 'Included in MP4'
        : voice ? (fr ? 'Importer un enregistrement' : 'Import a recording') :
          (fr ? 'Choisir un son' : 'Choose audio')
  const longer=useMemo(()=>cutsAudio.length?extendVideo(p,Math.max(...cutsAudio.map(t=>t.end)),rights.pages):null,
    [p,cutsAudio,rights.pages])
  const extendTrack=longer&&<button data-access="action.video.extend_video" type="button" onClick={()=>{play(false);show('');edit({pages:longer.pages})}}>
    {fr?'Prolonger la vidéo':'Extend video'} · {timer(longer.pages.reduce((v,g)=>v+g.duration,0))}
    {longer.pages.length>p.pages.length?' · +'+(longer.pages.length-p.pages.length)+(fr?' scènes vides':' blank scenes'):''}
  </button>
  function reviewTiming(){
    const fit=timingReview.length?fitAnimations(p):p
    const extended=timingReview.length?extendAnimations(p):p
    const apply=(project:typeof p)=>{show('');edit({pages:project.pages})}
    return <Popup title={fr?'Vérifier la durée':'Check timing'} close={()=>show('')}>
      <div className="pm-timing-review">
        {timingReview.length>0&&<>
          <b>{fr?'Animations incomplètes':'Unfinished animations'}</b>
          {timingReview.slice(0,5).map(t=><button type="button" key={t.pageId+t.layerId}
            onClick={()=>{show('');seek(starts[t.scene-1]);open('Animate','pm-animation-tracks')}}>
            {fr?'Scène ':'Scene '}{t.scene} · {t.name} · {t.reason==='cue'?(fr?'Repère absent':'Missing cue'):
              (fr?'Vérifier la durée':'Review timing')}</button>)}
          {timingReview.length>5&&<small>+{timingReview.length-5}</small>}
          {fit!==p&&<button type="button" data-access="motion.fit" onClick={()=>apply(fit)}>{fr?'Ajuster les animations':'Fit animation'}</button>}
          {extended!==p&&<button type="button" data-access="motion.extend" onClick={()=>apply(extended)}>{fr?'Prolonger la scène':'Extend scene'}</button>}
        </>}
        {cutsAudio.map(c=><button type="button" key={c.slot} onClick={()=>{show('');selectSlot(c.slot);open('Audio','pm-track-timing')}}>
          {slotName(c.slot)} · {c.loss.toFixed(2)}{fr?' s coupées · Modifier':' s cut from the end · Edit'}</button>)}
        {extendTrack}
        <button type="button" onClick={()=>{show('');toggle(requested.current,true)}}>
          {fr?'Garder la coupe et lire':'Keep cut and play'}</button>
      </div>
    </Popup>
  }
  const mixTiming = sound && [
    ['start', fr ? 'Départ' : 'Start at', Math.max(sound.start, tenths(duration - 0.1))],
    ['trimStart', fr ? 'Couper au début' : 'Trim from start', tenths(sound.buffer.duration - sound.trimEnd - 0.1)],
    ['trimEnd', fr ? 'Couper à la fin' : 'Trim from end', tenths(sound.buffer.duration - sound.trimStart - 0.1)],
    ['fadeIn', fr ? 'Fondu entrant' : 'Fade in', Math.max(sound.fadeIn, tenths(duration))],
    ['fadeOut', fr ? 'Fondu sortant' : 'Fade out', Math.max(sound.fadeOut, tenths(duration))],
  ] as const

  const clipSound = m.source && (
    <InspectorFold icon={Volume2} title={fr?'Son du clip':'Clip audio'} className="pm-clip-audio"
      summary={m.clipGain ? Math.round(m.clipGain*100)+'%' : fr?'Muet':'Muted'}>
      <div className="pm-source-sound">
        <button
          type="button"
          data-access="audio.clip" aria-pressed={!!m.clipGain}
          onClick={() => patch({ clipGain: m.clipGain ? 0 : 1 })}
        >
          {m.clipGain ? <Volume2 /> : <VolumeX />}
          {m.clipGain ? 'Mute clip sound' : 'Include clip sound'}
        </button>
        {m.clipGain ? (
          <Slider access="audio.volume"
            label="Clip volume"
            min={0}
            max={100}
            n={Math.round(m.clipGain * 100)}
            change={(v) => patch({ clipGain: v / 100 })}
            unit="%"
          />
        ) : (
          <small>Include only recordings you have permission to use.</small>
        )}
        {clipFailure && <small role="alert">{clipFailure}</small>}
      </div>
    </InspectorFold>
  )
  const newImageScene = (url: string) => {
    switchBin('Project')
    query('')
    placeMedia({ ...blankPage(pg.brand), picture: url, shade: 0 }, defaults)
  }
  const browseImages = (online: boolean) => {
    if (!useEmptyScene && p.pages.length >= rights.pages) return sceneLimit()
    play(false)
    if (online) x.onlineImage(newImageScene)
    else x.media(newImageScene)
  }
  useEffect(()=>{
    if(narrow==='full' && dialog==='Clip tools') show('')
  },[narrow,dialog])
  const templates=()=>{play(false);show('');x.openTool('Templates')}
  const actions: RailAction[] = [
    ...(narrow==='full'?[['Templates',LayoutTemplate,templates] as RailAction]:[]),
    ['Media', Images, () => browseImages(false), 'Media library'],
    ['Free images', Globe2, () => browseImages(true), 'Find free images'],
    [
      'Clips',
      Film,
      () => {
        play(false)
        expand(false)
        showOptions(false)
        show('Project media')
      },
      'Browse project media',
    ],
    ['Text', Type, () => emptyScene ? editHeading() : open('Text'), undefined, 'video.text'],
    ['Audio', AudioLines, audio, undefined, 'video.audio'],
    ['Effects', Spline, () => open('Motion'), undefined, 'motion.scene'],
    ['Split', Scissors, split, undefined, 'video.split'],
    [
      'Brand',
      SwatchBook,
      () => {
        play(false)
        x.openTool('Brand')
      },
    ],
    ...(narrow==='full' ? [] : [['More', Ellipsis, () => {
      play(false)
      show('Clip tools')
    }] as RailAction]),
  ]
  const rows = useRef<HTMLDivElement>(null)
  const [rowWidth, measure] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width))
    observer.observe(rows.current!)
    return () => observer.disconnect()
  }, [])
  const tick =
    [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((v) => v * rowWidth >= duration * 58) ?? duration
  // Follow the playhead during playback while leaving paused timelines free to pan.
  useEffect(() => {
    const el = timeline.current
    if (!playing || !el) return
    const visible=el.clientWidth-(el.querySelector('.pm-names')?.clientWidth??0)
    if(rowWidth<=visible)return
    const left = (rowWidth * time) / duration
    if (left < el.scrollLeft || left > el.scrollLeft + visible - 40) el.scrollLeft = left - 24
  }, [time, playing, rowWidth, duration])
  const keyNow = m.keys.findIndex((k) => Math.abs(k.time - offset) < 0.05)
  function keyFrame() {
    if (keyNow < 0 && m.keys.length >= 128) return notify('Remove a keyframe before adding another.')
    patch({
      keys:
        keyNow >= 0
          ? m.keys.filter((_, j) => j !== keyNow)
          : [...m.keys, { time: offset, scale: m.scale }].sort((a, b) => a.time - b.time),
    })
  }
  return (
    <div
      data-layout={x.sheetOpen ? 'sheet' : 'motion'}
      className={'pe-root pm-root sv-workspace sv-visual ' + (full ? 'pm-full' : '') + (panelOpen ? ' pm-sheet-open' : '')}
    >
      <EditorHead mediaBusy={busy}
        playhead={time}
        seekNote={seek}
        pauseNotes={() => play(false)}
        x={{
          ...x,
          sourcesChanged: () => {play(false);setMissing('');reloaded(n=>n+1)},
          canvas: design,
          exportDesign: () => {
            play(false)
            if (busy || anyFailure) {
              notify(anyFailure || 'Please wait while the soundtrack loads.')
              return
            }
            x.exportDesign()
          },
        }}
        preview={() => {
          if (full) {
            play(false)
            expand(false)
            return
          }
          if (missing === pg.id) {
            editCut('Cut')
            open('Video','pm-clip-actions')
            return
          }
          if(!rights.requireAccess('video.focus'))return
          expand(true)
          showOptions(false)
          if (!playing) toggle()
        }}
      />
      <input
        aria-label="Relink original video" data-access="video.relink"
        ref={linkInput}
        hidden
        type="file"
        accept="video/mp4,video/webm"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file && file.type.startsWith('video/')) void source(file, true)
        }}
      />
      <input
        aria-label="Import clip" data-access="video.import"
        ref={fileInput}
        hidden
        type="file"
        accept="video/mp4,video/webm,image/png,image/jpeg,image/webp,audio/*"
        onChange={(e) => {
          if (e.target.files?.[0]) {
            if (dialog === 'Project media') show('')
            void source(e.target.files[0])
          }
          e.target.value = ''
        }}
      />
      <input
        aria-label="Import audio file" data-access="audio.import"
        ref={audioInput}
        hidden
        type="file"
        accept="audio/*"
        onChange={(e) => {
          if (e.target.files?.[0]) void chooseAudio(e.target.files[0],slot)
          e.target.value = ''
        }}
      />

        <Rail
          fr={fr}
          searchResults={query=>{
            const words=plain(query.trim()).split(/\s+/)
            const results:RailAction[]=[]
            for(const [index,l] of stack(scenePage).entries()){
              if(l.hidden || l.locked || (l.kind==='brand' && scenePage.logo==='none'))continue
              const text=l.kind==='text'?content(scenePage,l,p.locale).trim():''
              if(l.kind==='text'&&!text&&!l.motion)continue
              const name=l.name||text.slice(0,40)||l.kind
              const terms=plain([name,l.folderName,text,l.kind].join(' '))
              if(!words.every(word=>terms.includes(word)))continue
              results.push([(fr?'Animer':'Animate')+' · '+(index+1)+' · '+name,Spline,()=>{
                chooseTarget(l.id)
                animateLayers()
                const clip=animationTimeline(scenePage,p).get(l.id)
                if(clip)seek(starts[i]+limit(clip.start/1000,0,(count-1)/fps))
              }, undefined, 'motion.enabled'])
            }
            return results
          }}
          extra={[
            ...(narrow==='full'?[]:[['Templates',LayoutTemplate,templates] as RailAction]),
            [newSceneLabel, Plus, newScene, undefined, 'video.new'],
            [animateLabel, Spline, animateLayers, undefined, 'motion.enabled'],
            [narrationLabel, Mic, editNarration, undefined, 'audio.voice'],
            [fr?'Sous-titres':'Captions', CaptionIcon, () => {
              if (!rights.requireAccess('video.captions')) return
              play(false); show('Timed captions')
            }, undefined, 'video.captions'],
            ['Import video', Upload, pickClip, undefined, 'video.import'],
            ['Safe area', ScanLine, () => guide(!safe), undefined, 'video.safe'],
            ['Resize', ScanLine, () => { play(false); x.openTool('Resize') }, 'Change platform and size'],
          ]}
          shortcuts={<RibbonGroup label={fr?'Séquences':'Footage'}>
            <Tool title={fr?'Ajouter une vidéo':'Import footage'} icon={Upload} access="video.import" run={pickClip}>{fr?'Importer':'Import clip'}</Tool>
            <Tool title={fr?'Parcourir les exemples':'Browse sample clips'} icon={Clapperboard} access="video.samples" run={showSamples}>{fr?'Exemples':'Samples'}</Tool>
            <Tool title={animateLabel} icon={Spline} active={tab==='Animate'} access="motion.enabled" run={animateLayers}>{fr?'Animer':'Animate'}</Tool>
            <Tool access="audio.voice" title={narrationLabel} icon={Mic} active={tab==='Audio' && voice}
              run={editNarration}>{narrationLabel}</Tool>
            <Tool access="video.captions" title={fr?'Modifier les sous-titres':'Edit captions'} icon={CaptionIcon} run={()=>{play(false);show('Timed captions')}}>{fr?'Sous-titres':'Captions'}</Tool>
          </RibbonGroup>}
          items={actions}
          active={tab === 'Motion' ? 'Effects' : tab === 'Audio' && voice ? '' : tab}
          help={() => show('Help & shortcuts')}
        />
      <div className="pe-work">
        <div className={'pm-bin' + (dialog === 'Project media' ? ' pm-library-open' : '')}>
          <div className="pe-row">
            {dialog === 'Project media' && (
              <Tool title="Close project media" icon={ChevronRight} run={() => show('')}>
                Done
              </Tool>
            )}
            {dialog !== 'Project media' && <b>Media</b>}
            <span />
            {rights.enabled('ai') && <Tool access="ai" title={fr?'Générer':'Generate'} icon={Component} active={bin==='Generate'} run={()=>{
              play(false)
              setGeneration('generate')
              switchBin('Generate')
            }}/>}
            <Tool title="Import" icon={Upload} kind="black" access="video.import" run={pickClip}>
              Import
            </Tool>
          </div>
          <div className="pm-tabs">
            {(bin==='Generate'?['Project','Stock','Generate']:['Project', 'Stock', 'Saved', 'Samples']).map((n) => (
              <Tool
                access={n==='Samples'?'video.samples':n==='Stock'?'assets.online':undefined}
                title={n === 'Samples' ? sampleTab : n}
                active={bin === n}
                key={n}
                run={() => {
                  if (n === 'Stock' || n === 'Saved') show('')
                  if (n === 'Stock') return browseImages(true)
                  if (n === 'Saved') {
                    play(false)
                    return x.media(newImageScene, 'Saved')
                  }
                  play(false)
                  switchBin(n)
                  query('')
                }}
              >
                {n === 'Samples' ? sampleTab : n}
              </Tool>
            ))}
          </div>
          {bin==='Generate'?<Generate fr={fr} mode={generation} change={setGeneration} insert={generated} scope="motion" initialKind="video"/>:<>
          {bin==='Project'?<>
            <ProjectOutline a={artwork} x={x} page={scenePage} change={changeArtwork}
              search={layerSearch} query={searchLayer} done={()=>{show('');open(tab==='Animate'?'Animate':'Object')}}
              sections={sections} select={n=>{ seek(starts[n]); show('') }} move={reorderScene}
              end={<button type="button" aria-label={newSceneLabel} title={newSceneLabel}
                disabled={p.pages.length>=rights.pages} data-access="video.new" onClick={newScene}><Plus/></button>}/>
          </>:<>
          <label className="pe-row">
            <Search />
            <input type="search" value={search} aria-label={fr ? 'Rechercher des exemples' : 'Search samples'}
              placeholder={fr ? 'Vidéos et images' : 'Search clips and images'} onChange={e=>query(e.target.value)} />
          </label>
          <SampleClips fr={fr} samples={samples} insert={async (file) => {
            if (!useEmptyScene && p.pages.length >= rights.pages) return sceneLimit()
            await source(file)
            switchBin('Project')
            query('')
            show('')
          }} />
          {!!stockMedia.length && <b>Images</b>}
          <div className="pm-assets">
            {!samples.length && !stockMedia.length && (
              <button className="pm-empty" onClick={() => query('')}>No matches · Clear search</button>
            )}
            {stockMedia.map((name) => (
                  <button
                    key={name} data-access={'photo.studio-'+name}
                    onClick={() =>
                      void fetch('/studio/' + name + '.jpg')
                        .then((r) => r.blob())
                        .then((b) => {
                          show('')
                          return source(new File([b], name + '.jpg', { type: 'image/jpeg' }))
                        })
                        .catch(() => notify('Cannot load image.'))
                    }
                  >
                    <div style={{ backgroundImage: 'url(/studio/' + name + '.jpg)' }} />
                    <span>
                      <Plus />
                      {name}
                    </span>
                  </button>
                ))}
          </div></>}
          <button data-access={activeTracks.length?'video.audio':'audio.add'} className="pm-audio" onClick={audio}>
            <AudioLines />
            <span>{activeTracks.length?(fr?'Pistes audio':'Audio tracks')+' · '+activeTracks.length:(fr?'Ajouter un son':'Add audio')}
              <small>{activeTracks.length?kinds.filter(type=>activeTracks.some(k=>audioKind(k)===type)).map(slotName).join(' · '):audioStatus}</small>
            </span>
            {activeTracks.length?<ChevronLeft/>:<Plus/>}
          </button>
          </>}
        </div>
        <Grip side="outline" fr={fr}/>
        <div className="pm-monitor">
          <div className="pe-tools">
            <FormatPicker
              p={p}
              choose={() => {
                play(false)
                x.openTool('Resize')
              }}
            />
            <span />
            <button type="button" className="pm-import-mobile" data-access="video.import" onClick={pickClip}>
              <Upload />
              Import video
            </button>
            <Tool access="video.safe" title="Safe area" active={safe} run={() => guide(!safe)} icon={ScanLine}>
              Safe area
            </Tool>
            <i className="pe-sep" />
            <select
              data-access="video.monitor" aria-label="Preview size"
              className="pm-fit"
              value={scale}
              onChange={(e) => setScale(+e.target.value)}
            >
              <option value="1">Fit</option>
              <option value="0.75">75%</option>
              <option value="0.5">50%</option>
            </select>
            <Tool
              access={full?undefined:'video.focus'} title={full ? 'Exit focus' : 'Focus preview'}
              run={() => {
                showOptions(false)
                expand(!full)
              }}
              icon={full ? Minimize : Maximize}
            />
          </div>
          {missing === pg.id && (
            <button className="pe-btn outline" data-access="video.relink" onClick={() => linkInput.current?.click()}>
              Original video missing · Relink video
            </button>
          )}
          <div className="pm-screen" ref={screen} onClick={() => panelOpen && showOptions(false)}>
            <div style={{ aspectRatio: w / h, width: previewWidth * (full ? 1 : scale) }}>
              <canvas ref={canvas} aria-label="Video preview" />
              {safe && <div />}
              {useEmptyScene && !playing && !full && !panelOpen && !track?.cues.length &&
                <section className="pm-start-scene" onClick={event=>event.stopPropagation()}>
                  <b>{fr ? 'Créer une scène' : 'Start a scene'}</b>
                  {draw&&<button type="button" data-access="video.draw" onClick={draw}><Spline/>{drawLabel}</button>}
                  <button type="button" data-access="video.text" onClick={editHeading}><Type/>{fr?'Écrire un titre':'Write a title'}</button>
                  <button type="button" data-access="video.import" onClick={pickClip}><Upload/>{fr?'Importer une photo ou vidéo':'Import photo or video'}</button>
                  <button type="button" onClick={design}><Component/>{fr?'Outils de création':'Open design tools'}</button>
                </section>}
            </div>
          </div>
        </div>

        <Grip side="inspector" fr={fr}/>
        <div className="pm-options" ref={options} key={tab} role="region" aria-label={fr?'Propriétés vidéo':'Video inspector'}>
          <div className="sv-property-caption"><Film/>{fr?'Inspecteur vidéo':'Video inspector'}<span>{w} × {h} px</span></div>
          <div className="pe-row">
            {pic(pg) && <img src={pic(pg)} alt="" />}
            <div>
              <b>{describe(pg, i)}</b>
              <small>
                {m.source ? (fr?'Vidéo':'Footage') : (fr?'Page animée':'Motion graphic')} · {pg.duration.toFixed(1)} s
              </small>
            </div>
            <span />
            <button type="button" className="pm-options-close" onClick={() => showOptions(false)}>
              Done
            </button>
            {artwork.item && <Tool title={fr?'Inspecter le calque':'Inspect layer'} icon={MousePointer2}
              active={tab==='Object'} run={()=>open('Object')}/>}
          </div>
          <div className="pm-tabs">
            {['Video', 'Text', 'Motion', 'Colour', 'Audio'].map((n) => (
              <Tool access={tabAccess(n)} title={n + ' settings'} key={n} active={tab === n || (tab==='Animate' && n==='Motion')} run={() => open(n)}>
                {n}
              </Tool>
            ))}
          </div>
          {(tab==='Motion'||tab==='Animate') && <div className="pm-segments pm-motion-mode">
            <Tool access="motion.scene" title={fr?'Animation de scène':'Scene motion'} active={tab==='Motion'}
              run={()=>open('Motion')}>{fr?'Scène':'Scene'}</Tool>
            <Tool access="motion.enabled" title={fr?'Animation de calque':'Layer animation'} active={tab==='Animate'}
              run={()=>open('Animate')}>{fr?'Calques':'Layers'}</Tool>
          </div>}
          {tab==='Animate' ? <ObjectTimeline key={pg.id} page={scenePage} project={p} selected={windowID}
            draw={draw} folderId={artwork.group?.layer.folderId}
            choose={chooseTarget} change={changeArtwork} time={offset*1000}
            editHeading={editHeading} design={design} playing={playing}
            preview={ms=>toggle(starts[i]+limit(ms/1000,0,(count-1)/fps))}
            seek={ms=>seek(starts[i]+limit(ms/1000,0,(count-1)/fps))} />
          : tab==='Object' ? <>
            {artwork.item && !artwork.group && !artwork.item.l.locked && !artwork.item.l.hidden &&
              <>
              <button className="pe-btn" data-access="motion.enabled" onClick={()=>open('Animate')}>
                <Spline/>{fr?'Animer le calque':'Animate layer'}
              </button>
              <button data-access="action.video.set_visibility_window" className="pe-btn" onClick={()=>{editCut('Layers');open('Video','pm-visibility')}}>
                <Film/>{fr?'Régler la visibilité':'Set visibility window'}
              </button></>}
            <Inspector a={artwork} x={x} change={changeArtwork} hide={()=>open('Video')} />
          </> : tab === 'Text' ? (
            <div className="pe-section pm-text pm-folds">
              <InspectorFold icon={CaptionIcon} title={fr?'Langue et sous-titres':'Language & captions'}
                summary={fr?'Français':'English'}>
                <div className="cc-language">
                  <select data-access="video.language" aria-label="Video language" value={p.locale} onChange={e=>edit({locale:e.target.value as 'en'|'fr'})}>
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                  </select>
                  <button data-access="video.captions" aria-label="Timed captions"  className="cc-entry" onClick={() => show('Timed captions')}>
                    <strong>CC</strong> Timed captions <span>{track?.cues.length || ''}</span>
                  </button>
                </div>
              </InspectorFold>
              <MotionText key={pg.id+p.locale} selected={windowID} select={chooseTarget} text={sceneText}
                insert={next=>artwork.insertLayers([next],fr?'Titre':'Title')} master={pg} format={p.format} page={scenePage} locale={p.locale}
                apply={(next,group) => updateScene(sharedPatch(pg,p.format,flowPatch(scenePage,next,p.format,p.locale)),group)} />
            </div>
          ) : tab === 'Motion' ? (
            <div className="pe-section pm-folds">
              <InspectorFold icon={Spline} title={fr?'Animation de marque':'Brand motion'}
                summary={fr ? {Still:'Fixe','Title fade':'Fondu','Line reveal':'Par ligne',Slide:'Glissement','Focus shift':'Mise au point',None:'Aucun',Fade:'Fondu',Rise:'Montée',Zoom:'Zoom'}[m.effect] : m.effect}>
                <BrandPresets
                  fr={p.locale === 'fr'}
                  timing={m}
                  title={
                    stack(pg).some((l) => l.field === 'title' && !l.hidden && l.opacity !== 0) &&
                    !!pageForSize(pg, p.format)[p.locale].title.trim()
                  }
                  change={(effect) => patch({ effect })}
                />
                <Tool
                  title={p.locale === 'fr' ? 'Réinitialiser l’animation' : 'Reset animation'}
                  icon={RotateCcw}
                  run={() =>
                    patch({
                      effect: defaults.effect,
                      phase: defaults.phase,
                      seconds: defaults.seconds,
                      ease: defaults.ease,
                      scale: defaults.scale,
                      keys: [],
                    })
                  }
                >{fr?'Réinitialiser l’animation':'Reset animation'}</Tool>
              </InspectorFold>
              {m.effect !== 'Still' && <>
                <InspectorFold icon={Timer} title={fr?'Durée de l’effet':'Effect timing'} summary={m.seconds+' s'}>
                  <div className="pm-segments">
                    {(['In', 'Out', 'Loop'] as const).map((n, i) => {
                      const label = p.locale === 'fr' ? ['Entrée', 'Sortie', 'Boucle'][i] : n
                      return (
                        <Tool
                          access={optionKey('motion.phase',n)} title={label}
                          key={n}
                          active={m.phase === n}
                          run={() => patch({ phase: n })}
                        >
                          {label}
                        </Tool>
                      )
                    })}
                  </div>
                  <Slider access="motion.seconds"
                    label={p.locale === 'fr' ? 'Durée' : 'Duration'}
                    min={0.1}
                    max={Math.min(3, pg.duration)}
                    step={0.1}
                    n={m.seconds}
                    change={(seconds) => patch({ seconds })}
                    unit=" s"
                  />
                  {!isPreset(m.effect) && (
                    <Slider access="motion.scale"
                      label={p.locale === 'fr' ? 'Échelle' : 'Scale'}
                      min={100}
                      max={130}
                      n={m.scale}
                      change={(scale) =>
                        patch({
                          scale,
                          ...(keyNow >= 0
                            ? { keys: m.keys.map((k, j) => (j === keyNow ? { ...k, scale } : k)) }
                            : {}),
                        })
                      }
                      unit="%"
                    />
                  )}
                </InspectorFold>
                <InspectorFold icon={Gauge} title={fr?'Courbe de progression':'Easing curve'}
                  summary={fr ? {Linear:'Linéaire','Ease in':'Accélération','Ease out':'Décélération','Ease in-out':'Accélération et freinage'}[m.ease] : m.ease}>
                  <div className="pe-row">
                    <svg viewBox="0 0 110 66" className="pm-curve">
                      <path d="M6 58 104 8M6 32H104M55 8V58" stroke="#505256" strokeDasharray="3 3" />
                      <path
                        d={
                          'M6 58' +
                          {
                            Linear: 'L104 8',
                            'Ease in': 'Q90 58 104 8',
                            'Ease out': 'Q20 8 104 8',
                            'Ease in-out': 'C47 58 63 8 104 8',
                          }[m.ease]
                        }
                        stroke="#166956"
                        fill="none"
                      />
                      <circle cx="6" cy="58" r="3" fill="#166956" />
                      <circle cx="104" cy="8" r="3" fill="#166956" />
                    </svg>
                    <select
                      aria-label={p.locale === 'fr' ? 'Progression' : 'Easing'}
                      value={m.ease}
                      onChange={(e) => patch({ ease: e.target.value as Motion['ease'] })}
                    >
                      {['Linear', 'Ease in', 'Ease out', 'Ease in-out'].map((k, i) => (
                        <option data-access={optionKey('motion.curve',k)} key={k} value={k}>
                          {p.locale === 'fr'
                            ? ['Linéaire', 'Accélération', 'Décélération', 'Accélération et freinage'][i]
                            : k}
                        </option>
                      ))}
                    </select>
                  </div>
                </InspectorFold>
              </>}
              {!isPreset(m.effect) && (
                <InspectorFold icon={DiamondPlus} title={fr?'Images clés':'Keyframes'} summary={m.keys.length}>
                  <div className="pe-row">
                    <Tool
                      title="Previous keyframe"
                      run={() =>
                        seek(starts[i] + (m.keys.filter((k) => k.time < offset - 0.05).at(-1)?.time || 0))
                      }
                      icon={ChevronLeft}
                    />
                    <Tool
                      access="motion.keyframe" title={keyNow >= 0 ? 'Remove keyframe' : 'Add keyframe'}
                      active={keyNow >= 0}
                      run={keyFrame}
                      icon={DiamondPlus}
                    />
                    <Tool
                      title="Next keyframe"
                      run={() =>
                        seek(starts[i] + (m.keys.find((k) => k.time > offset + 0.05)?.time ?? pg.duration))
                      }
                      icon={ChevronRight}
                    />
                  </div>
                </InspectorFold>
              )}
            </div>
          ) : tab === 'Colour' ? (
            <div className="pe-section pm-folds">
              <InspectorFold icon={SwatchBook} className="pm-adjust-colour" title={fr?'Réglages des couleurs':'Colour adjustments'}>
                {(['brightness', 'contrast', 'saturation'] as const).map((k) => (
                  <Slider access={"video."+k}
                    key={k}
                    label={k[0].toUpperCase() + k.slice(1)}
                    min={0}
                    max={200}
                    n={m[k]}
                    change={(v) => patch({ [k]: v })}
                    unit="%"
                  />
                ))}
                <button onClick={() => patch({ brightness: 100, contrast: 100, saturation: 100 })}>
                  Reset colours
                </button>
              </InspectorFold>
            </div>
          ) : tab === 'Audio' ? (
            <div className="pe-section pm-cuts pm-mixer pm-folds">
              <ProjectTracks {...trackControls} remove={key=>{play(false);confirmRemove(key)}}/>
              {!sound&&!failure&&!busy&&<div className="pm-audio-types" role="group" aria-label={fr?'Type de son':'Audio type'}>
                {kinds.map(key=><button key={key} type="button" data-access={'audio.'+key} aria-pressed={kind===key} data-kind={key}
                  disabled={!availableSlot(key)} onClick={()=>addTrack(key)}>
                  <AudioIcon slot={key}/>{slotName(key)}
                </button>)}
              </div>}
              {sound && <div className="pm-track-name">
                <b>{slotName(slot)} · {timer(sound.buffer.duration)}</b>
                <small role="status">{audioStatus}</small>
              </div>}
              {failure && <small role="alert">{failure}</small>}
              <InspectorFold className="pm-audio-source" icon={voice?Mic:kind==='effects'?AudioLines:Music2}
                title={fr?'Source audio':'Audio source'} summary={sound? sound.file.name:slotName(slot)}
                onToggle={e=>{
                  if(!e.currentTarget.open)e.currentTarget.querySelectorAll('audio').forEach(player=>player.pause())
                }}>
                {!sound&&time>0&&time<duration&&<label className="pm-at-cursor">
                  <input type="checkbox" data-access="audio.start" checked={atCursor} onChange={e=>fromCursor(e.target.checked)}/>
                  {fr?'Démarrer au curseur':'Start at playhead'} · {timer(time)}
                </label>}
                <AudioLibrary key={slot} slot={slot} busy={busy} sound={sound} choose={chooseAudio}
                  pick={()=>audioInput.current?.click()} stop={()=>play(false)} playing={playing} fr={fr}/>
                {sound && (builtinId(sound.file)?<small>{fr?'Enregistrement inclus dans Verso':'Recording included with Verso'}</small>:
                  <label className="pm-permission">
                    <input
                      type="checkbox"
                      checked={sound.approved}
                      onChange={(e) => mix({ approved: e.target.checked })}
                    />
                    {fr
                      ? 'Je possède cet enregistrement ou je suis autorisé à l’utiliser.'
                      : 'I own this recording or have permission to use it.'}
                  </label>)}
                <small>{x.signedIn&&x.projectSync?
                  (fr?'Pour ouvrir ce mixage sur un autre appareil, choisissez Synchroniser le projet → Fichiers vidéo et audio → Envoyer tout l’audio.':
                    'To open this mix on another device, choose Sync project → Video and audio files → Upload all audio.'):
                  (fr?'Les pistes sont conservées sur cet appareil. La sauvegarde portable inclut les originaux.':
                    'Tracks are saved on this device. Portable backups include the original recordings.')}</small>
              </InspectorFold>
              {sound && <>
                <InspectorFold icon={muted?VolumeX:Volume2} className="pm-audio-level"
                  title={fr?'Volume et lecture':'Volume & playback'}
                  summary={muted ? (fr?'Muet':'Muted') : Math.round(gain*100)+'%'}>
                  <Slider access="audio.gain"
                    label="Volume"
                    min={0}
                    max={100}
                    n={Math.round(gain * 100)}
                    change={(v) => mix({ gain: v / 100 })}
                    unit="%"
                  />
                  <button data-access="audio.mute" onClick={() => mix({ muted: !muted })}>
                    {muted
                      ? fr ? 'Réactiver le son' : 'Unmute track'
                      : fr ? 'Couper le son à l’aperçu et à l’export' : 'Mute for preview & export'}
                  </button>
                </InspectorFold>
                <InspectorFold icon={Timer} className="pm-track-timing" title={fr?'Durée de la piste':'Track timing'}
                  summary={loss?audioStatus:timer(sound.buffer.duration-sound.trimStart-sound.trimEnd)}>
                  {loss&&<div className="pm-cut-note" role="status">
                    <b>{Math.max(0,sound.buffer.duration-sound.trimStart-sound.trimEnd-loss.loss).toFixed(2)}
                      {fr?' s audibles':' s audible'}</b>
                    {extendTrack}
                    {sound.start<duration&&<button data-access="audio.trimend" type="button" onClick={()=>{
                      play(false);mix({trimEnd:sound.buffer.duration-sound.trimStart-(duration-sound.start)})
                    }}>{fr?'Raccourcir à la durée de la vidéo':voice?'Trim voice to video':kind==='effects'?'Trim effect to video':'Trim music to video'}</button>}
                  </div>}
                  {mixTiming?.map(([key, label, max]) => (
                    <Slider access={"audio."+key.toLowerCase()} key={key} label={label} n={sound[key]} min={0} max={Math.max(0, max)}
                      step={0.1} unit=" s" change={(value) => {
                        play(false)
                        mix({ [key]: value })
                      }}
                    />
                  ))}
                </InspectorFold>
              </>}
              {clipSound}
            </div>
          ) : (
            <div className="pe-section pm-cuts pm-folds">
              <div className="pm-step">
                <Tool access="video.step" title="Previous frame" icon={ChevronLeft} disabled={time <= 0} run={() => step(-1)} />
                <code>
                  {timer(offset)} · {Math.min(count, Math.floor(offset * fps + 1e-8) + 1)}f
                </code>
                <Tool
                  access="video.step" title="Next frame"
                  icon={ChevronRight}
                  disabled={time >= duration}
                  run={() => step(1)}
                />
              </div>
              {(m.source || timedLayers.length > 0) && (
                <div className="pm-segments">
                  {(m.source ? ['Cut', 'Crop', 'Layers'] : ['Cut', 'Layers']).map((part) => (
                    <Tool
                      key={part}
                      access={part==='Crop'?'video.crop':undefined}
                      title={part === 'Layers' ? 'Video layers' : part + ' video'}
                      active={cutTool === part}
                      run={() => editCut(part)}
                    >
                      {part}
                    </Tool>
                  ))}
                </div>
              )}
              {m.source && cutTool === 'Crop' ? (
                <InspectorFold icon={Crop} title={fr?'Cadrage':'Framing'} summary={Math.round(crop.zoom*100)+'%'}>
                  <Slider access="video.zoom"
                    label="Zoom"
                    min={100}
                    max={300}
                    n={Math.round(crop.zoom * 100)}
                    unit="%"
                    change={(v) => patch({ crop: { ...crop, zoom: v / 100 } })}
                  />
                  {(['x', 'y'] as const).map((axis) => (
                    <Slider access={"video."+axis}
                      key={axis}
                      label={axis === 'x' ? 'Horizontal' : 'Vertical'}
                      min={0}
                      max={100}
                      n={Math.round(crop[axis] * 100)}
                      unit="%"
                      change={(v) => patch({ crop: { ...crop, [axis]: v / 100 } })}
                    />
                  ))}
                  <div className="pm-action-pair">
                    <button data-access="video.crop" onClick={() => patch({ crop: undefined })}>Reset crop</button>
                    <button data-access="video.cover" onClick={captureCover}>Set cover</button>
                  </div>
                  <small>
                    Zoom in to move the frame in both directions. Set cover saves this view for the canvas
                    and timeline.
                  </small>
                </InspectorFold>
              ) : (m.source || layer) && cutTool === 'Layers' ? (
                <>
                  <label className="pm-choice">
                    {p.locale === 'fr' ? 'Visibilité des calques' : 'Artwork visibility'}
                    <select value={layer?.id ?? ''} onChange={(e) => chooseTarget(e.target.value)}>
                      {m.source && <option value="">{p.locale === 'fr' ? 'Tous les calques' : 'All layers'}</option>}
                      {timedLayers.map((l, n) => (
                        <option value={l.id} key={l.id}>
                          {n + 1} · {l.name || (l.kind === 'text' && content(pageForSize(pg,p.format), l, p.locale).slice(0, 32)) || l.kind}
                        </option>
                      ))}
                    </select>
                  </label>
                  {layer && <button className="pe-btn" data-access="motion.enabled" onClick={()=>{chooseTarget(layer.id);open('Animate')}}>
                    <Spline/>{fr?'Animer le calque':'Animate layer'}
                  </button>}
                  <InspectorFold icon={Clock3} className="pm-visibility"
                    title={fr?'Plage de visibilité':'Visibility window'}
                    summary={overlay.start.toFixed(1)+' – '+overlay.end.toFixed(1)+' s'}>
                    <Slider access="motion.visible"
                      label={p.locale === 'fr' ? 'Début' : 'Show at'}
                      min={0}
                      max={overlay.end}
                      step={0.1}
                      n={Number(overlay.start.toFixed(2))}
                      unit=" s"
                      change={(start) => {
                        visibility({ ...overlay, start })
                        T(starts[i] + start)
                      }}
                    />
                    <Slider access="motion.until"
                      label={p.locale === 'fr' ? 'Fin' : 'Hide at'}
                      min={overlay.start}
                      max={pg.duration}
                      step={0.1}
                      n={Number(overlay.end.toFixed(2))}
                      unit=" s"
                      change={(end) => {
                        visibility({ ...overlay, end })
                        T(starts[i] + end)
                      }}
                    />
                    <small>
                      {overlay.start === overlay.end
                        ? p.locale === 'fr'
                          ? 'Sélection masquée pendant toute la scène.'
                          : 'Selection hidden for this scene.'
                        : layer
                          ? p.locale === 'fr'
                            ? 'La durée du calque s’adapte à celle de la scène.'
                            : 'Layer timing scales with the scene.'
                          : p.locale === 'fr'
                            ? 'Cette plage limite la visibilité de tous les calques.'
                            : 'This range limits visibility for all layers on the clip.'}
                    </small>
                    {layer && m.overlay && (
                      <small>
                        {p.locale === 'fr' ? 'Tous les calques' : 'All layers'} · {timer(m.overlay.start)} – {timer(m.overlay.end)}
                      </small>
                    )}
                    <button onClick={() => visibility()}>
                      {layer
                        ? p.locale === 'fr' ? 'Réinitialiser la durée du calque' : 'Reset layer timing'
                        : p.locale === 'fr' ? 'Afficher sur tout le clip' : 'Show for whole clip'}
                    </button>
                  </InspectorFold>
                  <Tool access="video.text" title="Edit text" icon={Type} run={editHeading}>
                    Edit text
                  </Tool>
                </>
              ) : (
                <>
                  <InspectorFold icon={Timer} title={fr?'Durée du clip':'Clip timing'}
                    summary={pg.duration.toFixed(1)+' s'}>
                    {m.source && (
                      <>
                        <small>
                          Source {timer(m.start)} – {timer(m.start + pg.duration * m.speed)} of{' '}
                          {timer(m.source.seconds)}
                        </small>
                        <Slider access="video.trim"
                          label="Trim start"
                          min={0}
                          max={tenths(m.source.seconds - m.speed)}
                          n={Number(m.start.toFixed(3))}
                          step={0.1}
                          unit=" s"
                          change={(start) => cut({ start })}
                        />
                      </>
                    )}
                    <Slider access="video.length"
                      label="Clip length"
                      n={pg.duration}
                      min={1}
                      max={available(m)}
                      step={m.source ? 0.1 : 1}
                      change={(duration) => cut({ duration })}
                      unit=" s"
                    />
                    {m.source && (
                      <Slider access="video.speed"
                        label="Speed"
                        min={0.25}
                        max={Math.min(3, Math.floor((m.source.seconds - m.start + 1e-6) * 4) / 4)}
                        step={0.25}
                        n={m.speed}
                        change={(speed) => cut({ speed })}
                        unit="×"
                      />
                    )}
                    {i > 0 && (
                      <Slider access="video.dissolve"
                        label="Dissolve"
                        min={0}
                        max={1}
                        step={0.1}
                        unit=" s"
                        n={m.dissolve ?? 0}
                        change={(dissolve) => {
                          play(false)
                          patch({ dissolve })
                          T(starts[i] + dissolve / 2)
                        }}
                      />
                    )}
                  </InspectorFold>
                  <InspectorFold icon={Film} title={fr?'Cadence et aperçu':'Frame rate & preview'}
                    summary={fps+(fr?' i/s':' fps')}>
                    <label className="pm-choice">
                      {p.locale === 'fr' ? 'Cadence de la scène' : 'Scene frame rate'}
                      <select
                        value={fps}
                        onChange={(e) => {
                          const rate = frameRates.find((n) => n === Number(e.target.value))
                          if (!rate) return
                          play(false)
                          patch({ fps: rate })
                        }}
                      >
                        {frameRates.map((rate) => <option data-access={'video.fps.'+rate} key={rate} value={rate}>{rate} fps</option>)}
                      </select>
                    </label>
                    {m.source && (
                      <label className="pm-choice">
                        {p.locale === 'fr' ? 'Qualité de l’aperçu' : 'Preview quality'}
                        <select
                          aria-label={p.locale === 'fr' ? 'Qualité de l’aperçu' : 'Preview quality'}
                          value={preview.enabled ? 'auto' : 'original'}
                          onChange={(e) => preview.enable(e.target.value === 'auto')}
                          title={
                            p.locale === 'fr'
                              ? 'Export depuis la vidéo originale'
                              : 'Exports use the original video'
                          }
                        >
                          <option data-access="video.quality.auto" value="auto">
                            Auto ·{' '}
                            {preview.video
                              ? preview.video.videoWidth + ' × ' + preview.video.videoHeight
                              : preview.preparing
                                ? p.locale === 'fr' ? 'Préparation…' : 'Preparing…'
                                : 'Original'}
                          </option>
                          <option data-access="video.quality.original" value="original">
                            {p.locale === 'fr' ? 'Vidéo originale' : 'Original video'}
                          </option>
                        </select>
                      </label>
                    )}
                  </InspectorFold>
                  <InspectorFold icon={Scissors} className="pm-clip-actions" title={fr?'Actions du clip':'Clip actions'}>
                    <div className="pm-action-pair">
                      <Tool access="video.reorder" title="Move clip earlier" disabled={!i} icon={ChevronLeft} run={() => move(-1)}>
                        Earlier
                      </Tool>
                      <Tool access="video.reorder" title="Move clip later" disabled={i + 1 === p.pages.length} run={() => move(1)}>
                        Later <ChevronRight />
                      </Tool>
                    </div>
                    <Tool title="Split at playhead" icon={Scissors} access="video.split" run={split}>
                      Split at playhead
                    </Tool>
                    {m.source && <button data-access="video.relink" onClick={() => linkInput.current?.click()}>Relink video</button>}
                    <small>
                      {fr?'Utilisez une sauvegarde portable pour transférer les clips, la musique et la voix.':'Use a portable backup to move your clips, music and voiceover to another device.'}
                    </small>
                  </InspectorFold>
                  {clipSound}
                  <Tool access="video.text" title="Edit text" icon={Type} run={editHeading}>
                    Edit text
                  </Tool>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="pm-timeline">
        {!full&&<TimelineGrip fr={fr} tracks={activeTracks.length}/>}
        <div className={'pm-controls' + (timelineTools ? ' pm-adjusting' : '')}>
          <div className="pe-row">
            <Tool
              title="Split clip" kind="pm-split-clip"
              icon={Scissors}
              access="video.split" run={split}
              disabled={p.pages.length >= rights.pages}
            >
              <span>Split</span>
            </Tool>
            <Tool access="video.duplicate" title="Duplicate clip" icon={CopyPlus} run={() => insert(clonePage(pg), m)}>
              <span>Duplicate</span>
            </Tool>
            <Tool access="video.delete" title="Delete clip" icon={Trash2} run={remove} disabled={p.pages.length === 1}>
              <span>Delete</span>
            </Tool>
            <Tool title={newSceneLabel} kind="pm-new-scene" icon={Plus} access="video.new" run={newScene} disabled={p.pages.length>=rights.pages}>
              <span>{newSceneLabel}</span>
            </Tool>
            <Tool title={fr?'Importer un clip':'Import clip'} kind="pm-import-clip" icon={Upload} access="video.import" run={pickClip}>
              <span>{fr?'Importer un clip':'Import clip'}</span>
            </Tool>
          </div>
          <div className="pe-row">
            <Tool title="Previous clip" icon={SkipBack} run={() => seek(starts[Math.max(i - 1, 0)])} />
            <Tool
              title={playing?'Pause':busy?(fr?'Chargement du son…':'Loading audio…'):'Play'}
              disabled={!playing&&busy}
              icon={playing ? Pause : Play}
              kind="black"
              run={()=>toggle()}
            />
            <Tool title="Next clip" icon={SkipForward} run={() => seek(starts[i + 1] ?? duration)} />
            <i className="pe-sep" />
            <code>
              {timer(time)} <small>/ {timer(duration)}</small>
            </code>
          </div>
          <div className="pe-row">
            <Tool access="video.repeat" title="Repeat" icon={Repeat2} active={repeat} run={() => loop(!repeat)} />
            <Tool access="video.timeline" title="Zoom out" icon={Minus} run={() => Z(Math.max(1, zoom - 0.25))} />
            <input
              type="range"
              data-access="video.timeline" aria-label="Timeline zoom"
              value={zoom}
              min={1}
              step={0.25}
              max={5}
              onChange={(e) => Z(+e.target.value)}
            />
            <Tool access="video.timeline" title="Zoom in" icon={Plus} run={() => Z(Math.min(5, zoom + 0.25))} />
            <Tool
              access="video.timeline" title="Fit timeline"
              icon={Fullscreen}
              run={() => {
                Z(1)
                timeline.current?.scrollTo(0, 0)
              }}
            />
          </div>
          <Tool
            title="Timeline controls"
            kind="pm-adjust"
            icon={Ellipsis}
            active={timelineTools}
            run={() => showTimelineTools(!timelineTools)}
          />
        </div>
        <div className="pm-tracks">
          <div className="pm-scroll" ref={timeline}>
            <TrackNames {...trackControls}
              mute={key=>mix({muted:!tracks[key]?.muted},key)}/>
            <div
              className="pm-rows"
              ref={rows}
              style={{ '--timeline-zoom':zoom, '--scene-count': p.pages.length } as React.CSSProperties}
            >
              <div
                className="pm-ruler"
                style={{ backgroundSize: ((tick / duration) * 100) / 5 + '% 5px' }}
                tabIndex={0}
                role="slider"
                aria-label="Timeline playhead"
                aria-valuemin={0}
                aria-valuemax={timelineClock.frames}
                aria-valuenow={timelineClock.indexAt(time)}
                aria-valuetext={timer(time) + ' of ' + timer(duration)}
                onKeyDown={(e) => {
                  const deltas: Record<string, number> = {
                    ArrowLeft: -1,
                    ArrowDown: -1,
                    ArrowRight: 1,
                    ArrowUp: 1,

                  }
                  if (e.key === 'Home') seek(0)
                  else if (e.key === 'End') seek(duration)
                  else if (e.key === 'PageDown' || e.key === 'PageUp') exactFrame(time + (e.key === 'PageUp' ? 1 : -1))
                  else if (Object.hasOwn(deltas, e.key)) step(deltas[e.key])
                  else return
                  e.preventDefault()
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  const r = e.currentTarget.getBoundingClientRect()
                  exactFrame(((e.clientX - r.x) / r.width) * duration)
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) {
                    const r = e.currentTarget.getBoundingClientRect()
                    exactFrame(((e.clientX - r.x) / r.width) * duration)
                  }
                }}
              >
                {Array.from({ length: Math.floor(duration / tick) + 1 }, (_, j) => (
                  <small style={{ left: ((j * tick) / duration) * 100 + '%' }} key={j}>
                    {timer(j * tick).split('.')[0]}
                  </small>
                ))}
              </div>
              <div className="pm-line">
                {p.pages.map((g, n) => (
                  <button
                    className="pm-clip"
                    title={describe(g,n)+' · '+(title(g)||'')+' · '+(fr?'Double-cliquer pour modifier le titre':'Double-click to edit title')}
                    onDoubleClick={editHeading}
                    key={g.id}
                    aria-pressed={n === i}
                    style={{
                      width: (100 * g.duration) / duration + '%',
                    }}
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      const cut = cuts[n]
                      const local = e.detail ? Math.round((e.clientX - r.x) / r.width * g.duration * cut.fps) : 0
                      seek(timelineClock.timeAt(cut.first + limit(local, 0, cut.count-1)))
                    }}
                  >
                    <Preview p={g} format={p.format} lang={p.locale} scale={0.08} />
                    {g.timing?.clipGain ? <Volume2 /> : null}
                    <span className="pm-scene-info">
                      <b className="pm-scene-title">{title(g)||(fr?'Sans titre':'No title')}</b>
                      <small>{String(n+1).padStart(2,'0')} · {g.duration} s</small>
                    </span>
                  </button>
                ))}
              </div>
              <TrackLanes {...trackControls} show={tab==='Audio'} duration={duration}/>
              <div className="pm-head" style={{ left: (time / duration) * 100 + '%' }} />
            </div>
          </div>
        </div>
      </div>
      {deleting&&<Popup title={fr?'Retirer la piste ?':'Remove track?'} close={()=>confirmRemove(undefined)}>
        <div className="pm-remove-audio">
          <b>{slotName(deleting)} · {tracks[deleting]?.file.name}</b>
          <p>{fr?'Retirer cette piste du projet ? Les autres pistes et les sons de la bibliothèque seront conservés.':
            'Remove this track from the project? Other tracks and library recordings will stay available.'}</p>
          <div>
            <button type="button" disabled={busy} onClick={()=>confirmRemove(undefined)}>{fr?'Annuler':'Cancel'}</button>
            <button type="button" data-access="audio.remove" disabled={busy} onClick={()=>void removeAudio(deleting)}>
              <Trash2/>{fr?'Retirer la piste':'Remove track'}
            </button>
          </div>
        </div>
      </Popup>}
      {dialog==='Timing'?reviewTiming():dialog==='Illustrations'&&draw?(
        <Popup title={drawLabel} close={()=>show('')}>
          <div className="pm-draw-gallery">
            <Elements drawable page={scenePage} format={p.format} fr={fr} disabled={false}
              insert={(layers,label)=>{
                if(!rights.requireAccess('video.draw')||!rights.requireAccess('tool.graphics'))return
                const group='drawing-preview'
                const parts=layers.map(l=>({...l,folderId:group}))
                const sequence=layers.length>1?drawGroup({...scenePage,layers:parts},group,p.locale):undefined
                if(layers.length>1&&!sequence)return notify(fr?'Prolongez la scène pour dessiner ce groupe.':'Extend the scene to draw this group.')
                const items=layers.map((l,j)=>({...l,motion:sequence?.[j].motion??startDrawing(l,scenePage)}))
                if(layers.length>1&&!rights.requireAccess('motion.group'))return
                if(!items.every(l=>getMotionAccess(l).every(key=>rights.requireAccess(key))))return
                if(!artwork.insertLayers(items,label))return
                const last=items.at(-1)!.motion
                const complete=((last.startTime??0)+(last.drawDuration??1200)+350)/1000
                show('')
                open('Animate')
                seek(starts[i]+Math.min(complete,(count-1)/fps))
                drawingPreview.current={scene:pg.id,at:starts[i]+(items[0].motion.startTime??0)/1000}
              }}/>
          </div>
        </Popup>
      ):dialog === 'Timed captions' && rights.enabled('video.captions') ? (
        <CaptionEditor total={duration} width={w} height={h} track={track} language={p.locale}
          close={() => show('')} save={captions => { if(!rights.requireAccess('video.captions'))return; edit(p.locale==='fr'?{ captionsFr:captions }:{ captions }); show('') }} />
      ) : (
        dialog &&
        dialog !== 'Project media' && (
          <Popup title={dialog} close={() => show('')}>
            {dialog === 'Help & shortcuts' ? (
              <>
                <b>{fr?'Première animation':'Your first animation'}</b>
                <p>{fr?'Créez une scène. Choisissez Dessiner une illustration et recherchez « lune ». Choisissez le dessin, puis lancez la lecture.':'Choose New scene, then Draw an illustration. Search for “moon”, choose the drawing and press Play.'}</p>
                <p>{fr?'Sélectionnez un calque et choisissez Animer pour régler la main et la durée. Pour plusieurs calques, choisissez le groupe entier.':'Select a layer and choose Animate to change the hand or timing. Select a group to draw its parts in sequence.'}</p>
                <p>{fr?'Choisissez Ajouter un son pour la musique, les voix off ou les effets sonores. Sélectionnez une piste pour la modifier ou utilisez sa corbeille pour la retirer. Une sauvegarde portable inclut les originaux.':'Choose Add audio for music, voiceover or sound effects. Select a waveform to edit that track. Use the bin beside its name to remove it. A portable backup keeps the original recordings.'}</p>
                <details>
                  <summary>{fr?'Raccourcis de montage':'Editing shortcuts'}</summary>
                  <p>{fr?'Double-cliquez sur une scène pour modifier son titre. Espace lance ou arrête la lecture. Sur la règle, utilisez les flèches pour passer d’une image à l’autre, ou Page haut et Page bas pour avancer par seconde.':'Double-click a scene to edit its title. Space plays or pauses. On the ruler, arrow keys move by one frame and Page Up or Page Down by one second. Use the diamond to set a zoom keyframe.'}</p>
                </details>
              </>
            ) : (
              <>
                <button type="button" data-access="video.new" onClick={newScene}><Plus/>{newSceneLabel}</button>
                <button type="button" onClick={templates}><LayoutTemplate/>{fr?'Modèles':'Templates'}</button>
                <button type="button" data-access="motion.enabled" onClick={animateLayers}><Spline/>{animateLabel}</button>
                <button type="button" data-access="audio.voice" onClick={editNarration}><Mic/>{narrationLabel}</button>
                <button type="button" data-access="video.samples" onClick={showSamples}>
                  <Clapperboard /> {fr ? 'Exemples vidéo' : 'Sample clips'}
                </button>
                <button data-access="video.colour" onClick={()=>{show('');open('Colour','pm-adjust-colour')}}>{fr?'Ajuster la couleur':'Adjust colour'}</button>
                <button data-access="video.captions" onClick={()=>show('Timed captions')}>
                  {fr?'Modifier les sous-titres':'Edit captions'}
                </button>
                {narrow!=='landscape' && <button onClick={()=>show('Help & shortcuts')}>
                  {fr?'Aide et raccourcis':'Help & shortcuts'}
                </button>}
              </>
            )}
          </Popup>
        )
      )}
    </div>
  )
}
