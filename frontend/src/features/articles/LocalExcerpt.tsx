import { useEffect, useRef, useState } from 'react'
import { localNamespace } from '../../adapters/platform'
import { decodeFile, labelFor, library, type Creation } from '../media/recordingLibrary'
import { validRecording } from './recording'
import type { Block } from './articleText'

const mime = (kind: string) => kind === 'audio' ? 'audio/wav' : 'video/mp4'

export function ExcerptPlayer({ b }: { b: Block }) {
  const [url, set] = useState('')
  useEffect(() => {
    if (!validRecording(b.kind, b.src)) return
    const file = decodeFile(b.src.split(',')[1], mime(b.kind), b.kind === 'audio' ? 'audio' : 'video')
    const object = URL.createObjectURL(file)
    set(object)
    return () => URL.revokeObjectURL(object)
  }, [b.kind, b.src])
  const Player = b.kind === 'audio' ? 'audio' : 'video'
  return url ? <Player controls playsInline preload="none" style={{maxWidth:'100%'}} aria-label={b.alt} src={url}/> : null
}

export function LocalExcerpt({ b, fr, patch }: {
  b: Block; fr: boolean; patch: (change: Partial<Block>) => void
}) {
  const [busy, working] = useState(false)
  const [error, warn] = useState(false)
  const [items, show] = useState<Creation[]>()
  const input = useRef<HTMLInputElement>(null)
  const scope = localNamespace()
  const audio = b.kind === 'audio'
  const format = audio ? 'WAV' : 'MP4'
  const t = (en: string, french: string) => fr ? french : en
  const current = useRef({b, patch})
  current.current = {b, patch}
  async function attach(file: File, credit?: string) {
    working(true)
    warn(false)
    try {
      if (!file.size || file.size > 2300000) throw Error()
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = reader.onabort = reject
        reader.readAsDataURL(file.slice(0, file.size, mime(b.kind)))
      })
      if (!validRecording(b.kind, src)) throw Error()
      if (audio) {
        const {decodeTrack} = await import('../video/motionAudio')
        await decodeTrack(file)
      } else {
        const {localVideo, releaseVideo} = await import('../video/clipPreview')
        const el = await localVideo(file)
        releaseVideo(el)
      }
      const latest = current.current
      if (!input.current || scope !== localNamespace() || latest.b.id !== b.id || latest.b.kind !== b.kind) return
      const caption = [latest.b.caption, credit].filter(Boolean).join(' · ')
      if (caption.length > 1000) throw Error()
      latest.patch({src, caption, url: undefined})
    } catch { warn(true) } finally { working(false) }
  }
  return <fieldset disabled={busy}>
    <legend>{t('Offline playback','Lecture hors ligne')} · {format}</legend>
    <small>{t('Up to 2.3 MB · 4 MiB per document. Only include clips you may copy.',
      '2,3 Mo maximum · 4 Mio par document. Vérifiez vos droits de copie.')}</small>
    {b.src && <ExcerptPlayer b={b}/>}
    <input hidden type="file" ref={input} accept={mime(b.kind)} onChange={e=>{
      const file=e.target.files?.[0]
      e.target.value=''
      if (file) void attach(file)
    }}/>
    <div className="ab-controls">
      <button type="button" onClick={()=>input.current?.click()}>{b.src?t('Replace','Remplacer'):t('Attach','Joindre')} {format}</button>
      <button type="button" onClick={async()=>{
        try {
          const rows = await library()
          if (scope === localNamespace()) show(rows.filter(r=>r.file.type===mime(b.kind) && r.file.size<=2300000))
        } catch { warn(true) }
      }}>{t('From History','Depuis l’historique')}</button>
      {b.src && <button type="button" onClick={()=>patch({src:undefined})}>{t('Remove clip','Retirer l’extrait')}</button>}
    </div>
    {items?.map(item=><button type="button" key={item.id} onClick={()=>attach(item.file,item.credit)}>
      {labelFor(item,fr)} · {item.engine.licence} · {item.credit}
    </button>)}
    {items?.length===0 && <small>{t('No compatible clips.','Aucun extrait compatible.')}</small>}
    {error && <small role="alert">{t('Check size, codec and caption length.','Vérifiez la taille, le codec et la longueur de la légende.')}</small>}
  </fieldset>
}
