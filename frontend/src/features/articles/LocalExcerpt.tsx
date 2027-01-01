import { usePolicy } from '../../app/Policy'
import { useModalFocus } from '../../ui/useModalFocus'
import { Generate, type Mode } from '../ai/Generate'
import { useEffect, useRef, useState } from 'react'
import { localNamespace } from '../../adapters/platform'
import { decodeFile, labelFor, library, type Creation } from '../media/recordingLibrary'
import { validRecording } from './recording'
import type { Block } from './articleText'

const mime = (kind: string) => kind === 'audio' ? 'audio/wav' : 'video/mp4'

export function ExcerptPlayer({ b,metadata=false }: { b: Block; metadata?:boolean }) {
  const [url, set] = useState('')
  useEffect(() => {
    if (!validRecording(b.kind, b.src)) return
    const file = decodeFile(b.src.split(',')[1], mime(b.kind), b.kind === 'audio' ? 'audio' : 'video')
    const object = URL.createObjectURL(file)
    set(object)
    return () => URL.revokeObjectURL(object)
  }, [b.kind, b.src])
  const Player = b.kind === 'audio' ? 'audio' : 'video'
  return url ? <Player controls playsInline preload={metadata?'metadata':'none'} style={{maxWidth:'100%'}} aria-label={b.alt} src={url}/> : null
}

export function LocalExcerpt({ b, fr, patch, loading }: {
  loading?: (value:boolean)=>void
  b: Block; fr: boolean; patch: (change: Partial<Block>) => void
}) {
  const rights=usePolicy()
  const [generate,open]=useState(false)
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
    loading?.(true)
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
      const caption = [...new Set([latest.b.caption, credit].filter(Boolean))].join(' · ')
      if (caption.length > 1000) throw Error()
      latest.patch({src, caption, url: undefined})
    } catch { warn(true) } finally { working(false); loading?.(false) }
  }
  return <>
  {generate&&<VoiceDialog fr={fr} close={()=>open(false)} use={async item=>{
    if(scope!==localNamespace()||item.engine.kind!=='voice'||item.file.type!=='audio/wav'||item.file.size>2300000)
      throw Error(t('Choose a WAV up to 2.3 MB.','Choisissez un WAV de 2,3 Mo maximum.'))
    open(false)
    await attach(item.file,item.credit)
  }}/>}
  <fieldset disabled={busy}>
    <legend>{t('Offline playback','Lecture hors ligne')} · {format}</legend>
    <small>{t('Up to 2.3 MB · 4 MiB per document. Only include clips you may copy.',
      '2,3 Mo maximum · 4 Mio par document. Vérifiez vos droits de copie.')}</small>
    {b.src && <ExcerptPlayer b={b} metadata={!!loading}/>}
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
      {audio&&loading&&rights.enabled('video')&&<button type="button" onClick={()=>{
        if(rights.requireAccess('ai')&&rights.requireAccess('video.audio'))open(true)
      }}>{t('Generate voice','Générer une voix')}</button>}
      {b.src && <button type="button" onClick={()=>patch({src:undefined})}>{t('Remove clip','Retirer l’extrait')}</button>}
    </div>
    {items?.map(item=><button type="button" key={item.id} onClick={()=>attach(item.file,item.credit)}>
      {labelFor(item,fr)} · {item.engine.licence} · {item.credit}
    </button>)}
    {items?.length===0 && <small>{t('No compatible clips.','Aucun extrait compatible.')}</small>}
    {error && <small role="alert">{t('Check size, codec and caption length.','Vérifiez la taille, le codec et la longueur de la légende.')}</small>}
  </fieldset></>
}

function VoiceDialog({fr,close,use}:{fr:boolean;close:()=>void;use:(item:Creation)=>Promise<void>}){
  const ref=useModalFocus()
  const [mode,change]=useState<Mode>('generate')
  return <dialog ref={ref} className="wr-voice-dialog" aria-label={fr?'Générer une voix':'Generate voice'}
    onCancel={e=>{e.preventDefault();e.stopPropagation();close()}}>
    <button type="button" onClick={close}>{fr?'Retour à l’extrait':'Back to excerpt'}</button>
    <Generate scope="excerpt" initialKind="voice" mode={mode} change={change} fr={fr} insert={use}/>
  </dialog>
}
