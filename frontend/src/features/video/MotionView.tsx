import { Group as RibbonGroup } from '../../editor/Workflow'
import { Captions as CaptionIcon } from 'lucide-react'
import { features } from '../release'
import { Generate, type Mode } from '../ai/Generate'
import { credited } from '../../pro/recordingProject'
import type { Creation } from '../ai/generation'
import { isPreset } from '../../brandMotion'
import { BrandPresets } from '../../pro/BrandPresets'
import { pageForSize, sharedPatch } from '../../copyVariants'
import {usePolicy} from '../../Policy'
import { StepControl } from '../../pro/StepControl'
import { CaptionEditor } from '../../pro/CaptionEditor'
import { FormatPicker } from '../../pro/PlatformPicker'

import { useLocalFaces } from '../../fonts/FontPicker'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AudioLines,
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
  Minus,
  MousePointer2,
  Music2,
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
import type { EditorProps } from '../../pro/types'
import { useCanvas } from '../../Canvas'
import { targetOf } from '../../placement'
import { LayerTree } from '../../editor/LayerOutline'
import { Grip, PageOutline, reorder, useEditorTarget } from '../../editor/SidePanels'
import { LayerFolderEditor } from '../../pro/LayerPanel'
import { Inspector, EditorHead, Popup, Rail, Tool, limit, type RailAction } from '../../pro/CanvasView'
import { clonePage, blankPage, id, formatInfo, type Page } from '../../model'
import { content, stack, update } from '../../layers'
import { photo } from '../../render'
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
import { available, cutLayers, frameClock, frameRates, splitTiming, tenths, trim } from '../../timing'
import './motion.css'
import { useClipPreview } from './useClipPreview'
import { releaseVideo } from './clipPreview'
import { useMotionAudio } from './useMotionAudio'
import { shoreline } from './motionAudio'
import { slots, level, trackSegment } from './audioMix'
import './motionAudio.css'
import '../../pro/responsiveEditor.css'
import './motionCuts.css'
import { SampleClips, matchingClips } from './SampleClips'
import { MotionText, sceneTitle } from './MotionText'
import { Preview } from '../../Preview'
import './motionStudio.css'

const builtIns = ['hero', 'veil', 'arch', 'petal', 'audio', 'run']
const timer = (t: number) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + (t % 60).toFixed(2).padStart(5, '0')
const pic = (g: Page) => stack(g).find((l) => l.kind === 'image')?.photo || g.picture || g.background?.src
const describe = (g: Page, n: number) =>
  String(n + 1).padStart(2, '0') +
  ' • ' +
  (g.edition === 'film' ? ['Coast', 'Silk', 'Terrace'][n] || 'Scene' : g.background?.name || 'Scene')
function Slider({
  label,
  n,
  min,
  max,
  step = 1,
  change,
  unit = '',
}: {
  label: string
  n: number
  min: number
  max: number
  step?: number
  change: (v: number) => void
  unit?: string
}) {
  return (
    <div className="pm-slider">
      <span>{label}</span>
      <StepControl name={label} min={min} max={max} value={n} step={step} change={change}>
      <input
        type="range"
        aria-label={label}
        value={n}
        min={min}
        max={max}
        step={step}
        onChange={(e) => change(+e.target.value)}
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
  return features.video ? <VideoStudio {...x} /> : null
}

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
  function open(label: string) {
    if(label==='Audio'&&!rights.enabled('video.audio'))return notify('Audio · '+rights.unlock('video.audio'))
    play(false)
    showTimelineTools(false)
    setTab(label)
    if (window.matchMedia('(max-width:810px), (max-width:1100px) and (max-height:530px)').matches) {
      expand(false)
      showOptions(true)
    }
  }
  useEffect(() => {
    if (dialog || x.sheetOpen) play(false)
  }, [dialog, x.sheetOpen])
  const [cutTool, editCut] = useState('Cut')
  const [layerSearch, searchLayer] = useState('')
  const scenePage = useMemo(() => pageForSize(pg,p.format), [pg,p.format])
  function changeArtwork(next:Partial<Page>, record=true, group?:symbol) {
    play(false)
    const patch=sharedPatch(pg,p.format,next)
    edit({pages:p.pages.map((g,n)=>n===i?{...g,...patch}:g)},record,group)
  }
  const artwork=useCanvas({p:scenePage,lang:p.locale,format:p.format,platform:targetOf(p),
    change:changeArtwork, cancelEdit:x.cancelEdit||x.undo, closePanel:()=>showOptions(false),
    notify, inactive:true})
  useEditorTarget(x,scenePage,artwork)
  const windowID=artwork.group?'':artwork.selection
  function chooseTarget(id:string) {
    play(false)
    if(id) artwork.selectMember(id)
    else artwork.reset()
  }
  function editHeading() {
    const layers=stack(scenePage).filter(l=>l.kind==='text'&&!l.hidden)
    const title=layers.find(l=>l.field==='title' && content(scenePage,l,p.locale).trim()) ??
      layers.find(l=>content(scenePage,l,p.locale).trim()) ?? layers[0]
    if(title) chooseTarget(title.id)
    open('Text')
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
  const [missing, setMissing] = useState('')
  const [revision, reloaded] = useState(0)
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
  const soundtrack = useMotionAudio(p.id, notify, p.pages, revision)
  const { sound, tracks, slot, selectSlot, busy, mix, choose, failure, anyFailure, clipFailure } = soundtrack
  const fr = p.locale === 'fr'
  const slotName = (name: typeof slot) =>
    name === 'voice' ? (fr ? 'Voix' : 'Voice') : fr ? 'Bande-son' : 'Soundtrack'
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
    play(false)
    fileInput.current?.click()
  }
  const faces = useLocalFaces()
  const engine = useMemo(() => renderer(), [p.id, revision, faces])
  useEffect(() => () => engine.dispose(), [engine])
  const timelineClock = useMemo(() => frameClock(p.pages), [p.pages])
  const { duration, cuts } = timelineClock
  const starts = cuts.map((cut) => cut.start)
  const { fps, count } = cuts[i]
  const wave = useMemo(() => {
    if (!sound) return []
    const cut = trackSegment(sound, duration)
    if (!cut) return []
    const data = sound.buffer.getChannelData(0)
    const rate = sound.buffer.sampleRate
    return Array.from({ length: 400 }, (_, j) => {
      let peak = 0
      const begin = Math.max(cut.at, (j * duration) / 400)
      const end = Math.min(cut.end, ((j + 1) * duration) / 400)
      for (let t = begin; t < end; t += 12 / rate) {
        const sample = data[Math.floor((cut.source + t - cut.at) * rate)] ?? 0
        peak = Math.max(peak, Math.abs(sample) * level(cut, t))
      }
      return peak
    })
  }, [sound?.buffer, sound?.start, sound?.trimStart, sound?.trimEnd, sound?.fadeIn, sound?.fadeOut, duration])
  const [time, T] = useState(starts[i])
  const offset = limit(time - starts[i], 0, pg.duration)
  const current = useRef(time)
  const selected = useRef(i)
  selected.current = i
  current.current = time
  function seek(to: number, manual = true) {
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
  const step = (by: number) => seek(timelineClock.timeAt(timelineClock.indexAt(time) + by))
  function reorderScene(from:number,to:number) {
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
    let frame = 0,
      last = performance.now()
    function animate(now: number) {
      const t = clock.current?.() ?? current.current + (now - last) / 1000
      last = now
      if (t >= duration) {
        if (!repeat) {
          seek(duration)
          return
        }
        clock.current = soundtrack.start(0)
        seek(0, false)
      } else seek(t, false)
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [playing, repeat, duration, sound?.buffer])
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
  function toggle() {
    if (playing) {
      exactFrame(current.current)
      return
    }
    if (missing === pg.id) {
      open('Video')
      return notify('Relink this video to play it on this device.')
    }
    if (clipFailure) {
      open('Audio')
      return notify(clipFailure)
    }
    if (busy) return notify('Please wait for the audio track to load.')
    if (time >= duration) seek(0)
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
        e.target.closest('input,button,textarea,select,dialog')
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
  function split() {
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
      { ...clonePage(pg), ...right, layers: cutLayers(pg.layers, fraction, 1) },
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
      if(!rights.enabled('video.audio'))throw Error('Audio · '+rights.unlock('video.audio'))
      const target=c.engine.kind==='voice'?'voice':'soundtrack'
      if(tracks[target])throw Error(fr?'Retirez la piste actuelle avant de la remplacer.':'Remove the existing track before replacing it.')
      if(!await choose(c.file,target))throw Error(fr?'Ce son est indisponible.':'Cannot add this track.')
      if(c.credit)edit({pages:p.pages.map((g,n)=>n===i?credited(g,c.credit):g)})
      open('Audio')
    }else{
      if(p.pages.length>=rights.pages)throw Error(fr?'Limite de scènes atteinte.':'Scene limit reached.')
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
        if(!rights.enabled('video.audio'))return notify('Audio · '+rights.unlock('video.audio'))
        play(false)
        await choose(file)
        open('Audio')
        return
      }
      // Avoid orphaning an original in local storage when insertion is unavailable.
      if (!relink && p.pages.length >= rights.pages) return sceneLimit()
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
          releaseVideo(el)
        }
      } else g.picture = await photo(file)
      g.shade = 0
      insert(creation?credited(g,creation.credit):g, opts)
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
    play(false)
    expand(false)
    showOptions(false)
    query('')
    switchBin('Samples')
    show('Project media')
  }
  const audio = () => {
    play(false)
    open('Audio')
    if (!sound && rights.enabled('video.audio')) show('Choose audio')
  }
  const addSurf = () => {
    if(!rights.enabled('video.audio'))return notify('Audio · '+rights.unlock('video.audio'))
    play(false)
    show('')
    open('Audio')
    void choose(shoreline())
  }
  const audioActions = (
    <>
      <button
        disabled={busy}
        onClick={() => {
          play(false)
          show('')
          audioInput.current?.click()
        }}
      >
        <Upload />
        {fr ? 'Importer un son' : 'Import audio'}
      </button>
      <button disabled={busy} onClick={addSurf}>
        <AudioLines />
        {fr ? 'Ambiance marine' : 'Shoreline ambience'}
      </button>
    </>
  )
  const audioStatus = busy
    ? fr ? 'Chargement…' : 'Loading track…'
    : failure
      ? fr ? 'Vérifiez le stockage audio' : 'Check audio storage'
      : sound
        ? muted || gain === 0
          ? fr ? 'Piste muette' : 'Soundtrack muted'
          : !sound.approved
            ? fr ? 'Autorisation requise' : 'Permission required'
            : sound.start >= duration
              ? fr ? 'Hors du montage' : 'Outside timeline'
              : fr ? 'Incluse dans le MP4' : 'Included in MP4'
        : fr ? 'Ajoutez une piste' : 'Import or add ocean ambience'
  const mixTiming = sound && [
    ['start', fr ? 'Départ' : 'Start at', Math.max(sound.start, tenths(duration - 0.1))],
    ['trimStart', fr ? 'Couper au début' : 'Trim from start', tenths(sound.buffer.duration - sound.trimEnd - 0.1)],
    ['trimEnd', fr ? 'Couper à la fin' : 'Trim from end', tenths(sound.buffer.duration - sound.trimStart - 0.1)],
    ['fadeIn', fr ? 'Fondu entrant' : 'Fade in', Math.max(sound.fadeIn, tenths(duration))],
    ['fadeOut', fr ? 'Fondu sortant' : 'Fade out', Math.max(sound.fadeOut, tenths(duration))],
  ] as const

  const clipSound = m.source && (
    <div className="pm-source-sound">
      <button
        type="button"
        aria-pressed={!!m.clipGain}
        onClick={() => patch({ clipGain: m.clipGain ? 0 : 1 })}
      >
        {m.clipGain ? <Volume2 /> : <VolumeX />}
        {m.clipGain ? 'Mute clip sound' : 'Include clip sound'}
      </button>
      {m.clipGain ? (
        <Slider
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
  )
  const newImageScene = (url: string) => {
    switchBin('Project')
    query('')
    insert({ ...blankPage(pg.brand), picture: url, shade: 0 })
  }
  const browseImages = (online: boolean) => {
    if (p.pages.length >= rights.pages) return notify('Scene limit reached.')
    play(false)
    if (online) x.onlineImage(newImageScene)
    else x.media(newImageScene)
  }
  const actions: RailAction[] = [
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
    ['Text', Type, () => open('Text')],
    ['Audio', AudioLines, () => open('Audio')],
    ['Effects', Spline, () => open('Motion')],
    ['Split', Scissors, split],
    [
      'Brand',
      SwatchBook,
      () => {
        play(false)
        x.openTool('Brand')
      },
    ],
    [
      'More',
      Ellipsis,
      () => {
        play(false)
        show('Clip tools')
      },
    ],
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
    if (!playing || !el || rowWidth <= el.clientWidth) return
    const left = (rowWidth * time) / duration
    if (left < el.scrollLeft || left > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = left - 24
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
      <EditorHead
        playhead={time}
        seekNote={seek}
        pauseNotes={() => play(false)}
        x={{
          ...x,
          sourcesChanged: () => {play(false);setMissing('');reloaded(n=>n+1)},
          canvas: () => {
            play(false)
            x.canvas()
          },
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
            open('Video')
            return
          }
          expand(true)
          showOptions(false)
          if (!playing) toggle()
        }}
      />
      <input
        aria-label="Relink original video"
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
        aria-label="Import clip"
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
        aria-label="Import audio file"
        ref={audioInput}
        hidden
        type="file"
        accept="audio/*"
        onChange={(e) => {
          if (e.target.files?.[0]) void source(e.target.files[0])
          e.target.value = ''
        }}
      />

        <Rail
          fr={fr}
          extra={[
            ['Import video', Upload, pickClip],
            ['Safe area', ScanLine, () => guide(!safe)],
            ['Resize', ScanLine, () => { play(false); x.openTool('Resize') }, 'Change platform and size'],
          ]}
          shortcuts={<RibbonGroup label={fr?'Séquences':'Footage'}>
            <Tool title={fr?'Ajouter une vidéo':'Import footage'} icon={Upload} run={pickClip}>{fr?'Importer':'Import clip'}</Tool>
            <Tool title={fr?'Parcourir les exemples':'Browse sample clips'} icon={Clapperboard} run={showSamples}>{fr?'Exemples':'Samples'}</Tool>
            {rights.enabled('video.captions')&&<Tool title={fr?'Modifier les sous-titres':'Edit captions'} icon={CaptionIcon} run={()=>{play(false);show('Timed captions')}}>{fr?'Sous-titres':'Captions'}</Tool>}
          </RibbonGroup>}
          items={actions}
          active={tab === 'Motion' ? 'Effects' : tab}
          help={() => show('Help & shortcuts')}
        />
      <div className="pe-work">
        <div className={'pm-bin' + (dialog === 'Project media' ? ' pm-library-open' : '')}>
          <div className="pe-row">
            {dialog === 'Project media' && (
              <Tool title="Close project media" icon={ChevronLeft} run={() => show('')}>
                Done
              </Tool>
            )}
            {dialog !== 'Project media' && <b>Media</b>}
            <span />
            {features.ai && <Tool title={fr?'Générer':'Generate'} icon={Component} active={bin==='Generate'} run={()=>{
              play(false)
              setGeneration('generate')
              switchBin('Generate')
            }}/>}
            <Tool title="Import" icon={Upload} kind="black" run={pickClip}>
              Import
            </Tool>
          </div>
          <div className="pm-tabs">
            {(bin==='Generate'?['Project','Stock','Generate']:['Project', 'Stock', 'Saved', 'Samples']).map((n) => (
              <Tool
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
            <PageOutline x={x} select={n=>{ seek(starts[n]); show('') }} move={reorderScene}/>
            <section className="ss-structure" aria-label={fr?'Calques de la scène':'Scene layers'}>
              <div className="ss-search"><Search/>
                <input type="text" aria-label={fr?'Rechercher un calque':'Search scene layers'}
                  placeholder={fr?'Calques':'Layers'} value={layerSearch} onChange={e=>searchLayer(e.target.value)}/>
              </div>
              <div className="pe-tree">
                <LayerTree a={artwork} page={scenePage} change={changeArtwork} search={layerSearch}
                  done={()=>{show('');open('Object')}}/>
              </div>
            </section>
          </>:<>
          <label className="pe-row">
            <Search />
            <input type="search" value={search} aria-label={fr ? 'Rechercher des exemples' : 'Search samples'}
              placeholder={fr ? 'Vidéos et images' : 'Search clips and images'} onChange={e=>query(e.target.value)} />
          </label>
          <SampleClips fr={fr} samples={samples} insert={async (file) => {
            if (p.pages.length >= rights.pages) return sceneLimit()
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
                    key={name}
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
          <button className="pm-audio" onClick={audio}>
            <AudioLines />
            <span>
              {sound?.file.name || 'Add audio'}
              <small>{audioStatus}</small>
            </span>
            <Plus />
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
            <button type="button" className="pm-import-mobile" onClick={pickClip}>
              <Upload />
              Import video
            </button>
            <Tool title="Safe area" active={safe} run={() => guide(!safe)} icon={ScanLine}>
              Safe area
            </Tool>
            <i className="pe-sep" />
            <select
              aria-label="Preview size"
              className="pm-fit"
              value={scale}
              onChange={(e) => setScale(+e.target.value)}
            >
              <option value="1">Fit</option>
              <option value="0.75">75%</option>
              <option value="0.5">50%</option>
            </select>
            <Tool
              title={full ? 'Exit focus' : 'Focus preview'}
              run={() => {
                showOptions(false)
                expand(!full)
              }}
              icon={full ? Minimize : Maximize}
            />
          </div>
          {missing === pg.id && (
            <button className="pe-btn outline" onClick={() => linkInput.current?.click()}>
              Original video missing · Relink video
            </button>
          )}
          <div className="pm-screen" ref={screen} onClick={() => panelOpen && showOptions(false)}>
            <div style={{ aspectRatio: w / h, width: previewWidth * (full ? 1 : scale) }}>
              <canvas ref={canvas} aria-label="Video preview" />
              {safe && <div />}
            </div>
          </div>
        </div>

        <Grip side="inspector" fr={fr}/>
        <div className="pm-options" key={tab} role="region" aria-label={fr?'Propriétés vidéo':'Video inspector'}>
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
            <Tool title="Clip tools" icon={Clapperboard} run={() => show('Clip tools')} />
          </div>
          <div className="pm-tabs">
            {['Video', 'Text', 'Motion', 'Colour', 'Audio'].map((n) => (
              <Tool title={n + ' settings'} key={n} active={tab === n} run={() => open(n)}>
                {n}
              </Tool>
            ))}
          </div>
          {tab==='Object' ? <>
            {artwork.item && !artwork.group && !artwork.item.l.locked && !artwork.item.l.hidden &&
              <button className="pe-btn" onClick={()=>{editCut('Layers');open('Video')}}>
                <Film/>{fr?'Régler la visibilité':'Set visibility window'}
              </button>}
            <Inspector a={artwork} x={x} change={changeArtwork} hide={()=>open('Video')} />
          </> : tab === 'Text' ? (
            <>
              <div className="cc-language">
              <select aria-label="Video language" value={p.locale} onChange={e=>edit({locale:e.target.value as 'en'|'fr'})}>
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
              <button disabled={!rights.enabled('video.captions')} title={rights.enabled('video.captions')?undefined:rights.unlock('video.captions')} aria-label="Timed captions"  className="cc-entry" onClick={() => show('Timed captions')}>
                <strong>CC</strong> Timed captions <span>{track?.cues.length || ''}</span>
              </button>
              </div>
              <MotionText key={pg.id+p.locale} selected={windowID} select={chooseTarget}
                insert={next=>artwork.insertLayers([next],fr?'Titre':'Title')} master={pg} format={p.format} page={pageForSize(pg, p.format)} locale={p.locale}
                apply={(next,group) => updateScene(sharedPatch(pg,p.format,next),group)} />
            </>
          ) : tab === 'Motion' ? (
            <>
              <div className="pe-section">
                <div className="pe-row">
                  <b>{p.locale === 'fr' ? 'Animation de marque' : 'Brand motion'}</b>
                  <span />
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
                  />
                </div>
                <BrandPresets
                  fr={p.locale === 'fr'}
                  timing={m}
                  title={
                    stack(pg).some((l) => l.field === 'title' && !l.hidden && l.opacity !== 0) &&
                    !!pageForSize(pg, p.format)[p.locale].title.trim()
                  }
                  change={(effect) => patch({ effect })}
                />
                {m.effect !== 'Still' && (
                  <>
                    <div className="pm-segments">
                      {(['In', 'Out', 'Loop'] as const).map((n, i) => {
                        const label = p.locale === 'fr' ? ['Entrée', 'Sortie', 'Boucle'][i] : n
                        return (
                          <Tool
                            title={label}
                            key={n}
                            active={m.phase === n}
                            run={() => patch({ phase: n })}
                          >
                            {label}
                          </Tool>
                        )
                      })}
                    </div>
                    <Slider
                      label={p.locale === 'fr' ? 'Durée' : 'Duration'}
                      min={0.1}
                      max={Math.min(3, pg.duration)}
                      step={0.1}
                      n={m.seconds}
                      change={(seconds) => patch({ seconds })}
                      unit=" s"
                    />
                  </>
                )}
                {!isPreset(m.effect) && (
                  <Slider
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
              </div>
              {m.effect !== 'Still' && (
                <div className="pe-section">
                  <b>{p.locale === 'fr' ? 'Progression' : 'Easing'}</b>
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
                        <option key={k} value={k}>
                          {p.locale === 'fr'
                            ? ['Linéaire', 'Accélération', 'Décélération', 'Accélération et freinage'][i]
                            : k}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              {!isPreset(m.effect) && (
                <div className="pe-row">
                  <b>Keyframes</b>
                  <span />
                  <Tool
                    title="Previous keyframe"
                    run={() =>
                      seek(starts[i] + (m.keys.filter((k) => k.time < offset - 0.05).at(-1)?.time || 0))
                    }
                    icon={ChevronLeft}
                  />
                  <Tool
                    title={keyNow >= 0 ? 'Remove keyframe' : 'Add keyframe'}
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
              )}
            </>
          ) : tab === 'Colour' ? (
            <div className="pe-section">
              {(['brightness', 'contrast', 'saturation'] as const).map((k) => (
                <Slider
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
            </div>
          ) : tab === 'Audio' ? (
            <div className="pe-section pm-cuts pm-mixer">
              {clipSound}
              <b>{fr ? 'Mixage audio' : 'Project audio'}</b>
              <div className="pm-action-pair" role="group" aria-label={fr ? 'Piste à modifier' : 'Track to edit'}>
                {slots.map((name) => (
                  <button
                    key={name}
                    aria-pressed={slot === name}
                    aria-label={slotName(name)}
                    onClick={() => { play(false); selectSlot(name) }}
                  >
                    {tracks[name] && (tracks[name]?.muted ? <VolumeX /> : <Volume2 />)}
                    {slotName(name)}
                  </button>
                ))}
              </div>
              {audioActions}
              {sound && (
                <>
                  <b>{sound.file.name}</b>
                  <small>
                    {timer(sound.buffer.duration)} · {audioStatus}
                  </small>
                  <label className="pm-permission">
                    <input
                      type="checkbox"
                      checked={sound.approved}
                      onChange={(e) => mix({ approved: e.target.checked })}
                    />
                    {fr
                      ? 'Je possède cet enregistrement ou je suis autorisé à l’utiliser.'
                      : 'I own this recording or have permission to use it.'}
                  </label>
                  <Slider
                    label="Volume"
                    min={0}
                    max={100}
                    n={Math.round(gain * 100)}
                    change={(v) => mix({ gain: v / 100 })}
                    unit="%"
                  />
                  <button onClick={() => mix({ muted: !muted })}>
                    {muted
                      ? fr ? 'Réactiver le son' : 'Unmute track'
                      : fr ? 'Couper le son à l’aperçu et à l’export' : 'Mute for preview & export'}
                  </button>
                  {mixTiming?.map(([key, label, max]) => (
                    <Slider key={key} label={label} n={sound[key]} min={0} max={Math.max(0, max)}
                      step={0.1} unit=" s" change={(value) => {
                        play(false)
                        mix({ [key]: value })
                      }}
                    />
                  ))}
                </>
              )}
              <small>
                {fr
                  ? 'Les deux pistes sont enregistrées ici. Utilisez la sauvegarde portable pour les transférer ensemble.'
                  : 'Both tracks are saved locally. Use a portable backup to move the full mix.'}
              </small>
              {failure && <small role="alert">{failure}</small>}
              {(sound || failure) && (
                <button
                  disabled={busy}
                  onClick={() => {
                    play(false)
                    void choose()
                  }}
                >
                  {fr ? 'Retirer la piste' : 'Remove audio'}
                </button>
              )}
            </div>
          ) : (
            <div className="pe-section pm-cuts">
              <div className="pm-step">
                <Tool title="Previous frame" icon={ChevronLeft} disabled={time <= 0} run={() => step(-1)} />
                <code>
                  {timer(offset)} · {Math.min(count, Math.floor(offset * fps + 1e-8) + 1)}f
                </code>
                <Tool
                  title="Next frame"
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
                <>
                  <Slider
                    label="Zoom"
                    min={100}
                    max={300}
                    n={Math.round(crop.zoom * 100)}
                    unit="%"
                    change={(v) => patch({ crop: { ...crop, zoom: v / 100 } })}
                  />
                  {(['x', 'y'] as const).map((axis) => (
                    <Slider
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
                    <button onClick={() => patch({ crop: undefined })}>Reset crop</button>
                    <button onClick={captureCover}>Set cover</button>
                  </div>
                  <small>
                    Zoom in to move the frame in both directions. Set cover saves this view for the canvas
                    and timeline.
                  </small>
                </>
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
                  <Slider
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
                  <Slider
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
                  <Tool title="Edit text" icon={Type} run={editHeading}>
                    Edit text
                  </Tool>
                </>
              ) : (
                <>
                  {m.source && (
                    <>
                      <small>
                        Source {timer(m.start)} – {timer(m.start + pg.duration * m.speed)} of{' '}
                        {timer(m.source.seconds)}
                      </small>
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
                          <option value="auto">
                            Auto ·{' '}
                            {preview.video
                              ? preview.video.videoWidth + ' × ' + preview.video.videoHeight
                              : preview.preparing
                                ? p.locale === 'fr' ? 'Préparation…' : 'Preparing…'
                                : 'Original'}
                          </option>
                          <option value="original">
                            {p.locale === 'fr' ? 'Vidéo originale' : 'Original video'}
                          </option>
                        </select>
                      </label>
                      <Slider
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
                  <Slider
                    label="Clip length"
                    n={pg.duration}
                    min={1}
                    max={available(m)}
                    step={m.source ? 0.1 : 1}
                    change={(duration) => cut({ duration })}
                    unit=" s"
                  />
                  {m.source && (
                    <Slider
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
                    <Slider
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
                      {frameRates.map((rate) => <option key={rate} value={rate}>{rate} fps</option>)}
                    </select>
                  </label>
                  <div className="pm-action-pair">
                    <Tool title="Move clip earlier" disabled={!i} icon={ChevronLeft} run={() => move(-1)}>
                      Earlier
                    </Tool>
                    <Tool title="Move clip later" disabled={i + 1 === p.pages.length} run={() => move(1)}>
                      Later <ChevronRight />
                    </Tool>
                  </div>
                  <Tool title="Split at playhead" icon={Scissors} run={split}>
                    Split at playhead
                  </Tool>
                  {clipSound}
                  {m.source && <button onClick={() => linkInput.current?.click()}>Relink video</button>}
                  <Tool title="Edit text" icon={Type} run={editHeading}>
                    Edit text
                  </Tool>
                  <small>
                    Timing, effects and the cover travel with the project. Relink original videos on each
                    device. The soundtrack stays local.
                  </small>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {artwork.layerTools.folderDialog && <Popup title={fr?'Modifier le groupe':'Edit group'} close={artwork.layerTools.closeFolder}>
        <LayerFolderEditor a={artwork} page={scenePage} change={changeArtwork}/>
      </Popup>}
      <div className="pm-timeline">
        <div className={'pm-controls' + (timelineTools ? ' pm-adjusting' : '')}>
          <div className="pe-row">
            <Tool
              title="Split clip"
              icon={Scissors}
              run={split}
              disabled={p.pages.length >= rights.pages}
            >
              <span>Split</span>
            </Tool>
            <Tool title="Duplicate clip" icon={CopyPlus} run={() => insert(clonePage(pg), m)}>
              <span>Duplicate</span>
            </Tool>
            <Tool title="Delete clip" icon={Trash2} run={remove} disabled={p.pages.length === 1}>
              <span>Delete</span>
            </Tool>
            <Tool title="Add clip" icon={Plus} run={pickClip}>
              <span>Add clip</span>
            </Tool>
          </div>
          <div className="pe-row">
            <Tool title="Previous clip" icon={SkipBack} run={() => seek(starts[Math.max(i - 1, 0)])} />
            <Tool
              title={playing ? 'Pause' : 'Play'}
              icon={playing ? Pause : Play}
              kind="black"
              run={toggle}
            />
            <Tool title="Next clip" icon={SkipForward} run={() => seek(starts[i + 1] ?? duration)} />
            <i className="pe-sep" />
            <code>
              {timer(time)} <small>/ {timer(duration)}</small>
            </code>
          </div>
          <div className="pe-row">
            <Tool title="Repeat" icon={Repeat2} active={repeat} run={() => loop(!repeat)} />
            <Tool
              title={muted ? 'Unmute track' : 'Mute track for preview and export'}
              disabled={!sound}
              active={muted}
              icon={muted ? VolumeX : Volume2}
              run={() => mix({ muted: !muted })}
            />
            <Tool title="Zoom out" icon={Minus} run={() => Z(Math.max(1, zoom - 0.25))} />
            <input
              type="range"
              aria-label="Timeline zoom"
              value={zoom}
              min={1}
              step={0.25}
              max={5}
              onChange={(e) => Z(+e.target.value)}
            />
            <Tool title="Zoom in" icon={Plus} run={() => Z(Math.min(5, zoom + 0.25))} />
            <Tool
              title="Fit timeline"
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
          <div className="pm-names">
            <b>Timeline</b>
            <span>
              <Type />
              Titles
            </span>
            <span>
              <Film />
              Video
            </span>
            <span>
              <Music2 />
              Audio
            </span>
          </div>
          <div className="pm-scroll" ref={timeline}>
            <div
              className="pm-rows"
              ref={rows}
              style={{ width: zoom * 100 + '%', '--scene-count': p.pages.length } as React.CSSProperties}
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
                    className="pm-title"
                    aria-pressed={n === i}
                    onClick={() => seek(starts[n])}
                    style={{ width: (100 * g.duration) / duration + '%' }}
                    key={g.id}
                    title={'Select title · ' + describe(g, n)}
                  >
                    <Type />
                    {title(g) || 'No title'}
                  </button>
                ))}
              </div>
              <div className="pm-line">
                {p.pages.map((g, n) => (
                  <button
                    className="pm-clip"
                    key={g.id}
                    aria-pressed={n === i}
                    style={{
                      width: (100 * g.duration) / duration + '%',
                    }}
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      exactFrame(starts[n] + (e.detail ? ((e.clientX - r.x) / r.width) * g.duration : 0))
                    }}
                  >
                    <Preview p={g} format={p.format} lang={p.locale} scale={0.08} />
                    {g.timing?.clipGain ? <Volume2 /> : <Film />}
                    <span>
                      {describe(g, n)} · {g.duration} s
                    </span>
                  </button>
                ))}
              </div>
              <button className="pm-sound" onClick={audio}>
                <AudioLines />
                {sound?.file.name || 'Add audio'}
                {wave.length > 0 && (
                  <svg style={{ opacity: muted ? 0.3 : 1 }} viewBox="0 0 800 40" preserveAspectRatio="none">
                    <path
                      d={wave
                        .map((v, k) => 'M' + k * 2 + ' ' + (20 - v * 20) + 'v' + Math.max(1, v * 40))
                        .join('')}
                      stroke="#20816f"
                      fill="none"
                    />
                  </svg>
                )}
              </button>
              <div className="pm-head" style={{ left: (time / duration) * 100 + '%' }} />
            </div>
          </div>
        </div>
      </div>
      {dialog === 'Timed captions' && rights.enabled('video.captions') ? (
        <CaptionEditor total={duration} width={w} height={h} track={track} language={p.locale}
          close={() => show('')} save={captions => { edit(p.locale==='fr'?{ captionsFr:captions }:{ captions }); show('') }} />
      ) : dialog === 'Choose audio' ? (
        <Popup title="Choose audio" close={() => show('')}>
          {audioActions}
          <small>Shoreline.wav is 32 seconds of generated ocean ambience.</small>
          {sound && (
            <>
              <b>{sound.file.name}</b>
              <small>{audioStatus}</small>
              <button
                onClick={() => {
                  show('')
                  open('Audio')
                }}
              >
                Edit track
              </button>
            </>
          )}
        </Popup>
      ) : (
        dialog &&
        dialog !== 'Project media' && (
          <Popup title={dialog} close={() => show('')}>
            {dialog === 'Help & shortcuts' ? (
              <>
                <p>
                  Open Clips and choose Samples to preview and add offline videos. Use Free images to add an
                  online photo as a scene. Media opens the library. Import a short video or photo as a new scene. Select a clip to scrub. The space
                  bar toggles playback. The ruler supports arrow keys for single frames and Page Up or Page
                  Down for seconds. Move the playhead between seconds to split a clip. Use a diamond to set
                  the zoom scale at a keyframe.
                </p>
                <p>
                  The project saves trim points, speed, animation, colour settings and poster frames. Relink original files when you move to another device. MP4 includes visual effects and the selected local
                  soundtrack. In Audio, choose Include clip sound to mix the original recording. Use comma
                  and period to step through frames. In Video, use Crop to set the cover.
                </p>
              </>
            ) : (
              <>
                <button type="button" onClick={showSamples}>
                  <Clapperboard /> {fr ? 'Exemples vidéo' : 'Sample clips'}
                </button>
                <button
                  className="pm-open-library"
                  onClick={() => {
                    play(false)
                    expand(false)
                    showOptions(false)
                    show('Project media')
                  }}
                >
                  <Film /> Project media
                </button>
                <button
                  className="pe-mobile-action"
                  onClick={() => {
                    show('')
                    play(false)
                    x.openTool('Brand')
                  }}
                >
                  Brand
                </button>
                <button
                  className="pe-mobile-action"
                  onClick={() => {
                    show('')
                    split()
                  }}
                >
                  Split at playhead
                </button>
                <button className="pe-mobile-action" onClick={() => show('Help & shortcuts')}>
                  Help &amp; shortcuts
                </button>
                <button
                  onClick={() => {
                    show('')
                    fileInput.current?.click()
                  }}
                >
                  Import media
                </button>
                <button
                  onClick={() => {
                    show('')
                    open('Colour')
                  }}
                >
                  Adjust colour
                </button>
                <button
                  onClick={() => {
                    show('')
                    x.canvas?.()
                  }}
                >
                  Edit on canvas
                </button>
                {features.planner && rights.can('jobs.write') && <button
                  onClick={() => {
                    show('')
                    play(false)
                    x.schedule()
                  }}
                >
                  Schedule post
                </button>}
              </>
            )}
          </Popup>
        )
      )}
    </div>
  )
}
