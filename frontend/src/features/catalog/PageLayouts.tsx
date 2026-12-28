import { useEffect, useRef, useState } from 'react'
import { FilePlus2, LockKeyhole } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { accessLabel, canReuseLayers, entitled } from '../creative/access'
import { BrandChoice, useTemplateColours } from '../brand/TemplateColours'
import { pageColours } from '../brand/templatePalette'
import { useCovers } from '../creative/CarouselPreview'
import { carouselNames, openCollection } from '../creative/collections'
import { formatInfo, layoutFormat, type Format } from '../projects/formats'
import type { Page } from '../projects/model'
import { validLayers } from '../layers/layers'
import './pageLayouts.css'

const books = [
  {key:'violet', name:carouselNames.violet, pages:5},
  {key:'coral', name:carouselNames.coral, pages:4},
] as const

// Fit the original square into the current page, preserving the physical
// aspect ratio of badges, photo frames and all editable text.
function fit(page: Page, format: Format): Page {
  const [w,h]=formatInfo(format)
  if (w===h) return page
  const sx=Math.min(1,h/w), sy=Math.min(1,w/h)
  const scale=Math.min(1,1.08*h/w)
  const banner=layoutFormat(format)==='cover'
  return {...page,layers:page.layers?.map(l=>({
    ...l,
    x:(1-sx)/2+(l.x??0)*sx, y:(1-sy)/2+(l.y??0)*sy,
    w:l.w===undefined?undefined:Math.max(.01,l.w*sx),
    h:l.h===undefined?undefined:Math.max(.001,l.h*sy),
    size:l.size===undefined?undefined:Math.max(8,Math.min(400,l.size*sx/(l.field==='title' && banner ? .36 : scale))),
    tracking:l.tracking===undefined?undefined:l.tracking*sx,
  }))}
}

type Props = { format:Format; blank:()=>void; apply:(page:Page)=>void; plan:()=>void }

export function PageLayouts(props:Props) {
  const rights=usePolicy(), cover=useCovers()
  const {enabled,brand}=useTemplateColours()
  const t=(en:string,fr:string)=>rights.fr?fr:en
  const active=useRef({rights,props})
  active.current={rights,props}
  const [waiting,wait]=useState(false)
  const [failed,error]=useState(false)
  const mounted=useRef(false)
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
  const writable=rights.can('projects.write')
  async function choose(book:typeof books[number],i:number) {
    if(!entitled(book.name,rights)) return props.plan()
    wait(true)
    error(false)
    try {
      const doc=await openCollection(book.key,rights)
      if(!mounted.current) return
      const {rights:now,props:latest}=active.current
      if(!entitled(book.name,now)) return latest.plan()
      const page=doc?.pages[i]
      if(!page || !now.enabled('tool.templates') || !now.can('assets.read') ||
        !canReuseLayers(page.layers??[],now)) return error(true)
      const fitted=fit(enabled&&brand?pageColours(page,brand):page,latest.format)
      if(!validLayers(fitted)) return error(true)
      latest.apply(fitted)
    } catch { if(mounted.current) error(true) }
    finally { if(mounted.current) wait(false) }
  }
  return <div className="page-layouts">
    <BrandChoice compact/>
    <button type="button" className="lineBtn" disabled={!writable||waiting} onClick={props.blank}>
      <FilePlus2/>{t('Blank canvas','Page vierge')}
    </button>
    {waiting&&<p role="status">{t('Preparing page…','Préparation de la page…')}</p>}
    {failed&&<p role="alert">{t('This page could not be added.','Impossible d’ajouter cette page.')}</p>}
    {books.map(book=>{
      const locked=!entitled(book.name,rights)
      return <section key={book.key}>
        <h3 className="eyebrow">{book.name}</h3>
        {locked&&<p><LockKeyhole size={13}/> {accessLabel(book.name,rights)}</p>}
        <div className="gallery">{Array.from({length:book.pages},(_,i)=>
          <button type="button" key={i} className="tile" disabled={waiting||!writable}
            aria-label={book.name+' · Page '+(i+1)+' · '+accessLabel(book.name,rights)}
            onClick={()=>void choose(book,i)}>
            {cover(book.key,i,.18)}
            <span>Page {i+1}</span>
          </button>)}
        </div>
      </section>
    })}
  </div>
}
