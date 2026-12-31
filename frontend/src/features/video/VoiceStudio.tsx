import { useEffect, useRef, useState } from 'react'
import { Popup } from '../canvas/CanvasView'
import { Generate, type Mode } from '../ai/Generate'
import { usePolicy } from '../../app/Policy'
import { localNamespace } from '../../adapters/platform'
import { decodeTrack } from './motionAudio'
import { readMix, maxAudioSeconds } from './audioMix'
import { excerptAudio } from './audioCuts'
import './voiceStudio.css'
import {useStudioBounds} from './useStudioBounds'

type Props = {
  fr: boolean
  initial: string
  replace: boolean
  close: () => void
  insert: (file: File) => Promise<boolean>
}
type Source = 'record' | 'generate' | 'import'
export function VoiceStudio({ fr, initial, replace, close, insert }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const rights = usePolicy()
  const [source, select] = useState<Source>(rights.enabled('ai') ? 'generate' : 'record')
  const dock=useStudioBounds(source==='record')
  const [mode, change] = useState<Mode>('generate')
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [scope] = useState(localNamespace)
  async function save(file: File) {
    if (busy || scope !== localNamespace()) return
    wait(true)
    fail(false)
    try {
      if (await insert(file)) close()
      else fail(true)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  return (
    <Popup
      title={t('Voice studio', 'Studio vocal')}
      close={() => {
        if (!busy) close()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (busy && e.key === 'Escape') e.preventDefault()
      }}
    >
      <div ref={dock} className="vm-voice" data-source={source}>
        <div className="vm-sources">
          {(['generate', 'record', 'import'] as const).map((key, i) => (
            <button
              key={key}
              type="button"
              className="pe-btn"
              aria-pressed={source === key}
              disabled={busy}
              onClick={() => {
                if (key === 'generate' && !rights.requireAccess('ai')) return
                if (key === 'import' && !rights.requireAccess('audio.import')) return
                fail(false)
                select(key)
              }}
            >
              {fr ? ['Générer', 'Enregistrer', 'Importer'][i] : ['Generate', 'Record', 'Import'][i]}
            </button>
          ))}
        </div>
        {replace && (
          <p>
            {t(
              'Inserting a take replaces the selected voice track.',
              'L’insertion remplacera la piste vocale sélectionnée.',
            )}
          </p>
        )}
        {error && (
          <p role="alert">
            {t(
              'Unable to insert this take. Check the recording and try again.',
              'Insertion impossible. Vérifiez l’enregistrement et réessayez.',
            )}
          </p>
        )}
        {source === 'generate' && (
          <Generate
            fr={fr}
            scope="narration"
            initialKind="voice"
            initial={initial}
            mode={mode}
            change={change}
            insert={async (item) => {
              if (item.engine.kind !== 'voice' || !rights.requireAccess('ai')) return
              await save(item.file)
            }}
          />
        )}
        {source === 'import' && (
          <label>
            {t('Import a recording', 'Importer un enregistrement')}
            <input
              type="file"
              accept="audio/*"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file && rights.requireAccess('audio.import')) void save(file)
              }}
            />
          </label>
        )}
        {source === 'record' && <Recorder fr={fr} busy={busy} insert={save} />}
      </div>
    </Popup>
  )
}

function Recorder({
  fr,
  busy,
  insert,
}: {
  fr: boolean
  busy: boolean
  insert: (file: File) => Promise<void>
}) {
  const t = (en: string, french: string) => (fr ? french : en)
  const [phase, set] = useState<'idle' | 'asking' | 'recording' | 'preparing' | 'failed'>('idle')
  const [take, review] = useState<File>()
  const player = useRef<HTMLAudioElement>(null)
  const elapsed = useRef<HTMLOutputElement>(null)
  const meter = useRef<HTMLMeterElement>(null)
  const stop = useRef<() => void>(() => {})
  const cancel = useRef<() => void>(() => {})
  useEffect(() => () => cancel.current(), [])
  useEffect(() => {
    if (!take || !player.current) return
    const src = URL.createObjectURL(take)
    player.current.src = src
    return () => URL.revokeObjectURL(src)
  }, [take])
  async function begin() {
    set('asking')
    let active = true
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let context: AudioContext | undefined
    let timer = 0
    function release() {
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
      if (context && context.state !== 'closed') void context.close()
      context = undefined
    }
    cancel.current = () => {
      active = false
      if (recorder?.state === 'recording') recorder.stop()
      release()
    }
    function error() {
      if (!active) return
      cancel.current()
      set('failed')
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw Error()
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!active) {
        release()
        return
      }
      const parts: Blob[] = []
      const capture = new MediaRecorder(stream)
      recorder = capture
      capture.onerror = error
      capture.ondataavailable = (e) => {
        if (active && e.data.size) parts.push(e.data)
      }
      capture.onstop = async () => {
        release()
        if (!active) return
        set('preparing')
        try {
          const file = new File(parts, 'Voice', { type: capture.mimeType })
          const buffer = await decodeTrack(file)
          if (!active) return
          const sound = { file, buffer, ...readMix({ gain: 1, muted: false }, buffer.duration) }
          const wav = excerptAudio(sound, 0, buffer.duration, fr)
          review(new File([wav], fr ? 'Voix.wav' : 'Voice.wav', { type: wav.type }))
          set('idle')
        } catch {
          error()
        }
      }
      context = new AudioContext()
      const analyser = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(analyser)
      const data = new Uint8Array(analyser.fftSize)
      const start = performance.now()
      stop.current = () => {
        if (capture.state === 'recording') capture.stop()
        release()
        if (active) set('preparing')
      }
      capture.start(1000)
      set('recording')
      timer = window.setInterval(() => {
        const seconds = (performance.now() - start) / 1000
        if (elapsed.current) elapsed.current.value = seconds.toFixed(1) + ' s'
        analyser.getByteTimeDomainData(data)
        let peak = 0
        for (const sample of data) peak = Math.max(peak, Math.abs(sample - 128) / 128)
        if (meter.current) meter.current.value = peak
        if (seconds >= maxAudioSeconds - 1) stop.current()
      }, 80)
    } catch {
      error()
    }
  }
  return (
    <div className="vm-take">
      <h3>{t('Record a voice-over', 'Enregistrer une voix off')}</h3>
      {phase === 'failed' && (
        <p role="alert">
          {t(
            'Recording unavailable. Check microphone permission or import an audio file.',
            'Enregistrement indisponible. Vérifiez l’accès au microphone ou importez un fichier audio.',
          )}
        </p>
      )}
      {take ? (
        <>
          <audio controls ref={player} aria-label={t('Review take', 'Écouter la prise')} />
          <div>
            <button className="pe-btn" disabled={busy} onClick={() => review(undefined)}>
              {t('Discard take', 'Supprimer la prise')}
            </button>
            <button className="pe-btn black" disabled={busy} onClick={() => insert(take)}>
              {t('Insert recording', 'Insérer la prise')}
            </button>
          </div>
        </>
      ) : phase === 'recording' ? (
        <>
          <output ref={elapsed}>0.0 s</output>
          <meter ref={meter} aria-label={t('Input level', 'Niveau d’entrée')} min={0} max={1} />
          <button className="pe-btn black" onClick={() => stop.current()}>
            {t('Stop recording', 'Arrêter l’enregistrement')}
          </button>
        </>
      ) : phase === 'asking' || phase === 'preparing' ? (
        <p role="status">
          {phase === 'asking'
            ? t('Waiting for permission…', 'Autorisation en attente…')
            : t('Preparing preview…', 'Préparation de l’aperçu…')}
        </p>
      ) : (
        <>
          <p>
            {t(
              'Review your take before adding it to the timeline.',
              'Écoutez votre prise avant de l’ajouter au montage.',
            )}
          </p>
          <button className="pe-btn black" onClick={begin}>
            {t('Start recording', 'Démarrer l’enregistrement')}
          </button>
        </>
      )}
    </div>
  )
}
