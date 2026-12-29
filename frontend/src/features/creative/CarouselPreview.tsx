import { useEffect, useMemo, useRef, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { useTemplateColours } from '../brand/TemplateColours'
import { templateColours } from '../brand/templatePalette'
import type { Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { canOpenCollection, openCollection, slideCover, type CarouselKey } from './collections'

// The gallery and page picker share one decoded source per album. A locked
// collection uses its public cover and never asks for the original artwork.
function useAlbum(album:CarouselKey,visible:boolean) {
  const {enabled,brand}=useTemplateColours()
  const rights=usePolicy()
  const current=useRef(rights);current.current=rights
  // The light thumbnails show English copy. Render the editable French
  // original for authorised creators even with brand colours switched off.
  const active=visible&&(enabled||rights.fr)&&canOpenCollection(album,rights)
  const [source,set]=useState<Project>()
  useEffect(()=>{
    let live=true
    if(!active)set(undefined)
    else void openCollection(album,rights,()=>current.current)
      .then(result=>{if(live)set(result)}).catch(()=>{if(live)set(undefined)})
    return ()=>{live=false}
  },[active,album,rights.fr])
  const locale=rights.fr?'fr':'en'
  return useMemo(()=>active&&source?.locale===locale?templateColours(source,enabled?brand:null):undefined,
    [active,source,locale,enabled,brand])
}
export function useCovers(visible=true){
  const albums:Record<CarouselKey,Project|undefined>={
    violet:useAlbum('violet',visible),coral:useAlbum('coral',visible),indigo:useAlbum('indigo',visible),
  }
  return function cover(key:CarouselKey,page:number,scale=.25,alt=''){
    const doc=albums[key]
    const p=doc?.pages[page]
    return p&&doc ? <Preview p={p} format="square" lang={doc.locale} scale={scale} description={alt}/> :
      <img loading="lazy" src={slideCover(key,page)} alt={alt}/>
  }
}
