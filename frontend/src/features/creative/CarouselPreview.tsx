import { useEffect, useMemo, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { useTemplateColours } from '../brand/TemplateColours'
import { templateColours } from '../brand/templatePalette'
import type { Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { entitled } from './access'
import { carouselNames, openCollection, slideCover } from './collections'

type Album=keyof typeof carouselNames
// The gallery and page picker share one decoded source per album. A locked
// collection uses its public cover and never asks for the original artwork.
function useAlbum(album:Album) {
  const {enabled,brand}=useTemplateColours()
  const rights=usePolicy()
  const active=enabled&&entitled(carouselNames[album],rights)&&rights.can('assets.read')&&
    rights.can('projects.write')&&rights.enabled('tool.graphics')&&rights.enabled('tool.templates')
  const [source,set]=useState<Project>()
  useEffect(()=>{
    let live=true
    if(!active)set(undefined)
    else void openCollection(album,rights).then(result=>{if(live)set(result)}).catch(()=>{if(live)set(undefined)})
    return ()=>{live=false}
  },[active,album,rights.fr])
  return useMemo(()=>active&&source?templateColours(source,brand):undefined,[active,source,brand])
}
export function useCovers(){
  const violet=useAlbum('violet'),coral=useAlbum('coral')
  return function cover(key:Album,page:number,scale=.25,alt=''){
    const doc=key==='violet'?violet:coral
    const p=doc?.pages[page]
    return p&&doc ? <Preview p={p} format="square" lang={doc.locale} scale={scale} description={alt}/> :
      <img loading="lazy" src={slideCover(key,page)} alt={alt}/>
  }
}
