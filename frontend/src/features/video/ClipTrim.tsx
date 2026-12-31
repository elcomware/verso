import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { videoTime } from './videoTime'
import { Popup } from '../canvas/CanvasView'
import { clipKey, saveClip, type Motion } from './motion'
import { localVideo, releaseVideo, seekVideo } from './clipPreview'
import { trim } from '../animation/timing'
import './clipTrim.css'

type Props = {
  project: string
  m: Motion
  duration: number
  remaining: number
  fr: boolean
  close: () => void
  apply: (start: number, duration: number) => void
}
const round = (n: number) => Math.round(n * 10000) / 10000
export function ClipTrim({ project, m, duration, remaining, fr, close, apply }: Props) {
  const source = m.source!
  const t = (en: string, french: string) => (fr ? french : en)
  const [first, setFirst] = useState(String(m.start))
  const [last, setLast] = useState(String(round(m.start + duration * m.speed)))
  const [failed, fail] = useState(false),
    [ready, loaded] = useState(false)
  const [playing, play] = useState(false)
  const screen = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLCanvasElement>(null)
  const video = useRef<HTMLVideoElement | null>(null)
  const seconds = source.seconds
  const length = Math.round(((+last - +first) / m.speed) * 10) / 10
  const valid =
    first !== '' &&
    last !== '' &&
    +first >= 0 &&
    +last <= seconds + 0.0001 &&
    length >= 1 &&
    length <= remaining + 0.0001 &&
    Math.abs(+first + length * m.speed - Number(last)) < 0.0001
  let exact = false
  if (valid) {
    try {
      exact = trim(m, duration, { start: +first, duration: length }).duration === length
    } catch {
      /* invalid source boundaries */
    }
  }
  const address = clipKey(project, source.asset)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const locale = fr ? 'fr' : 'en'
    const canvas = strip.current!
    async function prepare() {
      const file = await saveClip(address)
      if (!file || signal.aborted) throw Error()
      const el = await localVideo(file, locale, signal)
      if (signal.aborted) {
        releaseVideo(el)
        return
      }
      video.current = el
      screen.current!.replaceChildren(el)
      if (Math.abs(el.duration - seconds) > 0.05) throw Error()
      const context = canvas.getContext('2d')
      if (context) {
        for (let i = 0; i < 10; i++) {
          await seekVideo(el, (seconds * (i + 0.5)) / 10, locale, signal)
          context.drawImage(el, i * 100, 0, 100, 64)
        }
        canvas.dataset.ready = 'true'
      }
      await seekVideo(el, m.start, locale, signal)
      if (!signal.aborted) loaded(true)
    }
    prepare().catch(() => {
      if (!signal.aborted) fail(true)
    })
    return () => {
      controller.abort()
      if (video.current) releaseVideo(video.current)
      video.current = null
    }
  }, [address, fr, seconds, m.start])
  useEffect(() => {
    if (!playing || !video.current) return
    const el = video.current
    el.currentTime = +first
    el.playbackRate = m.speed
    let active = true
    let frame = 0
    function tick() {
      if (!active) return
      if (el.ended || el.currentTime >= +last) {
        el.pause()
        play(false)
      } else frame = requestAnimationFrame(tick)
    }
    void el.play().then(tick, () => {
      if (active) play(false)
    })
    return () => {
      active = false
      cancelAnimationFrame(frame)
      el.pause()
    }
  }, [playing, first, last, m.speed])
  function change(left: boolean, value: string) {
    play(false)
    if (left) setFirst(value)
    else setLast(value)
    if (ready && video.current && value !== '')
      video.current.currentTime = Math.max(0, Math.min(seconds - 0.001, +value))
  }
  function move(left: boolean, n: number) {
    const other = left ? +last : +first
    const limit = left ? other : seconds - other
    const ticks = Math.max(
      10,
      Math.min(
        Math.floor((limit / m.speed) * 10 + 1e-6),
        150,
        Math.round(((left ? other - n : n - other) / m.speed) * 10),
      ),
    )
    change(left, String(round(other + ((left ? -1 : 1) * ticks * m.speed) / 10)))
  }
  return (
    <Popup title={t('Trim clip', 'Rogner le clip')} close={close} onKeyDown={(e) => e.stopPropagation()}>
      <div className="vm-trim">
        <div className="vm-screen" ref={screen} />
        <div className="vm-range vm-transport">
          <button
            type="button"
            aria-label={playing ? 'Pause' : t('Play selection', 'Lire la sélection')}
            title={playing ? 'Pause' : t('Play selection', 'Lire la sélection')}
            className="pe-btn"
            disabled={!ready || !exact}
            onClick={() => play(!playing)}
          >
            {playing ? <Pause aria-hidden/> : <Play aria-hidden/>}
          </button>
          <time>{first === '' ? '—' : videoTime(+first)}</time>
          <output>
            {exact
              ? length.toFixed(2) + t(' s selected', ' s sélectionnées')
              : t(
                  'Select 1–15 seconds in 0.1 s steps.',
                  'Sélectionnez de 1 à 15 secondes par pas de 0,1 s.',
                )}
          </output>
          <time>{last === '' ? '—' : videoTime(+last)}</time>
        </div>
        <div className="vm-film">
          <canvas width="1000" height="64" ref={strip} />
          <div
            style={{ left: 100 * (+first / seconds) + '%', right: 100 * (1 - +last / seconds) + '%' }}
          />
          {[first, last].map((v, i) => (
            <input
              key={i}
              aria-label={i ? t('End handle', 'Poignée de fin') : t('Start handle', 'Poignée de début')}
              type="range"
              min={0}
              max={seconds}
              step="any"
              value={+v}
              onChange={(e) => move(!i, +e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault()
                  move(!i, +v + (e.key === 'ArrowLeft' ? -1 : 1) * m.speed * 0.1)
                }
              }}
            />
          ))}
        </div>
        <div className="vm-points">
          {[first, last].map((v, i) => (
            <label key={i}>
              {i ? t('Out point', 'Point de sortie') : t('In point', 'Point d’entrée')}
              <span className="vm-seconds">
                <input
                  type="number"
                  aria-label={i ? t('Out point', 'Point de sortie') : t('In point', 'Point d’entrée')}
                  min={0}
                  max={seconds}
                  step="any"
                  value={v}
                  onChange={(e) => change(!i, e.target.value)}
                />
                <span aria-hidden>s</span>
              </span>
            </label>
          ))}
        </div>
        {failed && (
          <p role="alert">
            {t(
              'Relink the original video to trim this clip.',
              'Reliez la vidéo originale pour rogner ce clip.',
            )}
          </p>
        )}
        <div className="vm-range">
          <button
            className="pe-btn"
            onClick={() => {
              change(true, String(m.start))
              setLast(String(round(m.start + duration * m.speed)))
            }}
          >
            <RotateCcw aria-hidden/>{t('Reset', 'Réinitialiser')}
          </button>
          <button className="pe-btn outline" onClick={close}>
            {t('Cancel', 'Annuler')}
          </button>
          <button
            className="pe-btn black"
            disabled={!ready || !exact}
            onClick={() => apply(+first, length)}
          >
            {t('Apply trim', 'Appliquer')}
          </button>
        </div>
      </div>
    </Popup>
  )
}
