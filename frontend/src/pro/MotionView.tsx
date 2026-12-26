import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpFromLine,
  AudioLines,
  Ban,
  Blend,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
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
  Scan,
  ScanLine,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  SwatchBook,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { EditorProps } from './types'
import { EditorHead, FormatPicker, Popup, Rail, Tool, limit, type RailAction } from './CanvasView'
import { clonePage, blankPage, id, formats, type Page } from '../model'
import { stack } from '../layers'
import { photo } from '../render'
import { defaults, record, renderer, retrieve, localVideo, saveClip, type Motion } from './motion'
import './motion.css'
import { useMotionAudio } from './useMotionAudio'
import { shoreline } from './motionAudio'
import './motionAudio.css'

const timer = (t: number) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + (t % 60).toFixed(2).padStart(5, '0')
const pic = (g: Page) =>
  stack(g).find((l) => l.kind === 'image')?.photo || g.picture || g.background?.src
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
    <label className="pm-slider">
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        value={n}
        min={min}
        max={max}
        step={step}
        onChange={(e) => change(+e.target.value)}
      />
      <output>
        {n}
        {unit}
      </output>
    </label>
  )
}
export function MotionView(x: EditorProps) {
  const { p, edit, notify, select } = x
  const [w, h] = formats[p.format],
    i = limit(x.i, 0, p.pages.length - 1),
    pg = p.pages[i]
  const [playing, play] = useState(false),
    [safe, guide] = useState(true),
    [full, expand] = useState(false),
    [repeat, loop] = useState(false),
    [tab, open] = useState('Motion'),
    [search, query] = useState(''),
    [bin, switchBin] = useState('Project'),
    [dialog, show] = useState(''),
    [zoom, Z] = useState(1)
  const [settings, set] = useState<Record<string, Motion>>(() =>
    Object.fromEntries(p.pages.map((g) => [g.id, retrieve(p.id, g.id) || defaults])),
  )
  const m = settings[pg.id] || defaults
  useEffect(() => {
    for (const g of p.pages) {
      if (!retrieve(p.id, g.id))
        try {
          record(p.id, g.id, defaults)
        } catch {
          notify('Cannot store motion settings on this device.')
          break
        }
    }
  }, [p.id, p.pages])
  const soundtrack = useMotionAudio(p.id, notify)
  const { sound, busy, mix, choose, failure } = soundtrack
  const muted = sound?.muted ?? false,
    gain = sound?.gain ?? 0.7
  const clock = useRef<(() => number) | undefined>(undefined)
  const canvas = useRef<HTMLCanvasElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    audioInput = useRef<HTMLInputElement>(null)
  const engine = useMemo(() => renderer(), [p.id])
  useEffect(() => () => engine.dispose(), [engine])
  let duration = 0
  const starts = p.pages.map((g) => {
    const start = duration
    duration += g.duration
    return start
  })
  const wave = useMemo(() => {
    if (!sound) return []
    const data = sound.buffer.getChannelData(0),
      span = duration * sound.buffer.sampleRate
    return Array.from({ length: 400 }, (_, j) => {
      let peak = 0
      for (
        let n = Math.floor((j * span) / 400);
        n < Math.min(data.length, ((j + 1) * span) / 400);
        n += 12
      )
        peak = Math.max(peak, Math.abs(data[n]))
      return peak
    })
  }, [sound?.buffer, duration])
  const [time, T] = useState(starts[i] + (pg.duration * 11) / 30)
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
  function commit(next: Record<string, Motion>) {
    try {
      for (const [page, data] of Object.entries(next)) record(p.id, page, data)
      set((s) => ({ ...s, ...next }))
    } catch {
      notify('Local storage is full. Motion settings could not be saved.')
    }
  }
  function patch(d: Partial<Motion>) {
    commit({ [pg.id]: { ...m, ...d } })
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
        await engine.draw(canvas.current, p, pg, offset, m, Math.min(1, 900 / h))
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
  }, [pg, p.locale, p.format, offset, m, engine])
  function toggle() {
    if (busy) return notify('Please wait for the audio track to load.')
    if (time >= duration) seek(0)
    if (!playing) clock.current = soundtrack.start(current.current)
    play(!playing)
  }
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (
        dialog ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest('input,button,textarea,select,dialog')
      )
        return
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      } else if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })
  function insert(g: Page, option: Motion = defaults) {
    if (p.pages.length >= (x.pro ? 20 : 5))
      return notify(x.pro ? 'Each design supports 20 scenes.' : 'Free designs support five pages.')
    const pages = p.pages.slice()
    pages.splice(i + 1, 0, g)
    edit({ pages })
    commit({ [g.id]: option })
    play(false)
    select(i + 1)
    T(starts[i] + pg.duration)
  }
  function split() {
    if (p.pages.length >= (x.pro ? 20 : 5)) return notify('Scene limit reached.')
    const span = Math.round(offset)
    if (span < 1 || span >= pg.duration)
      return notify('Move the playhead at least one second inside the clip.')
    const pages = p.pages.slice(),
      right = { ...clonePage(pg), duration: pg.duration - span }
    pages.splice(i, 1, { ...pg, duration: span }, right)
    edit({ pages })
    commit({ [right.id]: { ...m, start: m.start + span * m.speed } })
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
  async function source(file: File) {
    try {
      if (file.type.startsWith('audio/')) {
        play(false)
        await choose(file)
        open('Audio')
        return
      }
      const g = blankPage(pg.brand),
        opts = { ...defaults }
      if (file.type.startsWith('video/')) {
        if (file.size > 200e6) throw Error('Use a video up to 200 MB.')
        const el = await localVideo(file),
          cv = document.createElement('canvas')
        try {
          cv.width = Math.min(1280, el.videoWidth)
          cv.height = (cv.width * el.videoHeight) / el.videoWidth
          cv.getContext('2d')!.drawImage(el, 0, 0, cv.width, cv.height)
          g.picture = cv.toDataURL('image/jpeg', 0.84)
          g.duration = limit(Math.round(el.duration), 1, 15)
          opts.video = id()
          await saveClip(opts.video, file)
        } finally {
          URL.revokeObjectURL(el.src)
        }
      } else g.picture = await photo(file)
      g.shade = 0
      insert(g, opts)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Cannot import media.')
    }
  }
  const title = (g: Page) =>
    g[p.locale].title || stack(g).find((l) => l.kind === 'text')?.[p.locale] || ''
  const audio = () => {
    play(false)
    open('Audio')
    if (!sound) show('Choose audio')
  }
  const addSurf = () => {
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
        Import audio
      </button>
      <button disabled={busy} onClick={addSurf}>
        <AudioLines />
        Shoreline ambience
      </button>
    </>
  )
  const audioStatus = busy
    ? 'Loading track…'
    : failure
      ? 'Check audio storage'
      : sound
        ? muted || gain === 0
          ? 'Muted · silent export'
          : 'Included in MP4'
        : 'Import or add ocean ambience'

  const newImageScene = (url: string) => {
    switchBin('Project')
    query('')
    insert({ ...blankPage(pg.brand), picture: url, shade: 0 })
  }
  const browseImages = (online: boolean) => {
    if (p.pages.length >= (x.pro ? 20 : 5)) return notify('Scene limit reached.')
    play(false)
    if (online) x.onlineImage(newImageScene)
    else x.media(newImageScene)
  }
  const actions: RailAction[] = [
    ['Media', Images, () => browseImages(false), 'Media library'],
    ['Free images', Globe2, () => browseImages(true), 'Find free images'],
    ['Text', Type, () => x.canvas()],
    ['Audio', AudioLines, () => open('Audio')],
    ['Effects', Sparkles, () => open('Motion')],
    ['Split', Scissors, split],
    ['Brand', SwatchBook, () => x.openTool('Brand')],
    ['More', Ellipsis, () => show('Clip tools')],
  ]
  const tick = duration <= 18 ? 1 : duration <= 50 ? 5 : 10
  const keyNow = m.keys.findIndex((k) => Math.abs(k.time - offset) < 0.05)
  function keyFrame() {
    patch({
      keys:
        keyNow >= 0
          ? m.keys.filter((_, j) => j !== keyNow)
          : [...m.keys, { time: offset, scale: m.scale }].sort((a, b) => a.time - b.time),
    })
  }
  return (
    <div className={'pe-root pm-root ' + (full ? 'pm-full' : '')}>
      <EditorHead
        x={{
          ...x,
          exportDesign: () => {
            play(false)
            if (busy || failure) {
              notify(failure || 'Please wait while the soundtrack loads.')
              return
            }
            x.exportDesign()
          },
        }}
        preview={() => {
          expand(!full)
          if (!playing) toggle()
        }}
      />
      <input
        ref={fileInput}
        hidden
        type="file"
        accept="video/mp4,video/webm,image/png,image/jpeg,image/webp,audio/*"
        onChange={(e) => {
          if (e.target.files?.[0]) void source(e.target.files[0])
          e.target.value = ''
        }}
      />
      <input
        ref={audioInput}
        hidden
        type="file"
        accept="audio/*"
        onChange={(e) => {
          if (e.target.files?.[0]) void source(e.target.files[0])
          e.target.value = ''
        }}
      />

      <div className="pe-work">
        <Rail
          items={actions}
          active={tab === 'Audio' ? 'Audio' : tab === 'Motion' ? 'Effects' : ''}
          help={() => show('Help & shortcuts')}
        />
        <div className="pm-bin">
          <div className="pe-row">
            <b>Media</b>
            <span />
            <Tool title="Import" icon={Upload} kind="black" run={() => fileInput.current?.click()}>
              Import
            </Tool>
          </div>
          <div className="pm-tabs">
            {['Project', 'Stock', 'Saved', 'Built-in'].map((n) => (
              <Tool
                title={n}
                active={bin === n}
                key={n}
                run={() => {
                  if (n === 'Stock') return browseImages(true)
                  if (n === 'Saved') {
                    play(false)
                    return x.media(newImageScene, 'Saved')
                  }
                  switchBin(n)
                  query('')
                }}
              >
                {n}
              </Tool>
            ))}
          </div>
          <label className="pe-row">
            <Search />
            <input
              type="search"
              value={search}
              placeholder={bin === 'Project' ? 'Search clips' : 'Search built-in images'}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          <div className="pm-assets">
            {bin === 'Project'
              ? p.pages.map(
                  (g, n) =>
                    (describe(g, n) + ' ' + title(g)).toLowerCase().includes(search.toLowerCase()) && (
                      <button key={g.id} aria-pressed={n === i} onClick={() => seek(starts[n])}>
                        <div style={{ backgroundImage: pic(g) ? 'url(' + pic(g) + ')' : undefined }}>
                          <small>▷ 0:{('0' + g.duration).slice(-2)}</small>
                        </div>
                        <span>
                          <Film />
                          {describe(g, n)}
                        </span>
                      </button>
                    ),
                )
              : ['hero', 'veil', 'arch', 'petal', 'audio', 'run']
                  .filter((s) => s.includes(search.toLowerCase()))
                  .map((name) => (
                    <button
                      key={name}
                      onClick={() =>
                        void fetch('/studio/' + name + '.jpg')
                          .then((r) => r.blob())
                          .then((b) => source(new File([b], name + '.jpg', { type: 'image/jpeg' })))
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
          </div>
          <button className="pm-audio" onClick={audio}>
            <AudioLines />
            <span>
              {sound?.file.name || 'Add audio'}
              <small>{audioStatus}</small>
            </span>
            <Plus />
          </button>
        </div>
        <div className="pm-monitor">
          <div className="pe-tools">
            <FormatPicker p={p} edit={edit} />
            <span />
            <Tool title="Safe area" active={safe} run={() => guide(!safe)} icon={ScanLine}>
              Safe area
            </Tool>
            <i className="pe-sep" />
            <Tool title="Fit preview" run={() => expand(!full)}>
              Fit
              <ChevronDown />
            </Tool>
            <Tool title="Focus preview" run={() => expand(!full)} icon={Maximize} />
          </div>
          <div className="pm-screen">
            <div style={{ aspectRatio: w / h, width: 'min(94cqw,' + (100 * w) / h + 'cqh)' }}>
              <canvas ref={canvas} aria-label="Video preview" />
              {safe && <div />}
            </div>
          </div>
        </div>

        <div className="pm-options">
          <div className="pe-row">
            {pic(pg) && <img src={pic(pg)} alt="" />}
            <div>
              <b>{describe(pg, i)}</b>
              <small>
                {m.video ? 'Video' : 'Scene'} · {pg.duration}.0 s
              </small>
            </div>
            <span />
            <Tool title="Clip tools" icon={Clapperboard} run={() => show('Clip tools')} />
          </div>
          <div className="pm-tabs">
            {['Video', 'Motion', 'Colour', 'Audio'].map((n) => (
              <Tool title={n + ' settings'} key={n} active={tab === n} run={() => open(n)}>
                {n}
              </Tool>
            ))}
          </div>
          {tab === 'Motion' ? (
            <>
              <div className="pe-section">
                <div className="pe-row">
                  <b>Animation</b>
                  <span />
                  <Tool
                    title="Reset animation"
                    icon={RotateCcw}
                    run={() => patch({ ...defaults, video: m.video })}
                  />
                </div>
                <div className="pm-segments">
                  {(['In', 'Out', 'Loop'] as const).map((n) => (
                    <Tool title={n} key={n} active={m.phase === n} run={() => patch({ phase: n })}>
                      {n}
                    </Tool>
                  ))}
                </div>
                <div className="pm-presets">
                  {(['None', 'Fade', 'Rise', 'Zoom'] as const).map((n, k) => (
                    <Tool
                      title={n}
                      key={n}
                      active={m.effect === n}
                      run={() => patch({ effect: n })}
                      icon={[Ban, Blend, ArrowUpFromLine, Scan][k]}
                    >
                      {n}
                    </Tool>
                  ))}
                </div>
                <Slider
                  label="Duration"
                  min={0.1}
                  max={Math.min(3, pg.duration)}
                  step={0.1}
                  n={m.seconds}
                  change={(seconds) => patch({ seconds })}
                  unit=" s"
                />
                <Slider
                  label="Scale"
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
              </div>
              <div className="pe-section">
                <b>Easing</b>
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
                      stroke="#ff895e"
                      fill="none"
                    />
                    <circle cx="6" cy="58" r="3" fill="white" />
                    <circle cx="104" cy="8" r="3" fill="white" />
                  </svg>
                  <select
                    aria-label="Easing"
                    value={m.ease}
                    onChange={(e) => patch({ ease: e.target.value as Motion['ease'] })}
                  >
                    {['Linear', 'Ease in', 'Ease out', 'Ease in-out'].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </div>
              </div>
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
            <div className="pe-section">
              {audioActions}
              {sound && (
                <>
                  <b>{sound.file.name}</b>
                  <small>
                    {timer(sound.buffer.duration)} · {audioStatus}
                  </small>
                  <Slider
                    label="Volume"
                    min={0}
                    max={100}
                    n={Math.round(gain * 100)}
                    change={(v) => mix({ gain: v / 100 })}
                    unit="%"
                  />
                  <button onClick={() => mix({ muted: !muted })}>
                    {muted ? 'Unmute track' : 'Mute for preview & export'}
                  </button>
                </>
              )}
              <small>
                Audio starts at 0:00, ends at the last scene and stays local to this device. Shorter
                tracks play once.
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
                  Remove audio
                </button>
              )}
            </div>
          ) : (
            <div className="pe-section">
              <Slider
                label="Clip length"
                n={pg.duration}
                min={1}
                max={15}
                change={(duration) =>
                  edit({ pages: p.pages.map((g, n) => (n === i ? { ...g, duration } : g)) })
                }
                unit=" s"
              />
              {m.video && (
                <Slider
                  label="Speed"
                  min={0.25}
                  max={3}
                  step={0.25}
                  n={m.speed}
                  change={(speed) => patch({ speed })}
                  unit="×"
                />
              )}
              <Tool title="Split at playhead" icon={Scissors} run={split}>
                Split at playhead
              </Tool>
              <button onClick={() => x.canvas()}>Edit text and layers</button>
              <small>
                Imported video and animation settings are stored on this device. Editable JSON includes
                poster frames only.
              </small>
            </div>
          )}
        </div>
      </div>
      <div className="pm-timeline">
        <div className="pm-controls">
          <div className="pe-row">
            <Tool
              title="Split clip"
              icon={Scissors}
              run={split}
              disabled={p.pages.length >= (x.pro ? 20 : 5)}
            />
            <Tool title="Duplicate clip" icon={CopyPlus} run={() => insert(clonePage(pg), m)} />
            <Tool title="Delete clip" icon={Trash2} run={remove} disabled={p.pages.length === 1} />
            <Tool title="Add clip" icon={Plus} run={() => fileInput.current?.click()} />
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
            <Tool title="Focus timeline" icon={Fullscreen} run={() => expand(!full)} />
          </div>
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
          <div className="pm-scroll">
            <div className="pm-rows" style={{ width: zoom * 100 + '%' }}>
              <div
                className="pm-ruler"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  const r = e.currentTarget.getBoundingClientRect()
                  seek(((e.clientX - r.x) / r.width) * duration)
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) {
                    const r = e.currentTarget.getBoundingClientRect()
                    seek(((e.clientX - r.x) / r.width) * duration)
                  }
                }}
              >
                {Array.from({ length: Math.floor(duration / tick) + 1 }, (_, j) => (
                  <small style={{ left: ((j * tick) / duration) * 100 + '%' }} key={j}>
                    {timer(j * tick).slice(1, 5)}
                  </small>
                ))}
              </div>
              <div className="pm-line">
                {p.pages.map((g, n) => (
                  <button
                    className="pm-title"
                    onClick={() => {
                      seek(starts[n])
                      x.canvas?.()
                    }}
                    style={{ width: (100 * g.duration) / duration + '%' }}
                    key={g.id}
                    title="Edit title"
                  >
                    <Type />
                    {title(g) || 'Add title'}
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
                      backgroundImage: pic(g)
                        ? 'linear-gradient(#0008,transparent 65%),url(' + pic(g) + ')'
                        : undefined,
                    }}
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      seek(starts[n] + ((e.clientX - r.x) / r.width) * g.duration)
                    }}
                  >
                    <Film />
                    {describe(g, n)} · {g.duration} s
                  </button>
                ))}
              </div>
              <button
                className="pm-sound"
                onClick={() => {
                  audio()
                  if (sound) show('Choose audio')
                }}
              >
                <AudioLines />
                {sound?.file.name || 'Add audio'}
                {wave.length > 0 && (
                  <svg
                    style={{ opacity: muted ? 0.3 : 1 }}
                    viewBox="0 0 800 40"
                    preserveAspectRatio="none"
                  >
                    <path
                      d={wave
                        .map((v, k) => 'M' + k * 2 + ' ' + (20 - v * 20) + 'v' + Math.max(1, v * 40))
                        .join('')}
                      stroke="#6dd0ba"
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
      {dialog === 'Choose audio' ? (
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
        dialog && (
          <Popup title={dialog} close={() => show('')}>
            {dialog === 'Help & shortcuts' ? (
              <>
                <p>
                  Use Free images to add an online photo as a scene. Media opens built-in images and
                  uploads. Import a short video or photo as a new scene. Select a clip to scrub. The
                  space bar toggles playback. Move the playhead between seconds to split a clip. Use a
                  diamond to set the zoom scale at a keyframe.
                </p>
                <p>
                  Motion settings, clips and the soundtrack stay on this device. MP4 includes your visual
                  effects and the selected soundtrack. Video clips are imported without their embedded
                  audio. Editable JSON includes poster frames only.
                </p>
              </>
            ) : (
              <>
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
                <button
                  onClick={() => {
                    show('')
                    play(false)
                    x.schedule()
                  }}
                >
                  Schedule post
                </button>
              </>
            )}
          </Popup>
        )
      )}
    </div>
  )
}
