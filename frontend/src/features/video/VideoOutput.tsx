import { useMemo, useState } from 'react'
import { desktop, native } from '../../adapters/platform'
import { frameRates, defaults, type Timing } from '../animation/timing'
import { formatInfo, type Project } from '../projects/model'
import { fileStem } from '../export/export'
import { retrieve } from './motion'

export function useVideoOutput(project: Project) {
  const [name, rename] = useState<string>()
  const [scale, resize] = useState(1)
  const [fps, rate] = useState<Timing['fps']>()
  const stem = (name ?? fileStem(project)).trim().replace(/\.mp4$/i, '')
  const valid =
    !!stem &&
    !/[\\/:*?"<>|\p{Cc}]/u.test(stem) &&
    !/[. ]$/.test(stem) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(stem) &&
    new TextEncoder().encode(stem).length <= 236
  // Frame-rate changes apply only to this render, never to editor history.
  const film = useMemo(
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
  function reset() {
    rename(undefined)
    resize(1)
    rate(undefined)
  }
  return {
    film,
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
}: {
  output: ReturnType<typeof useVideoOutput>
  busy: boolean
}) {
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
              <option key={n} value={n}>
                {w * n} × {h * n} px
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
      <small>
        {desktop
          ? t(
              'Choose the MP4 location in the system save dialog.',
              'Choisissez le dossier du MP4 dans la boîte de dialogue système.',
            )
          : native
            ? t(
                'Choose a destination in the share sheet.',
                'Choisissez la destination dans le menu de partage.',
              )
            : t(
                'MP4 · Your browser controls the download location.',
                'MP4 · Votre navigateur gère le dossier de téléchargement.',
              )}
      </small>
    </fieldset>
  )
}
