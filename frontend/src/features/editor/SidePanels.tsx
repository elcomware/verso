import { stageLabel } from '../video/stage3d/characterDirection'
import { usePolicy } from '../../app/Policy'
import { useLayoutKey,useLayoutReset } from './workspaceLayout'
import { PanelDock, usePosition } from './PanelDock'
import { OutlineBar, type useOutlineSections } from './OutlineBar'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Film, FolderTree, ChevronDown, ChevronRight, Funnel, Image, Shapes } from 'lucide-react'
import type { EditorProps } from '../../app/types'
import type { useCanvas } from '../canvas/Canvas'
import { content, stack } from '../layers/layers'
import { pageForSize } from '../projects/copyVariants'
import { inFolder } from '../layers/folderTree'
import type { Page } from '../projects/model'
import {groupPath,groupsOf} from '../projects/pageGroups'
import {PageGroupEditor} from './PageGroupEditor'
import { Preview } from '../rendering/Preview'
import './sidePanels.css'
import './resizeHandles.css'

export const plain = (s:string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
type Engine = ReturnType<typeof useCanvas>
export type EditorMemory = { key: string; layer: string; folder?: string }

// Keep just the current target, in memory, across changes of editing surface.
// Never put selection or a client's text in the portable project or global storage.
export function useEditorTarget(x:EditorProps, page:Page, a:Engine, writing=false) {
  const key = JSON.stringify([x.workspaceKey, x.p.id, page.id])
  const folder = a.group?.layer.folderId
  useEffect(() => {
    const old = x.target?.current
    const layers = stack(page)
    const matched = old?.key === key && layers.find(l => l.id === old.layer)
    if (matched && old?.folder && inFolder(matched, old.folder)) a.selectGroup(matched.id, old.folder)
    else if (matched) a.selectMember(matched.id)
    else if (!x.inVideo) {
      const title = layers.find(l => l.field === 'title' && !l.hidden && !l.locked)
      if (writing) {
        // Custom templates can omit the standard title. Keep a grouped
        // headline directly editable when the manuscript first opens.
        const text = title ?? layers.find(l => l.kind === 'text' && !l.hidden && !l.locked)
        if (text) a.selectMember(text.id)
      } else if (x.workflow!=='publish'&&x.p.contentType&&x.p.contentType!=='video'&&page.style===12&&
        !page.layers?.length&&!page.picture&&!page.background&&!page[x.p.locale].title&&!page[x.p.locale].body) {
        // Blank designs open on the page. The legacy text slots remain
        // available in Layers and Write without selecting an invisible title.
        a.reset()
      } else if (title) a.select(title.id)
    }
  }, [key, x.p.locale, x.p.format, writing])
  useEffect(() => {
    if (x.target && a.item) x.target.current = { key, layer: a.selection, folder }
  }, [a.selection, folder, key, !!a.item])
}

// The active page follows its ID even when a different row moves past it.
export function reorder(pages:Page[], active:number, from:number, to:number) {
  const next = pages.slice()
  if (from >= 0 && from < next.length && to >= 0 && to < next.length)
    next.splice(to, 0, ...next.splice(from, 1))
  return { pages:next, index:next.indexOf(pages[active]) }
}

export function PageOutline({x, select, move, sections, end, canvasStructure=false, currentOnly=false,hideExpandedLabel=false,commitOrder}: {
  sections: ReturnType<typeof useOutlineSections>; end?:ReactNode
  canvasStructure?:boolean; currentOnly?:boolean;hideExpandedLabel?:boolean;commitOrder?:(pages:Page[],index:number)=>void
  x:EditorProps; select:(index:number)=>void; move:(from:number,to:number)=>void
}) {
  const {p,i,inVideo:video} = x
  const cards=x.workflow==='design'&&(p.contentType==='poster'||p.contentType==='carousel')
  const fr=p.locale==='fr'
  const [term, search] = useState('')
  const [filter, setFilter] = useState('')
  const {requireAccess,can,enabled}=usePolicy()
  const keyForGroups=video?'video.reorder':'page.order'
  const [groupEditor,manageGroup]=useState(false)
  const [folded,foldGroup]=useState<string[]>([])
  const registry=useMemo(()=>groupsOf(p.pages),[p.pages])
  useEffect(()=>{manageGroup(false);foldGroup([])},[p.id])
  const commitGroups=(pages:Page[])=>{
    if(!can('projects.write')||!requireAccess(keyForGroups))return
    const index=pages.findIndex(g=>g.id===p.pages[i]?.id)
    if(index<0)return
    if(commitOrder)commitOrder(pages,index)
    else {x.edit({pages});x.select(index)}
  }
  const {expanded,onExpand}=sections.pages
  const fill=!sections.layers.expanded
  const rows = useRef<HTMLDivElement>(null)
  const label = video ? (fr?'Scènes':'Scenes') : 'Pages'
  const unit = video ? (fr?'Scène':'Scene') : 'Page'
  const kinds = [
    {id:'', name:fr?'Tout':'All', icon:Funnel},
    {id:'art', name:fr?'Dessin':'Art', icon:Shapes},
    {id:'photo', name:'Photo', icon:Image},
    {id:'video', name:fr?'Vidéo':'Video', icon:Film},
  ]
  const kind = kinds.find(k=>k.id===filter) ?? kinds[0]
  const typeLabel = video ? (fr?'Type de scène':'Scene type') : (fr?'Type de page':'Page type')
  const hint = fr?'Rechercher dans '+label:'Search '+label
  const needle = plain(term.trim())
  // Keep the list cheap while typing in a title. Only walk other pages’
  // layers when search, media filtering or a missing title requires it.
  const list = useMemo(() => {
    if (!expanded) return []
    const found: {page:Page; n:number; title:string}[] = []
    p.pages.forEach((source,n) => {
      if(currentOnly&&n!==i)return
      const page=pageForSize(source,p.format)
      let title=page[p.locale].title.trim()
      if (!title || (!currentOnly&&(needle || filter))) {
        const layers=stack(page).filter(l=>!l.hidden)
        if (!currentOnly&&filter) {
          const type=page.timing?.source || page.timing?.stage ? 'video' : page.picture || layers.some(l=>l.kind==='image') ? 'photo' : 'art'
          if (filter!==type) return
        }
        if (!title || (!currentOnly&&needle)) {
          const words=layers.filter(l=>l.kind==='text').map(l=>content(page,l,p.locale).trim()).filter(Boolean)
          title=title || words[0] || (page.timing?.stage ? stageLabel(page.timing.stage,fr) : unit+' '+(n+1))
          if (!currentOnly&&needle && !plain([unit,n+1,title,...words,...groupPath(page).map(g=>g.name)].join(' ')).includes(needle)) return
        }
      }
      found.push({page,n,title})
    })
    return found
  }, [p.pages,p.format,p.locale,unit,needle,filter,expanded,currentOnly,i])
  const visible:ReactNode[]=[]
  const seen=new Set<string>()
  let previous:string[]=[]
  const finding=!!needle||!!filter
  const activePath=groupPath(p.pages[i]??p.pages[0])
  for(const entry of list){
    const path=currentOnly?[]:groupPath(entry.page)
    const ids=path.map(g=>g.id)
    let common=0
    while(common<ids.length&&ids[common]===previous[common])common++
    for(let depth=common;depth<path.length;depth++){
      const group=path[depth]
      if(!finding&&path.slice(0,depth).some(g=>folded.includes(g.id)))break
      const continued=seen.has(group.id),closed=!finding&&folded.includes(group.id)
      visible.push(<button type="button" key={'group-'+group.id+'-'+entry.page.id}
        className="ss-page-group-heading" data-active-child={activePath.some(g=>g.id===group.id)||undefined}
        style={{paddingInlineStart:6+depth*10}}
        aria-label={(closed?(fr?'Développer ':'Expand '):(fr?'Réduire ':'Collapse '))+group.name+(continued?(fr?' · suite':' · continued'):'')}
        aria-expanded={!closed} onClick={()=>foldGroup(old=>old.includes(group.id)?old.filter(id=>id!==group.id):[...old,group.id])}>
        {closed?<ChevronRight/>:<ChevronDown/>}<FolderTree/><span>{group.name}{continued&&<small> · {fr?'suite':'continued'}</small>}</span>
        <small>{registry.get(group.id)?.indices.length??0}</small></button>)
      seen.add(group.id)
    }
    previous=ids
    if(!finding&&path.some(g=>folded.includes(g.id)))continue
    const {page,n,title}=entry
    visible.push(<button key={page.id} title={title} aria-pressed={n===i} type="button"
      style={path.length?{paddingInlineStart:6+path.length*10}:undefined}
      data-outline-page={page.id}
      aria-label={unit+' '+(n+1)+' · '+title.slice(0,80)} onClick={()=>select(n)}
      onKeyDown={e=>{
        if (!e.altKey || !['ArrowUp','ArrowDown'].includes(e.key)) return
        e.preventDefault()
        if(requireAccess(keyForGroups))move(n,n+(e.key==='ArrowUp'?-1:1))
      }}>
      {cards&&<Preview p={page} format={p.format} lang={p.locale} scale={.1} lazy still/>}
      {canvasStructure&&cards?<span className="ss-structure-page-copy">
        <small>{fr?'Page '+(n+1)+' sur '+p.pages.length:'Page '+(n+1)+' of '+p.pages.length}</small><span>{title}</span>
      </span>:<small>{String(n+1).padStart(2,'0')}</small>}
      {video && <div className="ss-scene-thumb"><Preview p={page} format={p.format} lang={p.locale} scale={.08} video={p} lazy defer/></div>}
      {!(canvasStructure&&cards)&&<span>{title}</span>}{video&&<small>{page.duration}s</small>}
    </button>)
  }
  useLayoutEffect(()=>{
    const root=rows.current, active=root?.querySelector<HTMLElement>('[aria-pressed=true]')
    if(root && active) {
      const top = active.getBoundingClientRect().top-root.getBoundingClientRect().top
      if (top<0 || top+active.offsetHeight>root.clientHeight) root.scrollTop+=top
    }
  },[i,p.pages.length,filter,term,expanded,fill])
  return <section className="ss-pages" aria-label={label} data-fill={fill} data-split={!sections.compact}
    data-structure-current={canvasStructure?currentOnly:undefined}>
    {!currentOnly&&<OutlineBar dockHeader={!canvasStructure&&!x.inVideo} hideExpandedLabel={hideExpandedLabel} label={label} count={expanded?p.pages.length:(i+1)+'/'+p.pages.length} expanded={expanded} onExpand={onExpand}
      fr={fr} term={term} search={search} hint={hint}
      searchLabel={fr?hint:video?'Search scenes':'Search pages'}>
      <div className="ss-page-kind" data-filtered={!!filter}>
        <kind.icon aria-hidden="true"/>
        <select aria-label={typeLabel} title={typeLabel+' · '+kind.name} value={filter}
          onChange={e=>{setFilter(e.target.value);onExpand(true)}}>
          {kinds.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}
        </select>
      </div>
      {[-1,1].map(d=>{
        const name=video
          ? d<0 ? (fr?'Monter la scène active':'Move active scene up') : (fr?'Descendre la scène active':'Move active scene down')
          : d<0 ? (fr?'Monter la page active':'Move active page up') : (fr?'Descendre la page active':'Move active page down')
        return <button key={d} type="button" disabled={i+d<0||i+d>=p.pages.length}
          data-access="page.order" title={name} aria-label={name} onClick={()=>move(i,i+d)}>{d<0?<ArrowUp/>:<ArrowDown/>}</button>
      })}
      {can('projects.write')&&enabled(keyForGroups)&&<button type="button" data-access={keyForGroups}
        aria-label={video?(fr?'Groupes de scènes':'Scene groups'):(fr?'Groupes de pages':'Page groups')}
        title={video?(fr?'Groupes de scènes':'Scene groups'):(fr?'Groupes de pages':'Page groups')}
        onClick={()=>{onExpand(true);manageGroup(true)}}><FolderTree/></button>}
      {end}
    </OutlineBar>}
    {expanded && <>
      <div ref={rows} data-cards={cards} className={'ss-page-list'+(video?' pm-assets':'')}>
        {visible}
        {!list.length && <button type="button" onClick={()=>{search('');setFilter('')}}>
          {fr?'Aucun résultat · Effacer':'No matches · Clear search'}</button>}
      </div>
    </>}
    {groupEditor&&!currentOnly&&<PageGroupEditor pages={p.pages} active={p.pages[i]??p.pages[0]} scene={!!video} fr={fr} close={()=>manageGroup(false)} commit={commitGroups}/>}
    {!sections.compact&&(!canvasStructure||currentOnly)&&<OutlineSplitter sections={sections} fr={fr} kind={video?'scene':'page'}/>}
  </section>
}

// Keep the grip mounted at either end, so a single drag can fold, reopen,
// and resize either list. Only the two scrolling bodies share the travel.
// The headers, toolbar, brand and audio controls remain outside that space.
export function OutlineSplitter({sections,fr,kind}:{
  sections:ReturnType<typeof useOutlineSections>; fr:boolean; kind:'document'|'scene'|'page'
}) {
  const {pages,layers}=sections
  const book=kind==='document'
  const key=useLayoutKey(book?'document.split':'pages')
  const grip=useRef<HTMLDivElement>(null)
  const [preference,prefer]=useState(()=>{
    try {
      const saved=Number(localStorage.getItem(key))
      if(saved>0&&Number.isFinite(saved)&&(!book||saved<100))return saved
    } catch { /* optional sizing preference */ }
    return book?46:0
  })
  const [{space,size},measure]=useState({space:0,size:0})
  const drag=useRef<{space:number;before:number;next?:number}|null>(null)
  useLayoutEffect(()=>{
    const root=grip.current!.closest<HTMLElement>('.wr-index,.pm-bin,.pe-layers')!
    const upper=root.querySelector<HTMLElement>(book?'.wr-page-list':'.ss-page-list')
    const lower=root.querySelector<HTMLElement>(book?'nav':'.pe-tree')
    function update(){
      const size=upper?.offsetHeight??0
      const space=size+(lower?.offsetHeight??0)
      measure(old=>old.space===space&&old.size===size?old:{space,size})
    }
    update()
    const watch=new ResizeObserver(update)
    if(upper)watch.observe(upper)
    if(lower)watch.observe(lower)
    return ()=>watch.disconnect()
  },[book,pages.expanded,layers.expanded])
  useLayoutEffect(()=>{
    const root=grip.current!.parentElement!
    if(pages.expanded&&layers.expanded&&preference&&space){
      const px=book?Math.round(preference*space/100):preference
      root.style.setProperty('--ss-list-size',px+'px')
    }
    return ()=>{ root.style.removeProperty('--ss-list-size') }
  },[preference,space,book,pages.expanded,layers.expanded])
  function save(n:number){
    prefer(n)
    try {
      if(n)localStorage.setItem(key,String(n))
      else localStorage.removeItem(key)
    }catch{ /* optional sizing preference */ }
  }
  useLayoutReset(()=>save(book?46:0))
  function restore(){
    if(!pages.expanded)pages.onExpand(true)
    if(!layers.expanded)layers.onExpand(true)
  }
  function change(px:number){
    // Folding also removes the document move toolbar. Keep this gesture's
    // bounds fixed and preserve the last useful split when it ends folded.
    const total=drag.current?.space??space
    if(!total)return
    if(px<=10||px>=total-10){
      if(drag.current)drag.current.next=undefined
      return (px<=10?pages:layers).onExpand(false)
    }
    restore()
    const next=book?Math.round(px/total*1000)/10:Math.round(px)
    if(!drag.current)return save(next)
    drag.current.next=next
    prefer(next)
  }
  const divider=useDivider({size,min:0,max:space,change,reset:()=>{restore();save(book?46:0)}})
  const title=kind==='scene'?(fr?'Redimensionner les scènes et les calques':'Resize scenes and layers'):
    (fr?'Redimensionner les pages et les calques':'Resize pages and layers')
  return <div ref={grip} {...divider} className={book?'wr-split':'ss-grip ss-grip-pages'}
    title={title} aria-label={title} aria-valuetext={space?Math.round(size*100/space)+'%':undefined}
    onPointerDown={event=>{
      if(event.button===0&&event.isPrimary)drag.current={space,before:preference}
      divider.onPointerDown(event)
    }}
    onLostPointerCapture={()=>{
      divider.onLostPointerCapture()
      const active=drag.current
      drag.current=null
      if(active?.next!==undefined)save(active.next)
      else if(active)prefer(active.before)
    }}/>
}

// Adapted from Studiora's OutlineSplitter and InspectorResizer. Keep space
// for the monitor even when both sides were set on a much wider display.
export function Grip({side,fr,standardWidth}:{side:'outline'|'inspector';fr:boolean;standardWidth?:number}) {
  const inspector=side==='inspector'
  const min=inspector?282:232
  const standard=standardWidth??(inspector?310:270)
  const key=useLayoutKey('width-'+side)
  const [value,set]=useState(()=>{
    try { return Math.max(min, Math.min(600, Number(localStorage.getItem(key)) || standard)) }
    catch { return standard }
  })
  const [max,limit]=useState(600)
  const grip=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const node=grip.current!, work=node.closest<HTMLElement>('.pe-work')!
    const update=()=>limit(Math.max(min, Math.min(inspector?480:400,Math.floor((work.clientWidth-440)*(inspector?.54:.46)))))
    update()
    const observer=new ResizeObserver(update)
    observer.observe(work)
    return ()=>observer.disconnect()
  }, [side])
  const size=Math.min(value,max)
  useLayoutEffect(()=>{
    const work=grip.current!.closest<HTMLElement>('.pe-work')!
    work.style.setProperty('--ss-panel-'+side,size+'px')
    return ()=>{ work.style.removeProperty('--ss-panel-'+side) }
  },[key,size])
  function change(n:number){
    n=Math.round(Math.max(min,Math.min(max,n)))
    set(n)
    try { localStorage.setItem(key,String(n)) } catch { /* optional sizing preference */ }
  }
  const label=inspector?(fr?'Redimensionner l’inspecteur':'Resize the inspector'):
    (fr?'Redimensionner le plan des pages':'Resize the page outline')
  useLayoutReset(()=>change(standard))
  const dock=usePosition(side)
  const divider=useDivider({vertical:true,reverse:dock==='right',size,min,max,change,reset:()=>change(standard)})
  return <><div ref={grip} {...divider} className={'ss-grip ss-grip-'+side} title={label} aria-label={label}/>
    <PanelDock role={side} fr={fr} grip={grip} size={size} change={change} resetWidth={()=>change(standard)}/></>
}

// A divider can resize its preceding (outline) or following (inspector,
// timeline) panel. Use the same drag, keyboard and reset gestures for both.
export function useDivider({vertical=false,reverse=false,size,min,max,change,reset}:{
  vertical?:boolean;reverse?:boolean;size:number;min:number;max:number
  change:(size:number)=>void;reset:()=>void
}) {
  const drag=useRef<{pointer:number;start:number;size:number}|null>(null)
  const sign=reverse?-1:1
  return {
    tabIndex:0,role:'separator','aria-orientation':vertical?'vertical':'horizontal',
    'aria-valuemin':min,'aria-valuemax':max,'aria-valuenow':size,
    onDoubleClick:reset,
    onKeyDown(e:React.KeyboardEvent<HTMLDivElement>){
      const delta=e.key===(vertical?'ArrowLeft':'ArrowUp')?-1:e.key===(vertical?'ArrowRight':'ArrowDown')?1:0
      if(!delta && !['Home','End','Enter'].includes(e.key))return
      e.preventDefault();e.stopPropagation()
      if(e.key==='Enter') reset()
      else change(delta ? size+delta*sign*(e.shiftKey?40:12) : e.key==='Home'?min:max)
    },
    onPointerDown(e:React.PointerEvent<HTMLDivElement>){
      if(e.button!==0||!e.isPrimary)return
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current={pointer:e.pointerId,start:vertical?e.clientX:e.clientY,size}
    },
    onPointerMove(e:React.PointerEvent<HTMLDivElement>){
      const d=drag.current
      if(d?.pointer===e.pointerId)change(d.size+((vertical?e.clientX:e.clientY)-d.start)*sign)
    },
    onPointerUp(){drag.current=null},
    onLostPointerCapture(){
      if(drag.current)change(drag.current.size)
      drag.current=null
    }
  } as const
}
