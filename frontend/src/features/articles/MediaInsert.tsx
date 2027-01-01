import { blobDataURL } from '../../adapters/blob'
import { localNamespace } from '../../adapters/platform'
import { decodeFile } from '../media/recordingLibrary'
import { CutWave } from '../video/CutWave'
import { excerptAudio } from '../video/audioCuts'
import { readMix } from '../video/audioMix'
import type { Soundtrack } from '../video/motionAudio'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useModalFocus } from '../../ui/useModalFocus'
import { original, PhotoFraming } from './PhotoFraming'
import { localPhoto, MediaEdit } from './ArticleElements'
import { articleIssue, type Block } from './articleText'
import './mediaInsert.css'

export function MediaInsert({
  initial,
  blocks,
  fr,
  position,
  mode,
  remaining = 0,
  close,
  insert,
}: {
  initial: Block
  blocks: Block[]
  fr: boolean
  position: number
  mode: 'cover' | 'insert' | 'replace'
  remaining?: number
  close: () => void
  insert: (media: Block, transcript?: string) => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const [b, set] = useState(initial)
  const ref = useModalFocus()
  const image = b.kind === 'image'
  const cover = mode === 'cover'
  const replace = mode !== 'insert'
  const available = blocks.filter((other) => other.kind === b.kind && other.src && other.id !== initial.id)
  const [frame, reframe] = useState(original)
  const [include, includeTranscript] = useState(!!initial.transcript?.trim())
  const [words, setWords] = useState(initial.transcript||'')
  const [placement,setTranscriptPlacement]=useState<'media'|'paragraph'>('media')
  const transcript = include ? words.trim() : ''
  const description = [b.alt?.trim(), b.caption?.trim()].filter(Boolean).join(' · ')
  function revise(values: Partial<Block>) {
    if ('src' in values) {
      reframe(original)
      setWords('')
      includeTranscript(false)
    }
    fail(false)
    set((old) => ({ ...old, ...values }))
  }
  function choose(other: Block) {
    const caption = [b.caption, other.caption].filter(Boolean)
    revise({
      src: other.src, url: undefined,
      alt: replace && b.alt ? b.alt : other.alt,
      caption: replace ? [...new Set(caption)].join(' · ') : other.caption,
      placement: replace ? b.placement : other.placement,
    })
  }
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
    (remaining < Number(include&&placement==='paragraph') && t('No room for another block. Shorten this document or choose another insertion point.', 'Il manque de la place pour un bloc. Raccourcissez le document ou changez le point d’insertion.')) ||
    (include && !transcript && t('Enter a transcript for this range.', 'Saisissez une transcription pour cette plage.')) ||
    (cover && (!b.src || [...description].length > 320) && t('Choose a photo with a description and credit up to 320 characters in total.', 'Choisissez une photo et limitez sa description et son crédit à 320 caractères au total.')) ||
    articleIssue([{...b,transcript:placement==='media'&&transcript?transcript:undefined}], fr) ||
    (invalid
      ? t('Choose a range inside the clip.', 'Choisissez une plage dans l’extrait.')
      : error
        ? image ? t('Try another crop or image.', 'Essayez un autre cadrage ou une autre image.') : t('Check the WAV and selected duration.', 'Vérifiez le fichier WAV et la durée sélectionnée.')
        : '')
  function range(start: boolean, value: string) {
    fail(false)
    setAudio((old) => old && { ...old, [start ? 'from' : 'to']: value })
  }
  async function confirm() {
    if (busy || issue || reading || scope !== localNamespace()) return
    if (image && frame.ratio && b.src) {
      working(true)
      try {
        const file = decodeFile(b.src.split(',')[1], 'image/jpeg', 'image')
        const src = await localPhoto(file, frame)
        if (ref.current && scope === localNamespace()) insert({ ...b, src })
      } catch {
        fail(true)
      } finally {
        working(false)
      }
      return
    }
    if (!clip || (from === 0 && to === clip.sound.buffer.duration)) {
      insert({...b,transcript:placement==='media'&&transcript?transcript:undefined},placement==='paragraph'?transcript:undefined)
      return
    }
    working(true)
    try {
      if (
        (to - from) * clip.sound.buffer.sampleRate * clip.sound.buffer.numberOfChannels * 2 + 44 >
        2300000
      )
        throw Error()
      const src = await blobDataURL(excerptAudio(clip.sound, from, to, fr))
      if (ref.current && scope === localNamespace()) insert({ ...b, src,transcript:placement==='media'&&transcript?transcript:undefined },placement==='paragraph'?transcript:undefined)
    } catch {
      fail(true)
    } finally {
      working(false)
    }
  }
  return (
    <dialog
      className="wr-media-insert"
      data-voice={!image}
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
          {replace ? t('Design image', 'Composer l’image') : image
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
                onClick={() => choose(other)}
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
          quickSources={image&&mode==='insert'}
          transcriptEditor={false}
          b={b}
          n={position}
          fr={fr}
          cover={cover}
          patch={revise}
          preview={image && b.src && <PhotoFraming key={b.src} src={b.src} alt={b.alt || ''} fr={fr}
            frame={frame} change={value => {fail(false);reframe(value)}}/>}
        />
        {clip && (
          <section className="wr-clip">
            <div className="wr-clip-summary">
              <span>{t('Local WAV','WAV local')} · {clip.sound.buffer.numberOfChannels===1?t('Mono','Mono'):t('Stereo','Stéréo')}
                {' · '+(clip.sound.file.size/1e6).toFixed(2)+' MB'}</span>
              <output aria-label={t('Source duration','Durée de la source')}>{clip.sound.buffer.duration.toFixed(2)} s</output>
              {!invalid&&<output aria-label={t('Selected duration','Durée sélectionnée')}>{t('Selected:','Sélection :')} {(to-from).toFixed(2)} s</output>}
            </div>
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
        {!image && (b.src || b.url) && <div className="wr-words">
          <label><input type="checkbox" checked={include} onChange={e=>includeTranscript(e.target.checked)}/>
            {t('Include transcript', 'Inclure la transcription')}</label>
          {include&&<>
            <label>{t('Transcript placement','Emplacement de la transcription')}
              <select aria-label={t('Transcript placement','Emplacement de la transcription')} value={placement}
                onChange={e=>setTranscriptPlacement(e.target.value as typeof placement)}>
                <option value="media">{t('Attach to media','Joindre au média')}</option>
                <option value="paragraph">{t('Separate paragraph','Paragraphe séparé')}</option>
              </select>
            </label>
            <label>{t('Transcript of selected range','Transcription de la plage sélectionnée')}
              <textarea value={words} maxLength={16000} rows={2} onChange={e=>setWords(e.target.value)}/></label>
          </>}
        </div>}
      </div>
      {(b.src || b.url) && issue && <p role="status">{issue}</p>}
      <footer>
        <button onClick={close}>{t('Cancel', 'Annuler')}</button>
        <button
          className="wr-confirm"
          disabled={!!issue || busy || reading || (!image && !!b.src && !clip)}
          onClick={confirm}
        >
          {replace ? t('Apply image', 'Appliquer l’image') : image ? t('Insert image', 'Insérer l’image') : t('Insert excerpt', 'Insérer l’extrait')}
        </button>
      </footer>
    </dialog>
  )
}
