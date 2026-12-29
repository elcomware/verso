import { type Ref, useImperativeHandle, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { articleBook } from './articleBook'
import { articleIssue } from './articleText'
import type { Article } from './articlePlan'
import { bookCoverSVG, coverSize } from './bookCover'
import './bookPreview.css'

type View='pages'|'spread'|'back'|'front'
type Stop={id:string;title:string}

// Read the generated offline document. Page breaks are editorial choices.
// The physical page count is decided by the print engine, never guessed here.
export type PreviewActions={reveal:(index:number,anchor?:string)=>void}
export function BookPreview({a,fr,actions}:{a:Article;fr:boolean;actions?:Ref<PreviewActions>}) {
  const t=(en:string,f:string)=>fr?f:en
  const [view,setView]=useState<View>('pages')
  const [zoom,setZoom]=useState(100)
  const [stops,setStops]=useState<Stop[]>([])
  const [index,setIndex]=useState(0)
  const frame=useRef<HTMLIFrameElement>(null)
  const unsubscribe=useRef<()=>void>(undefined)
  useEffect(()=>()=>unsubscribe.current?.(),[])
  const cover=a.layout?.cover
  const paper=a.layout?.paper||'A4'
  const size=coverSize(paper,cover?.spineMM||0)
  const pages=view==='pages'||!cover
  const issue=articleIssue(a.blocks,fr,true)
  const html=useMemo(()=>issue?'':articleBook(a,fr),[a,fr,issue])
  const art=useMemo(()=>cover&&view!=='pages'?'data:image/svg+xml;charset=utf-8,'+
    encodeURIComponent(bookCoverSVG(cover,a.title,a.layout?.author||'',paper,view)):'',[a,paper,view])
  const labels={pages:'Pages',front:t('Front','Avant'),back:t('Back','Arrière'),spread:t('Spread','Déplié')}
  const names={pages:t('Book pages','Pages du livre'),front:t('Front cover','Première de couverture'),
    back:t('Back cover','Quatrième de couverture'),spread:t('Cover spread','Couverture dépliée')}
  function jump(to:number){
    const doc=frame.current?.contentDocument
    if(!doc||!stops[to])return
    const top=doc.getElementById(stops[to].id)?.getBoundingClientRect().top||0
    doc.documentElement.scrollTop=to===0?0:doc.documentElement.scrollTop+top-16
    setIndex(to)
  }
  useImperativeHandle(actions,()=>({
    reveal(index,anchor){
      setView('pages')
      requestAnimationFrame(()=>{
        const doc=frame.current?.contentDocument
        if(!doc)return
        const node=anchor&&doc.getElementById(anchor)
        // Older unstyled books have one top-level node per block.
        const target=node||doc.querySelectorAll('article > :not(header,nav,section), article > section > *')[index]
        if(target)target.scrollIntoView({block:'start',inline:'nearest'})
      })
    },
  }))
  function readStops(){
    unsubscribe.current?.()
    const doc=frame.current?.contentDocument
    if(!doc)return
    const nodes=Array.from(doc.querySelectorAll<HTMLElement>('#contents,section[id],#bookmarks'))
    const titles=new Map(Array.from(doc.querySelectorAll<HTMLAnchorElement>('nav[aria-labelledby="contents"] a'),
      a=>[a.hash.slice(1),[a.previousElementSibling?.textContent,a.textContent].filter(Boolean).join(' · ')]))
    const links=nodes.map(node=>({id:node.id,title:titles.get(node.id)||node.querySelector('h2')?.textContent||node.textContent||''}))
    setStops([{id:'',title:t('Title page','Page de titre')},...links])
    setIndex(0)
    // One bounded lookup per frame even in a long book. Script execution in
    // the document remains disabled. Only the parent controls navigation.
    let tick=0
    const sync=()=>{
      if(tick)return
      tick=requestAnimationFrame(()=>{
        let first=0,last=nodes.length
        while(first<last){
          const mid=(first+last)>>1
          if(nodes[mid].getBoundingClientRect().top<=20)first=mid+1
          else last=mid
        }
        if(doc.documentElement.scrollHeight>doc.documentElement.clientHeight&&
          doc.documentElement.scrollTop+doc.documentElement.clientHeight>=doc.documentElement.scrollHeight-2)first=nodes.length
        setIndex(first)
        tick=0
      })
    }
    doc.addEventListener('scroll',sync,{passive:true})
    unsubscribe.current=()=>{doc.removeEventListener('scroll',sync);cancelAnimationFrame(tick)}
  }
  return <div className="bk-preview">
    <div className="bk-review-bar">
      {cover&&<div role="group" aria-label={t('Book view','Vue du livre')} className="bk-views">
        {(['pages','front','spread','back'] as const).map(id=>
          <button key={id} type="button" title={names[id]} aria-pressed={view===id}
            onClick={()=>{setView(id);setZoom(100)}}>{labels[id]}</button>)}
      </div>}
      {pages&&stops.length>1&&<div className="bk-jump">
        <button type="button" aria-label={t('Previous heading','Titre précédent')} title={t('Previous heading','Titre précédent')}
          disabled={index===0} onClick={()=>jump(index-1)}><ChevronLeft size={15}/></button>
        <select aria-label={t('Go to heading','Aller au titre')} value={index} onChange={e=>jump(+e.target.value)}>
          {stops.map((stop,k)=><option key={stop.id} value={k}>{stop.title}</option>)}
        </select>
        <button type="button" aria-label={t('Next heading','Titre suivant')} title={t('Next heading','Titre suivant')}
          disabled={index===stops.length-1} onClick={()=>jump(index+1)}><ChevronRight size={15}/></button>
      </div>}
      <small>{paper} · {view==='spread'?size.width:size.trim} × {size.height} mm</small>
      <select aria-label={t('Preview zoom','Zoom de l’aperçu')} value={zoom} onChange={e=>setZoom(+e.target.value)}>
        {[75,100,125,150,200].map(z=><option key={z} value={z}>{z}%</option>)}
      </select>
    </div>
    <div className="bk-review-window" data-pages={pages}>
      {!issue&&<iframe ref={frame} title={names.pages} sandbox="allow-same-origin" srcDoc={html}
        hidden={!pages} onLoad={readStops} style={{width:10000/zoom+'%',height:10000/zoom+'%',transform:'scale('+zoom/100+')'}}/>}
      {issue&&pages&&<p role="status">{issue}</p>}
      {!pages&&<div className="bk-proof" style={{width:zoom+'%',height:zoom+'%'}}>
        <img alt={names[view]} src={art} style={{aspectRatio:(view==='spread'?size.width:size.trim)/size.height}}/>
      </div>}
    </div>
  </div>
}
