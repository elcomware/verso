import { useEffect, useRef, useState } from 'react'
import { File } from 'lucide-react'
import type { Project } from '../projects/model'
import { request } from '../projects/project'
import { Preview } from '../rendering/Preview'

type Cover = Pick<Project,'format'|'locale'> & {page:Project['pages'][number]}
type Props = {
  id: string
  revision: number
  url: string
  active: boolean
  preview?: Project
}

// History can contain many multi-page projects. Only materialize a cover when
// visible, share the selected version's request, and release it off screen.
export function HistoryThumbnail({id,revision,url,active,preview}:Props) {
  const ref=useRef<HTMLSpanElement>(null)
  const [visible,show]=useState(false)
  const [cover,set]=useState<Cover>()
  useEffect(()=>{
    if(!('IntersectionObserver' in window)){show(true);return}
    const observer=new IntersectionObserver(([entry])=>show(entry.isIntersecting))
    observer.observe(ref.current!)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if(!visible){set(undefined);return}
    if(cover)return
    const controller=new AbortController()
    const {signal}=controller
    function read(doc:Project){
      if(!signal.aborted&&doc.id===id&&doc.revision===revision&&doc.pages?.[0])
        set({page:doc.pages[0],format:doc.format,locale:doc.locale})
    }
    if(active){if(preview)read(preview)}
    else request<Project>(url,{signal}).then(read).catch(()=>{})
    return ()=>controller.abort()
  },[id,revision,url,active,preview,visible,cover])
  return <span className="history-thumb" ref={ref} aria-hidden="true">
    {cover ? <Preview p={cover.page} format={cover.format} lang={cover.locale} scale={0.1} still/> : <File size={16}/>}
  </span>
}
