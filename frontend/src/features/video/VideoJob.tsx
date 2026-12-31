import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Film, FolderOpen, Play, X } from 'lucide-react'
import { id } from '../projects/model'
import { native, openSavedVideo, type VideoReceipt } from '../../adapters/platform'
import type { VideoPreflight } from './encode'
import './videoJob.css'

type Job = {
  id: string
  workspace: string
  project: string
  projectName: string
  filename: string
  total: number
  frames: number
  scene: number
  scenes: number
  width: number
  height: number
  duration: number
  rate: number
  constant: boolean
  state: 'rendering' | 'ready' | 'failed'
  blob?: Blob
  receipt?: VideoReceipt
  thumbnail?: string
  remaining?: number
  error?: string
}

// One encoder owns the native destination at a time. The session lives above
// the editor and dialog so minimising neither restarts nor loses the render.
export function useVideoJob(workspace: string) {
  const [current, set] = useState<Job>()
  const [compact, collapse] = useState(false)
  const active = useRef<AbortController | null>(null)
  const hidden = useRef(false)
  const job = current?.workspace === workspace ? current : undefined
  useEffect(() => {
    set(undefined)
    return () => {
      active.current?.abort()
      active.current = null
    }
  }, [workspace])
  function minimize(value: boolean) {
    hidden.current = value
    collapse(value)
  }
  function start(project: string, projectName: string, filename: string, scenes: number, plan: VideoPreflight) {
    const { frames: total, width, height, rate, duration, constant } = plan
    const controller = new AbortController()
    active.current = controller
    minimize(false)
    const key = id()
    let started = 0
    set({
      id: key,
      project,
      projectName,
      workspace,
      filename,
      scenes,
      total,
      width,
      height,
      rate,
      duration,
      constant,
      frames: 0,
      scene: 1,
      state: 'rendering',
    })
    function update(patch: Partial<Job>) {
      set((prev) => (prev?.id === key ? { ...prev, ...patch } : prev))
    }
    return {
      signal: controller.signal,
      running: () => active.current === controller,
      frame(frames: number, scene: number, firstFrame?: HTMLCanvasElement) {
        const now = performance.now()
        if (frames === 1) started = now
        const elapsed = (now - started) / 1000
        const remaining = frames >= 3 && elapsed >= 1 && frames < total
          ? Math.ceil(elapsed * (total - frames) / (frames - 1)) : undefined
        const patch: Partial<Job> = { frames, scene, remaining }
        if (firstFrame) {
          // Keep a tiny still only. The encoder reuses its full-size canvas.
          const thumb = document.createElement('canvas')
          const fit = 144 / Math.max(firstFrame.width, firstFrame.height)
          thumb.width = Math.max(1, Math.round(firstFrame.width * fit))
          thumb.height = Math.max(1, Math.round(firstFrame.height * fit))
          const context = thumb.getContext('2d')
          if (context) {
            context.drawImage(firstFrame, 0, 0, thumb.width, thumb.height)
            patch.thumbnail = thumb.toDataURL('image/jpeg', 0.85)
          }
        }
        update(patch)
      },
      finish(blob?: Blob, receipt?: VideoReceipt) {
        update({ state: 'ready', blob, receipt, filename: receipt?.name ?? filename, frames: total })
      },
      fail(error: string) {
        if (hidden.current) update({ state: 'failed', error })
        else set((prev) => (prev?.id === key ? undefined : prev))
      },
      release() {
        if (active.current === controller) active.current = null
      },
    }
  }
  return {
    job,
    compact,
    hidden,
    start,
    minimize,
    cancel: () => active.current?.abort(),
    clear: () => set(undefined),
  }
}

type Session = ReturnType<typeof useVideoJob>
function Summary({ job, fr }: { job: Job; fr: boolean }) {
  return (
    <div className="vm-render-info">
      {job.thumbnail ? <img src={job.thumbnail} alt="" /> : <Film aria-hidden />}
      <div>
        <strong>{job.filename}</strong>
        <small>{job.projectName}</small>
        <small>
          {job.width} × {job.height} · {!job.constant && (fr ? 'jusqu’à ' : 'up to ')}
          {job.rate} {fr ? 'i/s' : 'fps'} · H.264 · {job.duration} s
        </small>
      </div>
    </div>
  )
}

export function RenderProgress({
  job,
  fr,
  message,
  cancel,
  background,
}: {
  job: Job
  fr: boolean
  message: string
  cancel: () => void
  background: () => void
}) {
  const t = (en: string, french: string) => (fr ? french : en)
  const pct = Math.min(99, Math.floor((job.frames * 100) / job.total))
  const [stopping, stop] = useState(false)
  return (
    <section data-job={job.id} className="vm-render">
      <header>
        <h2>{t('Exporting video', 'Exportation de la vidéo')}</h2>
        <button onClick={background} aria-label={t('Minimise', 'Réduire')}><X /></button>
      </header>
      <Summary job={job} fr={fr} />
      <div className="vm-progress-label">
        <strong>
          {job.frames === job.total
            ? t('Finalising video…', 'Finalisation…')
            : job.frames
              ? t('Rendering scene ', 'Rendu de la scène ') + job.scene + ' / ' + job.scenes
              : message}
        </strong>
        <span>{pct}%</span>
      </div>
      <progress max={job.total} value={job.frames} aria-label={t('Rendered frames', 'Images rendues')} />
      <small>
        {job.remaining && (fr ? `Environ ${job.remaining} s restantes · ` : `About ${job.remaining} s left · `)}
        {job.frames} / {job.total} {t('frames', 'images')}
      </small>
      <p>
        {t(
          'You can continue editing. Keep Verso open until the export finishes.',
          'Vous pouvez poursuivre le montage. Gardez Verso ouvert jusqu’à la fin de l’export.',
        )}
      </p>
      <footer>
        <button
          disabled={stopping || job.frames === job.total}
          onClick={() => {
            stop(true)
            cancel()
          }}
        >
          {stopping
            ? t('Cancelling…', 'Annulation…')
            : t('Cancel video export', 'Annuler l’export vidéo')}
        </button>
        <button className="vm-primary" onClick={background}>
          {t('Run in background', 'En arrière-plan')}
        </button>
      </footer>
    </section>
  )
}

export function VideoJobStatus({
  session,
  fr,
  reopen,
}: {
  session: Session
  fr: boolean
  reopen: () => void
}) {
  const { job, compact, minimize, clear } = session
  const t = (en: string, french: string) => (fr ? french : en)
  if (!job) return null
  const ready = job.state === 'ready'
  const title = ready
    ? t('Video exported', 'Vidéo exportée')
    : job.state === 'failed'
      ? t('Export interrupted', 'Export interrompu')
      : t('Exporting video', 'Exportation de la vidéo')
  if (compact)
    return (
      <button
        className="vm-job-chip"
        data-job={job.id}
        data-project={job.project}
        onClick={() => {
          minimize(false)
          if (job.state === 'rendering') reopen()
        }}
      >
        {ready ? <CheckCircle2 /> : <Film />}
        <span>{title} · {job.filename}</span>
        {job.state === 'rendering'
          ? ' · ' + Math.min(99, Math.floor((job.frames * 100) / job.total)) + '%'
          : ''}
      </button>
    )
  if (job.state === 'rendering') return null
  return <VideoResult key={job.id} {...{ job, title, fr, clear }} minimize={() => minimize(true)} />
}

function VideoResult({
  job,
  title,
  fr,
  minimize,
  clear,
}: {
  job: Job
  title: string
  fr: boolean
  minimize: () => void
  clear: () => void
}) {
  const [url, set] = useState('')
  const [playing, play] = useState(false)
  const [error, warn] = useState(false)
  const [opening, setOpening] = useState(false)
  async function open(folder: boolean) {
    if (!job.receipt || opening) return
    setOpening(true)
    warn(false)
    try {
      await openSavedVideo(job.receipt.id, folder)
    } catch {
      warn(true)
    } finally {
      setOpening(false)
    }
  }
  const panel = useRef<HTMLDialogElement>(null)
  const t = (en: string, french: string) => (fr ? french : en)
  useEffect(() => {
    if (!job.blob) return
    const src = URL.createObjectURL(job.blob)
    set(src)
    return () => URL.revokeObjectURL(src)
  }, [job.blob])
  useEffect(() => {
    const dialog = panel.current!
    const previous = document.activeElement
    dialog.showModal()
    dialog.querySelector<HTMLButtonElement>('[data-done]')?.focus({ preventScroll: true })
    const away = (event: PointerEvent) => {
      if (event.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) minimize()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        minimize()
      }
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', escape, true)
    return () => {
      const restore = dialog.contains(document.activeElement)
      dialog.close()
      if (restore && previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true })
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [])
  return (
    <div className="vm-result-layer">
      <dialog ref={panel} className="vm-result" aria-label={title} data-job={job.id}>
        <header>
          <h2>{title}</h2>
          <button onClick={minimize} aria-label={t('Minimise', 'Réduire')}>
            <X />
          </button>
        </header>
        <Summary job={job} fr={fr} />
        {job.error ? (
          <p role="alert">{job.error}</p>
        ) : (
          <>
            <small>
              {native
                ? t('Saved on this device.', 'Enregistré sur cet appareil.')
                : t(
                    'Download requested. Check your browser’s downloads.',
                    'Téléchargement demandé. Consultez les téléchargements du navigateur.',
                  )}
            </small>
            {job.receipt && (
              <div className="vm-output-meta">
                <span>{job.receipt.size.toLocaleString(fr ? 'fr' : 'en')} {t('bytes', 'octets')}</span>
                <button disabled={opening} onClick={() => void open(false)}>
                  <Play aria-hidden />
                  {t('Play video', 'Lire la vidéo')}
                </button>
              </div>
            )}
            {url && (
              <div className="vm-output-meta">
                <span>{(job.blob!.size / 1048576).toFixed(2)} MiB</span>
                {!playing && (
                  <button onClick={() => play(true)}>
                    <Play />
                    {t('Play video', 'Lire la vidéo')}
                  </button>
                )}
              </div>
            )}
            {playing && url && (
              <video controls autoPlay playsInline src={url} onError={() => warn(true)} />
            )}
            {error && (
              <p role="alert">
                {job.receipt ? t(
                  'Cannot open the saved video. Check whether it was moved or replaced.',
                  'Ouverture impossible. Vérifiez si la vidéo a été déplacée ou remplacée.',
                ) : t(
                  'Playback unavailable here. Open the exported MP4 in a video player.',
                  'Lecture indisponible ici. Ouvrez le MP4 dans un lecteur vidéo.',
                )}
              </p>
            )}
          </>
        )}
        <footer>
          <button onClick={clear}>{t('Dismiss', 'Fermer')}</button>
          <button data-done className={job.receipt ? undefined : 'vm-primary'} onClick={minimize}>
            {t('Done', 'Terminé')}
          </button>
          {job.receipt && (
            <button className="vm-primary" disabled={opening} onClick={() => void open(true)}>
              <FolderOpen aria-hidden />
              {t('Open folder', 'Ouvrir le dossier')}
            </button>
          )}
        </footer>
      </dialog>
    </div>
  )
}
