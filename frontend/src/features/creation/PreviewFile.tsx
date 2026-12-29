import { useEffect, useState } from 'react'
import { AudioLines } from 'lucide-react'
import type { Creation } from '../media/recordingLibrary'

export function PreviewFile({ item, compact=false }: {item:Creation; compact?:boolean}) {
  const [url,src]=useState('')
  useEffect(()=>{
    const target=URL.createObjectURL(item.file)
    src(target)
    return ()=>URL.revokeObjectURL(target)
  },[item.file])
  if(!url)return null
  switch(item.engine.kind){
    case 'image':return <img src={url} alt={item.engine.model}/>
    case 'video':return <video src={url} controls={!compact} playsInline muted={compact} preload="metadata"/>
    default:return compact?<AudioLines/>:<audio src={url} controls preload="metadata"/>
  }
}
