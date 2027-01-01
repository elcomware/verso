import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { videoTime } from './videoTime'
import { Popup } from '../canvas/CanvasView'
import { clipKey, saveClip, type Motion } from './motion'
import { localVideo, releaseVideo, sampleStrip, seekVideo } from './clipPreview'
import { trim } from '../animation/timing'
import {slipLimit,slipTiming,stepSlip} from './clipEdits'
import {verifyClipIdentity} from './clipIdentity'
import './clipTrim.css'

type Props = {
  project: string
  m: Motion
  duration: number
  remaining: number
  mode?:'trim'|'slip'
  fr: boolean
  close: () => void
  apply: (start: number, duration: number) => void
}
const round = (n: number) => Math.round(n * 10000) / 10000
export function ClipTrim({ project, m, duration, remaining, mode='trim', fr, close, apply }: Props) {
  const source = m.source!
  const slip=mode==='slip'
  const limit=slipLimit(m,duration)
  const address=clipKey(project,source.asset)
  const [original]=useState(()=>({project,address,asset:source.asset,sha256:source.sha256,seconds:source.seconds,start:m.start,speed:m.speed,duration}))
  const same=!slip||(original.project===project&&original.address===address&&original.asset===source.asset&&original.sha256===source.sha256&&
    original.seconds===source.seconds&&original.start===m.start&&original.speed===m.speed&&original.duration===duration)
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
  const outPoint=slip?(first===''?'':String(Number((+first+duration*m.speed).toFixed(9)))):last
  const length = slip?duration:Math.round(((+last - +first) / m.speed) * 10) / 10
  const valid = slip?same&&first!==''&&Number.isFinite(+first)&&+first>=0&&+first<=limit:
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
      exact = slip?!!slipTiming(m,duration,+first):trim(m, duration, { start: +first, duration: length }).duration === length
    } catch {
      /* invalid source boundaries */
    }
  }
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const locale = fr ? 'fr' : 'en'
    const canvas = strip.current!
    loaded(false);fail(false);canvas.removeAttribute('data-ready')
    async function prepare() {
      const file = await saveClip(address)
      if (!file || signal.aborted) throw Error()
      if(slip){await verifyClipIdentity(file,source,locale);signal.throwIfAborted()}
      const el = await localVideo(file, locale, signal)
      if (signal.aborted) {
        releaseVideo(el)
        return
      }
      video.current = el
      screen.current!.replaceChildren(el)
      if (Math.abs(el.duration - seconds) > 0.05) throw Error()
      await sampleStrip(el, canvas, 0, seconds, 10, locale, signal)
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
  }, [address, fr, seconds, m.start, slip, source.sha256])
  useEffect(() => {
    if (!playing || !video.current) return
    const el = video.current
    el.currentTime = +first
    el.playbackRate = m.speed
    let active = true
    let frame = 0
    function tick() {
      if (!active) return
      if (el.ended || el.currentTime >= +outPoint) {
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
  }, [playing, first, outPoint, m.speed])
  function change(left: boolean, value: string) {
    play(false)
    if (left) setFirst(value)
    else setLast(value)
    if (ready && video.current && value !== ''&&Number.isFinite(+value))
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
  function frame(by:number){change(true,String(stepSlip(m,duration,Number(first),by)))}
  return (
    <Popup title={slip?t('Slip source','Décaler la source'):t('Trim clip', 'Rogner le clip')} close={close} onKeyDown={(e) => e.stopPropagation()}>
      <div className="vm-trim" data-slip={slip}>
        {slip&&<small className="vm-slip-note">{t('Choose a different source interval. Scene length, timeline position, overlays and other tracks stay unchanged.','Choisissez un autre intervalle source. La durée, la position du clip, les calques et les autres pistes restent inchangés.')}</small>}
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
              ? length.toFixed(2) + (slip?t(' s fixed',' s fixes'):t(' s selected', ' s sélectionnées'))
              : slip?t('Choose a start within the source.','Choisissez un début dans la source.'):t(
                  'Select 1–15 seconds in 0.1 s steps.',
                  'Sélectionnez de 1 à 15 secondes par pas de 0,1 s.',
                )}
          </output>
          <time>{outPoint === '' ? '—' : videoTime(+outPoint)}</time>
        </div>
        <div className="vm-film">
          <canvas width="1000" height="64" ref={strip} />
          <div
            style={{ left: 100 * (Math.max(0,Math.min(seconds,+first||0)) / seconds) + '%', right: 100 * (1 - Math.max(0,Math.min(seconds,+outPoint||0)) / seconds) + '%' }}
          />
          {!slip&&[first, last].map((v, i) => (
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
        {slip&&<section className="vm-slip-position">
          <label>{t('Source position','Position dans la source')}<input type="range" aria-label={t('Source position','Position dans la source')} min={0} max={limit} step="any"
            disabled={!ready||!same} value={Math.max(0,Math.min(limit,+first||0))} onChange={e=>change(true,e.target.value)}/></label>
          <div className="vm-slip-steps">
            <button type="button" className="pe-btn" disabled={!ready||!exact||+first<=0} onClick={()=>frame(-1)}>{t('−1 output frame','−1 image de sortie')}</button>
            <button type="button" className="pe-btn" disabled={!ready||!exact||+first>=limit} onClick={()=>frame(1)}>{t('+1 output frame','+1 image de sortie')}</button>
          </div>
        </section>}
        <div className="vm-points">
          {[first, outPoint].map((v, i) => (
            <label key={i}>
              {i ? t('Out point', 'Point de sortie') : t('In point', 'Point d’entrée')}
              <span className="vm-seconds">
                <input
                  type="number"
                  aria-label={i ? t('Out point', 'Point de sortie') : t('In point', 'Point d’entrée')}
                  min={0}
                  max={slip&&!i?limit:seconds}
                  step="any"
                  readOnly={slip&&!!i}
                  aria-invalid={slip&&!i&&!exact||undefined}
                  value={v}
                  onChange={(e) => change(!i, e.target.value)}
                />
                <span aria-hidden>s</span>
              </span>
            </label>
          ))}
        </div>
        {!same&&<p role="alert">{t('This clip changed. Close and reopen before slipping the source.','Ce clip a changé. Fermez puis rouvrez avant de décaler la source.')}</p>}
        {failed && (
          <p role="alert">
            {t(
              slip?'Relink the exact original video to slip this source.':'Relink the original video to trim this clip.',
              slip?'Reliez la vidéo originale exacte pour décaler cette source.':'Reliez la vidéo originale pour rogner ce clip.',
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
            disabled={!ready || !exact || (slip&&+first===m.start)}
            onClick={() => apply(+first, length)}
          >
            {slip?t('Apply slip','Appliquer le décalage'):t('Apply trim', 'Appliquer')}
          </button>
        </div>
      </div>
    </Popup>
  )
}
