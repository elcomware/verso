import { useEffect, useMemo, useRef, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { useTemplateColours } from '../brand/TemplateColours'
import { templateColours } from '../brand/templatePalette'
import type { Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { canOpenCollection, carouselKeys, openCollection, slideCover, type CarouselKey } from './collections'

type Albums = Partial<Record<CarouselKey,Project>>
// A single decoded project supplies every slide of an album. Locked templates
// use the public thumbnails, even with the brand preview switched on.
export function useCovers(visible=true){
  const {enabled,brand}=useTemplateColours()
  const rights=usePolicy()
  const current=useRef(rights);current.current=rights
  const locale=rights.fr?'fr':'en'
  const [sources,set]=useState<Albums>({})
  // Reload only if the language or set of permitted albums changes.
  const active=visible&&(enabled||rights.fr)
    ?carouselKeys.filter(key=>canOpenCollection(key,rights)).join(','):''
  useEffect(()=>{
    let live=true
    if(!active){set({});return}
    const keys=active.split(',') as CarouselKey[]
    void Promise.all(keys.map(async key=>{
      const doc=await openCollection(key,current.current,()=>current.current).catch(()=>undefined)
      return [key,doc] as const
    })).then(entries=>{if(live)set(Object.fromEntries(entries))})
    return ()=>{live=false}
  },[active,locale])
  const albums=useMemo(()=>{
    const result:Albums={}
    for(const key of carouselKeys){
      const source=sources[key]
      if(source?.locale===locale&&canOpenCollection(key,rights))
        result[key]=templateColours(source,enabled?brand:null)
    }
    return result
  },[sources,locale,active,enabled,brand])
  return function cover(key:CarouselKey,page:number,scale=.25,alt=''){
    const doc=albums[key]
    const p=doc?.pages[page]
    return p&&doc ? <Preview p={p} format={doc.format} lang={doc.locale} scale={scale} description={alt}/> :
      <img loading="lazy" src={slideCover(key,page)} alt={alt}/>
  }
}
