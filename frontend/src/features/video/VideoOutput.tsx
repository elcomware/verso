import { useMemo, useState, useRef, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { SaveLocation } from './VideoSummary'
import { frameRates, defaults, type Timing } from '../animation/timing'
import { formatInfo, type Project } from '../projects/model'
import { fileStem } from '../export/export'
import type { RenderOptions } from './encode'
import { retrieve } from './motion'
import {outputResolution} from './outputResolution'

export function useVideoOutput(project: Project) {
  const [name, rename] = useState<string>()
  const [scale, resize] = useState(1)
  const [fps, rate] = useState<Timing['fps']>()
  const [includeAudio, setAudio] = useState(true)
  const [quality, setQuality] = useState<RenderOptions['quality']>('high')
  const options = useMemo(() => ({ includeAudio, quality }), [includeAudio, quality])
  const [burn, setBurn] = useState<boolean>()
  const key = project.locale === 'fr' ? 'captionsFr' : 'captions'
  const track = project[key]
  const stem = (name ?? fileStem(project)).trim().replace(/\.mp4$/i, '')
  const valid =
    !!stem &&
    !/[\\/:*?"<>|\p{Cc}]/u.test(stem) &&
    !/[. ]$/.test(stem) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(stem) &&
    new TextEncoder().encode(stem).length <= 236
  // Frame-rate changes apply only to this render, never to editor history.
  const timed = useMemo(
    () =>
      fps
        ? {
            ...project,
            pages: project.pages.map((page) => ({
              ...page,
              timing: { ...(retrieve(project.id, page) ?? defaults), fps },
            })),
          }
        : project,
    [project, fps],
  )
  const film = useMemo(() => {
    if (!track?.cues.length || burn === undefined || burn === track.burn) return timed
    return { ...timed, [key]: { ...track, burn } }
  }, [timed, track, burn, key])
  function reset() {
    setAudio(true)
    setQuality('high')
    setBurn(undefined)
    rename(undefined)
    resize(1)
    rate(undefined)
  }
  return {
    film,
    options,
    setQuality,
    setAudio,
    captions: track?.cues.length ? (burn ?? track.burn) : undefined,
    setBurn,
    name: name ?? fileStem(project),
    filename: stem + '.mp4',
    valid,
    rename,
    scale,
    resize,
    fps,
    rate,
    reset,
  }
}

export function VideoOutput({
  output,
  busy,
  encoder,
  formats,
}: {
  formats: ReactNode
  encoder?: 'browser' | 'desktop'
  output: ReturnType<typeof useVideoOutput>
  busy: boolean
}) {
  const [choosing, choose] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const { film, name, valid, rename, scale, resize, fps, rate } = output
  const [w, h] = formatInfo(film.format)
  const t = (en: string, fr: string) => (film.locale === 'fr' ? fr : en)
  return (
    <fieldset className="vm-video-output" disabled={busy}>
      <label>
        {t('File name', 'Nom du fichier')}
        <input value={name} aria-invalid={!valid} onChange={(e) => rename(e.target.value)} />
      </label>
      {!valid && (
        <small role="alert">
          {t(
            'Enter a valid file name without a folder path.',
            'Saisissez un nom valide sans chemin de dossier.',
          )}
        </small>
      )}
      <div className="vm-format types" onKeyDown={e => {
        if (choosing && e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          choose(false)
          toggle.current?.focus()
        }
      }}>
        <span>Format</span>
        <button ref={toggle} aria-expanded={choosing} aria-pressed="true"
          className="chosen" data-access="export.mp4"
          aria-label={t('MP4 motion · Format', 'MP4 vidéo · Format')}
          onClick={() => choose(!choosing)}>
          MP4 · H.264 <ChevronDown aria-hidden size={15} />
        </button>
        {choosing && <div className="vm-options" onClick={() => choose(false)}>{formats}</div>}
      </div>
      <label>
        {t('Resolution', 'Résolution')}
        <select
          aria-label={t('Resolution', 'Résolution')}
          value={scale}
          onChange={(e) => resize(Number(e.target.value))}
        >
          {[1, 2 / 3, 0.5, 1 / 3, 0.25]
            .filter((n) => n === 1 || [w, h].every((side) => side * n >= 128 && (side * n) % 2 === 0))
            .map((n) => (
              <option key={n} value={n} title={`${w*n} × ${h*n} px`}>
                {outputResolution(w*n,h*n)}
              </option>
            ))}
        </select>
      </label>
      <label>
        {t('Frame rate', 'Cadence')}
        <select
          aria-label={t('Frame rate', 'Cadence')}
          value={fps ?? 0}
          onChange={(e) => rate(frameRates.find((n) => n === Number(e.target.value)))}
        >
          <option value={0}>{t('Match scenes', 'Selon les scènes')}</option>
          {frameRates.map((n) => (
            <option key={n} value={n}>
              {n} {t('fps', 'i/s')}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Quality', 'Qualité')}
        <select
          aria-label={t('Quality', 'Qualité')}
          disabled={encoder !== 'browser'}
          value={encoder === 'desktop' ? 'native' : output.options.quality}
          onChange={e => output.setQuality(e.target.value as RenderOptions['quality'])}
        >
          {encoder === 'desktop' ? <option value="native">{t('Device default', 'Réglage de l’appareil')}</option> : <>
            <option value="high">{t('High', 'Haute')}</option>
            <option value="standard">{t('Standard', 'Standard')}</option>
            <option value="compact">{t('Compact', 'Compacte')}</option>
          </>}
        </select>
      </label>
      <div className="vm-inclusions">
      <label className="vm-include">
        <input type="checkbox" checked={output.options.includeAudio} onChange={e => output.setAudio(e.target.checked)} />
        {t('Include audio', 'Inclure le son')}
      </label>
      {output.captions !== undefined && (
        <label className="vm-include">
          <input type="checkbox" checked={output.captions} onChange={e => output.setBurn(e.target.checked)} />
          {t('Include captions in this MP4', 'Incruster les sous-titres dans ce MP4')}
        </label>
      )}
      </div>
      <SaveLocation fr={film.locale === 'fr'} />
    </fieldset>
  )
}
