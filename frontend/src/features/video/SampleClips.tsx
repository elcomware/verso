import { Pause, Play, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import './sampleClips.css'

// Local, silent MP4 originals. Import the bytes only with the samples panel
// open, so Home, the canvas and the timeline never preload sample decoders.
const clips = [
  { en: 'Crossing', fr: 'Traversée', load: () => import('./samples/crossing') },
  { en: 'Orbit', fr: 'Orbite', load: () => import('./samples/orbit') },
  { en: 'Relay', fr: 'Relais', load: () => import('./samples/relay') },
]

export function matchingClips(fr: boolean, match: (s: string) => boolean) {
  return clips.filter((c) => match((fr ? 'vidéo ' + c.fr : 'video ' + c.en) + ' mp4'))
}

type Sample = (typeof clips)[number]
type Props = {
  fr: boolean
  samples: Sample[]
  insert: (file: File) => Promise<void>
}

export function SampleClips({ fr, samples, insert }: Props) {
  const [playing, play] = useState('')
  const [adding, add] = useState(false)
  if (!samples.length) return null
  return (
    <section className="pm-samples" aria-label={fr ? 'Exemples vidéo' : 'Sample clips'}>
      <b>{fr ? 'Vidéos sans son' : 'Silent video clips'}</b>
      {samples.map((clip) => (
        <Clip key={clip.en} sample={clip} fr={fr} playing={playing === clip.en}
          onPlay={(on) => play(on ? clip.en : '')} adding={adding}
          insert={async (file) => {
            play('')
            add(true)
            try {
              await insert(file)
            } finally {
              add(false)
            }
          }} />
      ))}
    </section>
  )
}

function Clip({ fr, sample, playing, onPlay, adding, insert }: Omit<Props, 'samples'> & {
  sample: Sample
  playing: boolean
  onPlay: (on: boolean) => void
  adding: boolean
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [file, setFile] = useState<File>()
  const [failed, fail] = useState(false)
  const name = fr ? sample.fr : sample.en
  useEffect(() => {
    const element = video.current!
    let live = true
    let url = ''
    void sample.load().then(({ default: encoded }) => {
      if (!live) return
      const bytes = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0))
      const original = new File([bytes], sample.en + '.mp4', { type: 'video/mp4' })
      url = URL.createObjectURL(original)
      element.src = url
      setFile(original)
    }).catch(() => { if (live) fail(true) })
    return () => {
      live = false
      if (!url) return
      element.pause()
      element.removeAttribute('src')
      element.load()
      URL.revokeObjectURL(url)
    }
  }, [sample])
  useEffect(() => {
    const element = video.current!
    if (!playing) element.pause()
    else void element.play().catch((e) => { if (e.name !== 'AbortError') fail(true) })
  }, [playing])
  return (
    <div className="pm-sample">
      <button type="button" className="pm-sample-preview"
        disabled={!file || failed || adding}
        aria-label={(playing ? 'Pause ' : fr ? 'Aperçu de ' : 'Preview ') + name}
        onClick={() => onPlay(!playing)}>
        <video ref={video} playsInline muted preload="auto" aria-hidden="true"
          onError={() => fail(true)} onEnded={() => onPlay(false)} />
        {playing ? <Pause /> : <Play />}
      </button>
      <div>
        <strong>{name}</strong>
        <small>{failed ? (fr ? 'Vidéo illisible' : 'Clip unavailable') : '3 s · MP4'}</small>
        <button type="button" disabled={!file || failed || adding}
          aria-label={fr ? 'Ajouter ' + name : 'Add ' + name + ' clip'}
          onClick={() => { if (file) void insert(file) }}>
          <Plus /> {fr ? 'Ajouter' : 'Add clip'}
        </button>
      </div>
    </div>
  )
}
