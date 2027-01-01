import { useEffect, useMemo, useRef, useState } from 'react'
import { frameClock } from '../animation/timing'
import type { Cue, CaptionStyle } from '../animation/captions'
import { formatInfo, type Project } from '../projects/model'
import { defaults, renderer, retrieve } from '../video/motion'

type Props = { project: Project; cues: Cue[]; style?: CaptionStyle; target: { index: number; at?: number }; invalid: boolean }
// Independent, silent playback: never seek the editor, store a draft in the
// project, or reuse a decoder while the composition monitor is drawing.
export function CaptionMonitor({ project, cues, style, target, invalid }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const clock = useMemo(() => frameClock(project.pages), [project.pages])
  const fr = project.locale === 'fr'
  const [at, seek] = useState(target.at??0)
  const [playing, play] = useState(false)
  const [failed, fail] = useState(false)
  const [w, h] = formatInfo(project.format)
  const engine = useMemo(() => renderer(), [project.id])
  const queue = useRef(Promise.resolve())
  const active = cues[target.index]
  const start = active?.start ?? 0
  const end = active?.end ?? 0
  useEffect(
    () => () => {
      void queue.current.finally(() => engine.dispose())
    },
    [engine],
  )
  useEffect(() => {
    play(false)
    if (
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start < end &&
      start >= 0 &&
      end <= clock.duration * 1000
    )
      seek(target.at!==undefined&&Math.round(target.at*1000)>=start&&Math.round(target.at*1000)<end?target.at:(start + end) / 2000)
  }, [target, start, end, clock])
  useEffect(() => {
    if (!playing) return
    let id = 0
    const since = performance.now() - at * 1000
    function tick() {
      const now = (performance.now() - since) / 1000
      if (now >= clock.duration) {
        play(false)
        seek(0)
        return
      }
      seek(now)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, clock])
  const frame = Math.min(clock.frames - 1, clock.indexAt(at))
  useEffect(() => {
    let active = true
    const time = clock.timeAt(frame)
    let index = clock.cuts.length - 1
    while (index > 0 && clock.cuts[index].first > frame) index--
    const page = project.pages[index]
    const draft = {
      ...project,
      [fr ? 'captionsFr' : 'captions']: { burn: true, cues: invalid ? [] : cues, style },
    }
    queue.current = queue.current
      .then(async () => {
        const output = canvas.current
        if (!active || !output) return
        const motion = retrieve(project.id, page) || defaults
        await engine.draw(
          output,
          draft,
          page,
          time - clock.cuts[index].start,
          motion,
          Math.min(1, 720 / Math.max(w, h)),
        )
        if (!output.isConnected) return
        const ms = Math.round(time * 1000)
        output.dataset.cue = String(invalid ? 0 : 1 + cues.findIndex((c) => c.start <= ms && ms < c.end))
        fail(false)
      })
      .catch(() => {
        if (active) {
          fail(true)
          play(false)
        }
      })
    return () => {
      active = false
    }
  }, [project, cues, style, frame, clock, engine, fr, w, h, invalid])
  return (
    <section className="cc-monitor">
      <canvas ref={canvas} aria-label={fr ? 'Aperçu des sous-titres' : 'Caption preview'} />
      {failed && <small role="status">{fr ? 'Aperçu indisponible' : 'Preview unavailable'}</small>}
      <div>
        <button
          className="sb"
          type="button"
          disabled={invalid || !cues.length || failed}
          onClick={() => play(!playing)}
        >
          {playing ? 'Pause' : fr ? 'Lire les sous-titres' : 'Play captions'}
        </button>
        <input
          type="range"
          aria-label={fr ? 'Position de lecture' : 'Caption playhead'}
          value={at}
          min="0"
          max={clock.duration}
          step=".01"
          onChange={(e) => {
            play(false)
            seek(+e.target.value)
          }}
        />
        <output>{at.toFixed(2)} s</output>
      </div>
    </section>
  )
}
