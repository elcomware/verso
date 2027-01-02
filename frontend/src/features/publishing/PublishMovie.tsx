import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { formatInfo, type Project } from '../projects/model'
import { frameClock, layersAt } from '../animation/timing'
import { drawCaptions } from '../animation/captions'
import { paint } from '../rendering/render'
import { prepareMarks } from '../brand/legacyMarks'
import { prepareWatermark } from '../export/watermark'
import { localFaces, observeFonts } from '../typography/localFonts'
import type { Plan } from '../plans/plans'
import { MissingClip, renderer, retrieve } from '../video/motion'
import { useMotionAudio } from '../video/useMotionAudio'
import './PublishMovie.css'

type Props = { p: Project; plan?: Plan }
const clockLabel = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')

// Only mount the mixer after Play. Merely opening a post or dragging the
// scrubber must not decode the project's soundtrack and voice tracks.
function Playback({ p, playing, duration, position, tick }: {
  p: Project
  playing: boolean
  duration: number
  position: { current: number }
  tick: (at: number) => void
}) {
  const [warning, warn] = useState(false)
  const [mounted, mount] = useState(false)
  const audio = useMotionAudio(p.id, () => warn(true), p.pages, 0, undefined, p.masterGain??1, p.musicDuckDb??0, !!p.masterLimiter,p.masterEq,p.masterLimiterMode)
  useEffect(() => mount(true), [])
  useEffect(() => {
    if (!mounted || !playing || audio.busy) return
    const from = position.current
    const initial = performance.now()
    const clock = audio.clipFailure ? undefined : audio.start(from)
    let frame = 0
    function advance(now: number) {
      const at = clock?.() ?? from + Math.max(0, now - initial) / 1000
      tick(Math.min(duration, at))
      if (at < duration) frame = requestAnimationFrame(advance)
    }
    frame = requestAnimationFrame(advance)
    return () => {
      cancelAnimationFrame(frame)
      audio.silence()
    }
  }, [playing, mounted, audio.busy, audio.clipFailure, duration, tick, position])
  return warning ? <small role="status">{p.locale === 'fr'
    ? 'Son indisponible. Vérifiez les pistes dans Vidéo.'
    : 'Audio unavailable. Check tracks in Video.'}</small> : null
}

export function PublishMovie({ p, plan }: Props) {
  if (!p.pages.length) return null
  return <Movie key={p.id + ':' + p.locale + ':' + p.format} p={p} plan={plan} />
}

function Movie({ p, plan = 'Free' }: Props) {
  const fr = p.locale === 'fr'
  const timeline = useMemo(() => frameClock(p.pages), [p.pages])
  const { duration, frames, cuts } = timeline
  const [w, h] = formatInfo(p.format)
  const faces = useSyncExternalStore(observeFonts, localFaces)
  const canvas = useRef<HTMLCanvasElement>(null)
  const position = useRef(0)
  const request = useRef<(at: number) => void>(() => {})
  const [time, show] = useState(0)
  const [playing, play] = useState(false)
  const [started, start] = useState(false)
  const [armed, arm] = useState(false)
  const [ready, rendered] = useState(false)
  const [error, fail] = useState('')
  const [revision, retry] = useState(0)

  const tick = useCallback((at: number) => {
    const prior = position.current
    position.current = at
    request.current(at)
    // Decoding runs at the project frame rate. Transport controls only
    // need a React update when the slider moves by a visible tenth.
    if (at === 0 || at === duration || Math.floor(at * 10) !== Math.floor(prior * 10)) show(at)
    if (at >= duration) play(false)
  }, [duration])
  useEffect(() => {
    const pause = () => { if (document.hidden) play(false) }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])
  useEffect(() => {
    const screen = canvas.current!
    const scale = Math.min(1, 720 / Math.max(w, h))
    const buffer = document.createElement('canvas')
    const assets = Promise.all([prepareMarks(p), prepareWatermark(plan, p.id)])
    let engine: ReturnType<typeof renderer> | undefined
    let scene = -1
    let dead = false
    let drawing = false
    let wanted = -1
    let last = -1
    rendered(false)
    fail('')

    // At most one decoded frame and one pending index. Slow seeks drop
    // superseded frames instead of growing a promise chain behind playback.
    async function draw() {
      drawing = true
      try {
        const [doc, watermark] = await assets
        while (!dead && wanted !== last) {
          const next = wanted
          const seconds = timeline.timeAt(next)
          const index = cuts.findIndex(cut => next < cut.first + cut.count)
          const page = doc.pages[index]
          const elapsed = seconds - cuts[index].start
          const motion = retrieve(doc.id, page)
          if (index !== scene) {
            engine?.dispose()
            engine = undefined
            scene = index
          }
          // Before the first user action, use the saved cover of a local
          // video. No video decoding or encoding is needed.
          if (motion && (armed || !motion.source)) {
            engine ??= renderer()
            await engine.draw(buffer, doc, page, elapsed, motion, scale)
          } else {
            await paint(buffer, layersAt(page, elapsed, doc), doc.format, doc.locale, scale, elapsed / page.duration)
            drawCaptions(buffer, fr ? doc.captionsFr : doc.captions, seconds)
          }
          if (dead) return
          watermark(buffer)
          if (screen.width !== buffer.width) screen.width = buffer.width
          if (screen.height !== buffer.height) screen.height = buffer.height
          screen.getContext('2d')!.drawImage(buffer, 0, 0)
          screen.dataset.scene = String(index + 1)
          screen.dataset.frame = String(next)
          last = next
          rendered(true)
        }
      } catch (err) {
        if (!dead) {
          play(false)
          fail(err instanceof MissingClip
            ? (fr ? 'Reliez le fichier d’origine dans Vidéo.' : 'Relink the original clip in Video.')
            : (fr ? 'Aperçu indisponible. Vérifiez les médias et les logos.' : 'Preview unavailable. Check media and logos.'))
        }
      } finally {
        drawing = false
        if (dead) {
          engine?.dispose()
          buffer.width = 0
        }
      }
    }
    request.current = at => {
      wanted = Math.min(frames - 1, timeline.indexAt(at))
      if (!drawing && wanted !== last) void draw()
    }
    request.current(position.current)
    return () => {
      dead = true
      request.current = () => {}
      if (!drawing) {
        engine?.dispose()
        buffer.width = 0
      }
    }
  }, [p, plan, armed, revision, faces, timeline, frames, cuts, fr, w, h])
  useEffect(() => {
    const el = canvas.current!
    return () => { el.width = 0 }
  }, [])

  function seek(at: number) {
    play(false)
    arm(true)
    if (error) retry(n => n + 1)
    tick(at)
    show(at)
  }
  function toggle() {
    if (playing) return play(false)
    if (error) retry(n => n + 1)
    if (position.current >= duration) tick(0)
    arm(true)
    start(true)
    play(true)
  }
  const label = playing ? (fr ? 'Suspendre l’aperçu' : 'Pause preview') : (fr ? 'Lire l’aperçu' : 'Play preview')
  const rewind = fr ? 'Revenir au début' : 'Rewind preview'
  const name = fr ? 'Aperçu vidéo' : 'Video preview'
  return (
    <div className="sv-publish-movie" role="group" aria-label={name}>
      <canvas ref={canvas} role="img" aria-label={p.name || name} style={{ aspectRatio: w / h }} />
      <div className="sv-movie-controls">
        <button type="button" onClick={toggle} aria-label={label} title={label}>
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        </button>
        <button type="button" onClick={() => seek(0)} aria-label={rewind} title={rewind}><RotateCcw aria-hidden /></button>
        <input type="range" min={0} max={duration} step="0.1" value={time}
          aria-label={fr ? 'Position de l’aperçu' : 'Preview position'}
          aria-valuetext={clockLabel(time) + ' / ' + clockLabel(duration)}
          onChange={event => seek(event.currentTarget.valueAsNumber)} />
        <span>{clockLabel(time)}<span> / {clockLabel(duration)}</span></span>
      </div>
      {started && <Playback p={p} playing={playing && ready} duration={duration} position={position} tick={tick} />}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
