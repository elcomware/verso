import { base64 } from '../../adapters/blob'
import { localNamespace } from '../../adapters/platform'
import { decodeFile } from '../media/recordingLibrary'
import { CutWave } from '../video/CutWave'
import { excerptAudio } from '../video/audioCuts'
import { readMix } from '../video/audioMix'
import type { Soundtrack } from '../video/motionAudio'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useModalFocus } from '../../ui/useModalFocus'
import { MediaEdit } from './ArticleElements'
import { articleIssue, type Block } from './articleText'
import './mediaInsert.css'

export function MediaInsert({
  initial,
  blocks,
  fr,
  position,
  close,
  insert,
}: {
  initial: Block
  blocks: Block[]
  fr: boolean
  position: number
  close: () => void
  insert: (media: Block) => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const [b, set] = useState(initial)
  const ref = useModalFocus()
  const image = b.kind === 'image'
  const available = blocks.filter((other) => other.kind === b.kind && other.src)
  const [audio, setAudio] = useState<{ sound: Soundtrack; src: string; from: string; to: string }>()
  const [error, fail] = useState(false)
  const [busy, working] = useState(false)
  const [reading, read] = useState(false)
  const scope = localNamespace()
  useEffect(() => {
    let active = true
    fail(false)
    setAudio(undefined)
    if (image || !b.src) return
    const src = b.src
    void (async () => {
      const file = decodeFile(src.split(',')[1], 'audio/wav', 'voice')
      const { decodeTrack } = await import('../video/motionAudio')
      const buffer = await decodeTrack(file)
      if (active)
        setAudio({
          src,
          sound: { file, buffer, ...readMix({ gain: 1, muted: false }, buffer.duration) },
          from: '0',
          to: String(buffer.duration),
        })
    })().catch(() => {
      if (active) fail(true)
    })
    return () => {
      active = false
    }
  }, [image, b.src])
  const clip = audio?.src === b.src ? audio : undefined
  const from = Number(clip?.from),
    to = Number(clip?.to)
  const invalid =
    clip && (!clip.from || !clip.to || !(from >= 0 && to > from && to <= clip.sound.buffer.duration))
  const issue =
    articleIssue([b], fr) ||
    (invalid
      ? t('Choose a range inside the clip.', 'Choisissez une plage dans l’extrait.')
      : error
        ? t('Check the WAV and selected duration.', 'Vérifiez le fichier WAV et la durée sélectionnée.')
        : '')
  function range(start: boolean, value: string) {
    fail(false)
    setAudio((old) => old && { ...old, [start ? 'from' : 'to']: value })
  }
  async function confirm() {
    if (busy || issue || reading || scope !== localNamespace()) return
    if (!clip || (from === 0 && to === clip.sound.buffer.duration)) {
      insert(b)
      return
    }
    working(true)
    try {
      if (
        (to - from) * clip.sound.buffer.sampleRate * clip.sound.buffer.numberOfChannels * 2 + 44 >
        2300000
      )
        throw Error()
      const src = 'data:audio/wav;base64,' + (await base64(excerptAudio(clip.sound, from, to, fr)))
      if (ref.current && scope === localNamespace()) insert({ ...b, src })
    } catch {
      fail(true)
    } finally {
      working(false)
    }
  }
  return (
    <dialog
      className="wr-media-insert"
      ref={ref}
      aria-labelledby="wr-media-heading"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
    >
      <header>
        <h2 id="wr-media-heading">
          {image
            ? t('Insert a photograph', 'Insérer une photo')
            : t('Insert a voice excerpt', 'Insérer un extrait vocal')}
        </h2>
        <button aria-label={t('Close', 'Fermer')} onClick={close}>
          <X size={17} />
        </button>
      </header>
      {available.length > 0 && (
        <section>
          <strong>{t('Project', 'Projet')}</strong>
          <div className="wr-project-clips">
            {available.map((other) => (
              <button
                key={other.id}
                disabled={busy || reading}
                aria-pressed={b.src === other.src}
                onClick={() =>
                  set({
                    ...initial,
                    src: other.src,
                    caption: other.caption,
                    alt: other.alt,
                    placement: other.placement,
                  })
                }
              >
                {image ? (
                  <img src={other.src} alt={other.alt || t('Photo', 'Photo')} />
                ) : (
                  other.alt || 'Audio'
                )}
              </button>
            ))}
          </div>
        </section>
      )}
      <div
        inert={busy}
        onPlayCapture={(e) => {
          const el = e.target
          if (el instanceof HTMLAudioElement && clip && !invalid) el.currentTime = from
        }}
        onTimeUpdateCapture={(e) => {
          const el = e.target
          if (el instanceof HTMLAudioElement && clip && !invalid && el.currentTime >= to && !el.paused)
            el.pause()
        }}
      >
        <MediaEdit
          loading={read}
          b={b}
          n={position}
          fr={fr}
          patch={(values) => set((old) => ({ ...old, ...values }))}
        />
        {clip && (
          <section className="wr-clip">
            <CutWave
              sound={clip.sound}
              from={from || 0}
              to={to || 0}
              change={(start, value) =>
                range(
                  start,
                  String(
                    Math.min(clip.sound.buffer.duration, Math.max(0, Math.round(value * 1000) / 1000)),
                  ),
                )
              }
              disabled={busy}
            />
            {([true, false] as const).map((start) => (
              <label key={String(start)}>
                {start ? t('Start (s)', 'Début (s)') : t('End (s)', 'Fin (s)')}
                <input
                  type="number"
                  min={0}
                  max={clip.sound.buffer.duration}
                  step="any"
                  value={start ? clip.from : clip.to}
                  onChange={(e) => range(start, e.target.value)}
                />
              </label>
            ))}
          </section>
        )}
      </div>
      {(b.src || b.url) && issue && <p role="status">{issue}</p>}
      <footer>
        <button onClick={close}>{t('Cancel', 'Annuler')}</button>
        <button
          className="wr-confirm"
          disabled={!!issue || busy || reading || (!image && !!b.src && !clip)}
          onClick={confirm}
        >
          {image ? t('Insert image', 'Insérer l’image') : t('Insert excerpt', 'Insérer l’extrait')}
        </button>
      </footer>
    </dialog>
  )
}
