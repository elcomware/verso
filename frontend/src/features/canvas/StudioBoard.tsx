import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ArrowUpRight,Scan,X,GalleryHorizontalEnd,Plus} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'
import {formatInfo,type Project} from '../projects/model'
import {pageForSize} from '../projects/copyVariants'
import {Preview} from '../rendering/Preview'
import {boardGeometry,boardNext,boardZoom,boardGap,boardPadding} from './studioBoard'
import './studioBoard.css'

// Overview is an actual same-format project board. It intentionally does not
// allow inline layer editing, independent artboard sizes or free placement yet.
// Opening a page uses the existing canonical Focus canvas.
export function StudioBoard({project,active,scope,close,openPage,reorder,addPage}:{
  project:Project;active:string;scope?:string;close:()=>void;openPage:(pageId:string)=>void;reorder?:()=>void;addPage?:(afterId:string)=>void
}){
  const modal=useModalFocus(), viewport=useRef<HTMLDivElement>(null)
  const cards=useRef(new Map<string,HTMLButtonElement>())
  const fr=project.locale==='fr',t=(en:string,french:string)=>fr?french:en
  const [w,h]=formatInfo(project.format)
  const [selected,select]=useState(active)
  const pages=useMemo(()=>project.pages.map(p=>pageForSize(p,project.format)),[project.pages,project.format])
  const index=Math.max(0,pages.findIndex(p=>p.id===selected))
  const id=pages[index]?.id
  const key=scope&&!scope.includes('.pending.')?'verso.studio-board.v1.'+scope+'.'+project.id:undefined
  const [zoom,setZoom]=useState(()=>{
    try{return key?boardZoom(Number(localStorage.getItem(key)??1)):1}catch{return 1}
  })
  const [area,measure]=useState({width:1200,height:780})
  const [panning,showPan]=useState(false)
  const drag=useRef<{id:number;x:number;y:number;left:number;top:number}|undefined>(undefined)
  const [space,holdSpace]=useState(false)
  const held=useRef(false)
  useLayoutEffect(()=>{
    const node=viewport.current!
    const resize=new ResizeObserver(([entry])=>measure({width:entry.contentRect.width,height:entry.contentRect.height}))
    resize.observe(node)
    return ()=>resize.disconnect()
  },[])
  useEffect(()=>{if(key)try{localStorage.setItem(key,String(zoom))}catch{}},[key,zoom])
  const fit=boardGeometry(pages.length,w,h,area.width,area.height)
  const width=fit.width*zoom,height=fit.height*zoom
  function choose(n:number,focus=false){
    const p=pages[n]
    if(!p)return
    select(p.id)
    if(focus)requestAnimationFrame(()=>{
      const card=cards.current.get(p.id)
      card?.focus({preventScroll:true})
      card?.scrollIntoView({block:'nearest',inline:'nearest'})
    })
  }
  function endPan(){
    const node=viewport.current,pointer=drag.current?.id
    drag.current=undefined;showPan(false)
    if(pointer!==undefined&&node?.hasPointerCapture(pointer))node.releasePointerCapture(pointer)
  }
  function resetSpace(){held.current=false;holdSpace(false);endPan()}
  useEffect(()=>{
    window.addEventListener('blur',resetSpace)
    window.addEventListener('keyup',resetKey)
    function resetKey(e:KeyboardEvent){if(e.code==='Space')resetSpace()}
    return ()=>{window.removeEventListener('blur',resetSpace);window.removeEventListener('keyup',resetKey)}
  },[])
  function fitBoard(){setZoom(1);requestAnimationFrame(()=>viewport.current?.scrollTo({left:0,top:0,behavior:'instant'}))}
  function open(id:string|undefined){if(id&&project.pages.some(p=>p.id===id))openPage(id)}
  useLayoutEffect(()=>{
    // The canonical editor sets active only after a genuine create/order
    // operation. Local Board browsing never changes the actual Focus page.
    select(active)
    const card=cards.current.get(active)
    card?.focus({preventScroll:true})
    const raf=requestAnimationFrame(()=>card?.scrollIntoView({block:'nearest',inline:'nearest'}))
    return ()=>cancelAnimationFrame(raf)
  },[active])
  return <dialog ref={modal} className="studio-board" aria-label={t('Studio board','Planche de création')} onCancel={close}
    onKeyDown={e=>{
      if(e.code==='Space'&&!e.repeat&&e.target===viewport.current){e.preventDefault();held.current=true;holdSpace(true)}
      if(e.key==='Escape')resetSpace()
    }}>
    <header className="studio-board-head">
      <div><strong>{t('Studio board','Planche de création')}</strong><small>{project.name}</small></div>
      {addPage&&<button type="button" data-access="action.canvas.add_page" title={t('Add page','Ajouter une page')}
        aria-label={t('Add page','Ajouter une page')} disabled={!id} onClick={()=>{if(id)addPage(id)}}><Plus/>{t('Add page','Ajouter une page')}</button>}
      {reorder&&pages.length>1&&<button type="button" onClick={reorder}><GalleryHorizontalEnd/>{t('Reorder pages','Réorganiser les pages')}</button>}
      <button type="button" className="studio-board-close" title={t('Close','Fermer')} aria-label={t('Close','Fermer')} onClick={close}><X/></button>
    </header>
    <div className="studio-board-toolbar">
      <span>{pages.length} {pages.length===1?t('page','page'):t('pages','pages')} · {w} × {h} px</span>
      <div className="studio-board-zoom">
        <input type="range" min={.6} max={3} step={.05} value={zoom}
          aria-label={t('Board magnification','Grossissement de la planche')} aria-valuetext={Math.round(zoom*100)+'%'}
          onChange={e=>setZoom(boardZoom(e.target.valueAsNumber))}/>
        <output>{Math.round(zoom*100)}%</output>
        <button type="button" title={t('Fit board','Ajuster la planche')} onClick={fitBoard}><Scan/>{t('Fit','Ajuster')}</button>
      </div>
    </div>
    <div className="studio-board-viewport" ref={viewport} tabIndex={0}
      aria-label={t('Board viewport · drag empty space to pan','Vue de la planche · déplacer le fond pour naviguer')}
      data-panning={panning||space||undefined}
      onPointerDown={e=>{
        if(e.pointerType==='touch'||(!held.current&&e.button!==1&&(e.button!==0||(e.target as Element).closest('button'))))return
        e.preventDefault()
        const node=e.currentTarget
        if(!node.hasPointerCapture(e.pointerId))node.setPointerCapture(e.pointerId)
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:node.scrollLeft,top:node.scrollTop};showPan(true)
      }}
      onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;e.preventDefault()
        e.currentTarget.scrollLeft=d.left+d.x-e.clientX;e.currentTarget.scrollTop=d.top+d.y-e.clientY}}
      onPointerUp={endPan} onPointerCancel={resetSpace} onLostPointerCapture={()=>{drag.current=undefined;showPan(false)}}
      onKeyDown={e=>{
        if(e.target!==e.currentTarget)return
        if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
          e.preventDefault()
          e.currentTarget.scrollBy({left:e.key==='ArrowLeft'?-64:e.key==='ArrowRight'?64:0,top:e.key==='ArrowUp'?-64:e.key==='ArrowDown'?64:0})
        }
      }}>
      <div className="studio-board-sheet" style={{gridTemplateColumns:`repeat(${fit.columns},${width}px)`,gap:boardGap,padding:boardPadding}}>
        {pages.map((page,n)=>{
          const name=page.frame?.name||page[project.locale].title.trim()||t('Page','Page')+' '+(n+1)
          return <button type="button" key={page.id} data-board-page={page.id}
            className="studio-board-card" aria-pressed={page.id===id}
            aria-label={t('Page ','Page ')+(n+1)+' · '+name} title={'Page '+(n+1)}
            ref={node=>{if(node)cards.current.set(page.id,node);else cards.current.delete(page.id)}}
            tabIndex={page.id===id?0:-1}
            onClick={()=>choose(n)}
            onDoubleClick={()=>open(page.id)}
            onKeyDown={e=>{
              if(e.altKey||e.ctrlKey||e.metaKey)return
              if(e.key==='Enter'){e.preventDefault();open(page.id);return}
              const next=boardNext(n,pages.length,fit.columns,e.key)
              if(next!==undefined){e.preventDefault();choose(next,true)}
            }}>
            <div className="studio-board-label"><strong title={name}>{n+1} · {name}</strong></div>
            <span className="studio-artboard" style={{width,height}}>
              <Preview p={page} format={project.format} lang={project.locale} scale={.6} lazy={pages.length>8} still/>
            </span>
          </button>
        })}
      </div>
    </div>
    <footer>
      <small role="status">{t('Selected page','Page sélectionnée')} {index+1} / {pages.length}</small>
      <small className="studio-board-help">
        <span className="studio-board-help-desktop">{t('Choose a page, then open it to edit layers in Focus. Drag the empty board to pan.','Choisissez une page, puis ouvrez-la pour modifier les calques. Déplacez le fond pour naviguer.')}</span>
        <span className="studio-board-help-mobile">{t('Scroll to browse pages, then open to edit.','Faites défiler puis ouvrez une page pour la modifier.')}</span>
      </small>
      <button type="button" className="studio-board-open" disabled={!id} onClick={()=>open(id)}>{t('Open in Focus','Ouvrir en mode création')}<ArrowUpRight/></button>
    </footer>
  </dialog>
}
