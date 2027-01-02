import { useEffect, useRef, useState } from 'react'
import { FileText, Bookmark } from 'lucide-react'
import { request, type PreviewLookup } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { Preview } from '../rendering/Preview'
import type { LibraryItem } from './projectLibrary'

export function SmallCover({
  item,
  workspace,
  previewOf,
}: {
  item: Summary
  workspace: string
  previewOf?: PreviewLookup
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, show] = useState(false)
  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      show(true)
      return
    }
    const view = new IntersectionObserver(([entry]) => show(entry.isIntersecting), {
      rootMargin: '100px',
    })
    view.observe(ref.current!)
    return () => view.disconnect()
  }, [])
  return (
    <span ref={ref} className="recent-cover small-cover" aria-hidden="true">
      {visible && (
        <RecentCover
          item={{ ...item, contentType: item.contentType ?? 'poster' }}
          workspace={workspace}
          previewOf={previewOf}
        />
      )}
    </span>
  )
}

export function RecentCover({
  item,
  workspace,
  previewOf,
  compact = false,
  scale,
  browse = false,
}: { item: LibraryItem } & { workspace: string; previewOf?: PreviewLookup; compact?:boolean; scale?:number; browse?:boolean }) {
  const [doc, set] = useState<Project>()
  useEffect(() => {
    if (item.document || !previewOf) return
    const ac = new AbortController()
    const row = { ...item, contentType: undefined }
    const cached = previewOf?.(row, workspace)
    if (cached) set(cached)
    else
      request<Project>('/' + encodeURIComponent(item.id), { signal: ac.signal })
        .then((p) => {
          if (!ac.signal.aborted && p.id === item.id) set(p)
        })
        .catch(() => {})
    return () => ac.abort()
  }, [item.id, item.revision, workspace, previewOf])
  if(item.document?.cover)return <img src={item.document.cover} alt="" style={browse?{objectPosition:item.document.kind==='book'?'center top':'center'}:undefined} onLoad={e=>{e.currentTarget.dataset.rendered='true'}}/>
  return doc?.id===item.id && doc.pages[0] ? (
    <Preview p={doc.pages[0]} format={doc.format} lang={doc.locale} scale={scale} still browse={browse} />
  ) : compact ? <Bookmark size={15} aria-hidden="true"/> : (
    <span className="recent-paper">
      <FileText />
      {item.document?.excerpt || item.name}
    </span>
  )
}
