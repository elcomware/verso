import {useEffect,useState} from 'react'
import {CircleAlert,HardDrive,Music2} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {localNamespace} from '../../adapters/platform'
import {packRequest,type Release,type Original} from './packMedia'

type SampleProps = { pack: Pick<Release,'revision'|'archived'>; item: Pick<Original,'id'|'mime'>; playable?: boolean; workspace?:string }

export function Sample(props: SampleProps) {
  // A new item must never render the previous item's blob, even before effect cleanup.
  const { pack, item } = props
  return <SampleContent key={JSON.stringify([pack.revision, item.id, item.mime])} {...props} />
}

function SampleContent({ pack, item, playable = false, workspace }: SampleProps) {
  const { fr } = usePolicy()
  const [url, set] = useState('')
  useEffect(() => {
    let active = true
    let preview = ''
    set('')
    if (pack.archived || workspace&&workspace!==localNamespace()) return
    const path = '/preview?revision=' + encodeURIComponent(pack.revision) + '&item=' + encodeURIComponent(item.id)
    packRequest<{bytes: string}>(fr, path).then(({ bytes }) => {
      if (!active || workspace&&workspace!==localNamespace()) return
      if(typeof bytes!=='string'||!bytes||bytes.length>Math.ceil(384*1024/3)*4)throw Error('Preview too large')
      // The local web host allows media playback only from blob URLs.
      const data = Uint8Array.from(atob(bytes), c => c.charCodeAt(0))
      preview = URL.createObjectURL(new Blob([data], { type: item.mime }))
      set(preview)
    }).catch(() => { if (active) set('error') })
    return () => {
      active = false
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [pack.revision, pack.archived, item.id, item.mime, fr, workspace])
  if (pack.archived) return <HardDrive />
  if (url === 'error') return <CircleAlert aria-label={fr ? 'Aperçu indisponible' : 'Preview unavailable'} />
  if (!url) return <span aria-busy="true">…</span>
  if (item.mime === 'audio/wav') return playable ? <audio src={url} controls /> : <Music2 />
  if (item.mime === 'video/mp4') return <video src={url} playsInline preload="metadata" muted={!playable} controls={playable} />
  return <img src={url} alt="" />
}
