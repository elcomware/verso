import { useEffect, useRef, useState } from 'react'
import { Share2 } from 'lucide-react'
import { saveBlob } from '../../adapters/platform'
import './renderedVideo.css'

type Props = {
  fr: boolean
  busy: boolean
  loading: (value: string) => void
  done: (message: string) => void
}

export function RenderedVideo({ fr, busy, loading, done }: Props) {
  const picker = useRef<HTMLInputElement>(null)
  const [file, pick] = useState<File>()
  const [preview, show] = useState('')
  const [ready, decoded] = useState(false)
  const [consent, allow] = useState(false)
  const [message, say] = useState('')
  const t = (en: string, french: string) => (fr ? french : en)
  const invalid = t('Choose a playable MP4 file.', 'Choisissez un fichier MP4 lisible.')

  // Preview the selected local file without adding it to the project, copying
  // the whole video into JS memory or granting access to any other application.
  useEffect(() => {
    if (!file) return
    let live = true
    let url = ''
    const selected = file
    async function open() {
      const header = new Uint8Array(await selected.slice(0, 12).arrayBuffer())
      if (!live) return
      if (String.fromCharCode(...header.slice(4, 8)) !== 'ftyp') throw Error()
      url = URL.createObjectURL(selected)
      show(url)
    }
    open().catch(() => {
      if (live) say(invalid)
    })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [file, invalid])

  function reset() {
    say('')
    allow(false)
    decoded(false)
    show('')
    pick(undefined)
  }
  function reject() {
    reset()
    say(invalid)
  }
  async function share() {
    if (!file || !consent || !ready || busy) return
    say('')
    allow(false)
    loading(t('Preparing to share…', 'Préparation du partage…'))
    try {
      const outcome = await saveBlob(file, 'Verso-video.mp4')
      if (outcome === 'cancelled') say(t('Sharing cancelled.', 'Partage annulé.'))
      else if (outcome === 'shared') done(t('Share requested', 'Partage demandé'))
      else done(t('Video saved', 'Vidéo enregistrée'))
    } catch {
      say(t(
        'Could not share this file. Check access and free space.',
        'Partage impossible. Vérifiez les autorisations et l’espace disponible.',
      ))
    } finally {
      loading('')
    }
  }

  return (
    <details className="saved-video" onToggle={e => {
      if (!e.currentTarget.open && !busy) {
        reset()
        if (picker.current) picker.current.value = ''
      }
    }}>
      <summary onClick={e => {
        if (busy) e.preventDefault()
      }}>{t('Share a saved MP4', 'Partager un MP4 enregistré')}</summary>
      <p>{t(
        'Share the original file, including its metadata. Current edits stay in your project.',
        'Partagez le fichier d’origine avec ses métadonnées. Les modifications en cours restent dans le projet.',
      )}</p>
      <input
        ref={picker}
        type="file"
        aria-label={t('Saved MP4', 'MP4 enregistré')}
        accept="video/mp4,.mp4"
        disabled={busy}
        onChange={e => {
          const next = e.currentTarget.files?.[0]
          reset()
          if (!next) return
          if (!/\.mp4$/i.test(next.name) || !next.size || next.size > 2 ** 31) {
            say(t('Choose a non-empty MP4 up to 2 GiB.', 'Choisissez un MP4 non vide de 2 Gio maximum.'))
          } else pick(next)
        }}
      />
      {preview && (
        <video
          key={preview}
          controls
          playsInline
          preload="auto"
          src={preview}
          aria-label={t('Selected video', 'Vidéo sélectionnée')}
          onLoadedData={e => {
            const video = e.currentTarget
            if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration) || video.duration <= 0)
              reject()
            else decoded(true)
          }}
          onError={reject}
        />
      )}
      {ready && (
        <>
          <label>
            <input type="checkbox" checked={consent} disabled={busy} onChange={e => allow(e.target.checked)} />
            {t('I have permission to share this file', 'Je suis autorisé à partager ce fichier')}
          </label>
          <button className="lineBtn" disabled={busy || !consent} onClick={share}>
            <Share2 size={16} /> {t('Share this video', 'Partager cette vidéo')}
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  )
}
