import { OutlineBar, type useOutlineSections } from './OutlineBar'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Film, Funnel, Image, Shapes } from 'lucide-react'
import type { EditorProps } from '../../app/types'
import type { useCanvas } from '../canvas/Canvas'
import { content, stack } from '../layers/layers'
import { pageForSize } from '../projects/copyVariants'
import { inFolder } from '../layers/folderTree'
import type { Page } from '../projects/model'
import { Preview } from '../rendering/Preview'
import './sidePanels.css'

export const plain = (s:string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
type Engine = ReturnType<typeof useCanvas>
export type EditorMemory = { key: string; layer: string; folder?: string }

// Keep just the current target, in memory, across changes of editing surface.
// Never put selection or a client's text in the portable project or global storage.
export function useEditorTarget(x:EditorProps, page:Page, a:Engine) {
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
      if (title) a.select(title.id)
    }
  }, [key, x.p.locale, x.p.format])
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

export function PageOutline({x, select, move, sections, end}: {
  sections?: ReturnType<typeof useOutlineSections>; end?:ReactNode
  x:EditorProps; select:(index:number)=>void; move:(from:number,to:number)=>void
}) {
  const {p,i,inVideo:video} = x
  const fr=p.locale==='fr'
  const [term, search] = useState('')
  const [filter, setFilter] = useState('')
  const [opened, setOpened] = useState(true)
  const {expanded,onExpand}=sections?.pages??{expanded:opened,onExpand:setOpened}
  const fill=!!sections&&!sections.layers.expanded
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
      const page=pageForSize(source,p.format)
      let title=page[p.locale].title.trim()
      if (!title || needle || filter) {
        const layers=stack(page).filter(l=>!l.hidden)
        if (filter) {
          const type=page.timing?.source ? 'video' : page.picture || layers.some(l=>l.kind==='image') ? 'photo' : 'art'
          if (filter!==type) return
        }
        if (!title || needle) {
          const words=layers.filter(l=>l.kind==='text').map(l=>content(page,l,p.locale).trim()).filter(Boolean)
          title=title || words[0] || (unit+' '+(n+1))
          if (needle && !plain([unit,n+1,title,...words].join(' ')).includes(needle)) return
        }
      }
      found.push({page,n,title})
    })
    return found
  }, [p.pages,p.format,p.locale,unit,needle,filter,expanded])
  useLayoutEffect(()=>{
    const root=rows.current, active=root?.querySelector<HTMLElement>('[aria-pressed=true]')
    if(root && active) {
      const top = active.getBoundingClientRect().top-root.getBoundingClientRect().top
      if (top<0 || top+active.offsetHeight>root.clientHeight) root.scrollTop+=top
    }
  },[i,p.pages.length,filter,term,expanded,fill])
  return <section className="ss-pages" aria-label={label} data-fill={fill}>
    <OutlineBar label={label} count={expanded?p.pages.length:(i+1)+'/'+p.pages.length} expanded={expanded} onExpand={onExpand}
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
          title={name} aria-label={name} onClick={()=>move(i,i+d)}>{d<0?<ArrowUp/>:<ArrowDown/>}</button>
      })}
      {end}
    </OutlineBar>
    {expanded && <>
      <div ref={rows} className={'ss-page-list'+(video?' pm-assets':'')}>
        {list.map(({page,n,title})=><button key={page.id} title={title} aria-pressed={n===i} type="button"
          aria-label={unit+' '+(n+1)+' · '+title.slice(0,80)} onClick={()=>select(n)}
          onKeyDown={e=>{
            if (!e.altKey || !['ArrowUp','ArrowDown'].includes(e.key)) return
            e.preventDefault()
            move(n,n+(e.key==='ArrowUp'?-1:1))
          }}>
          <small>{String(n+1).padStart(2,'0')}</small>
          {video && <div className="ss-scene-thumb"><Preview p={page} format={p.format} lang={p.locale} scale={.08}/></div>}
          <span>{title}</span>{video&&<small>{page.duration}s</small>}
        </button>)}
        {!list.length && <button type="button" onClick={()=>{search('');setFilter('')}}>
          {fr?'Aucun résultat · Effacer':'No matches · Clear search'}</button>}
      </div>
      {!fill&&<Grip side="pages" fr={fr}/>}
    </>}
  </section>
}

// Adapted from Studiora's OutlineSplitter and InspectorResizer. Keep space
// for the monitor even when both sides were set on a much wider display.
export function Grip({side,fr}:{side:'outline'|'inspector'|'pages';fr:boolean}) {
  const vertical=side!=='pages', inspector=side==='inspector'
  const min=inspector?282:vertical?232:46
  const standard=inspector?310:vertical?270:150
  const key='ss-panel-'+side
  const [value,set]=useState(()=>{
    try { return Math.max(min, Math.min(600, Number(localStorage.getItem(key)) || standard)) }
    catch { return standard }
  })
  const [max,limit]=useState(600)
  const grip=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const node=grip.current!, work=node.closest<HTMLElement>('.pe-work')!
    const update=()=>limit(Math.max(min, vertical ? Math.min(inspector?480:400,Math.floor((work.clientWidth-440)*(inspector?.54:.46))) : Math.min(320,Math.floor(work.clientHeight*.4))))
    update()
    const observer=new ResizeObserver(update)
    observer.observe(work)
    return ()=>observer.disconnect()
  }, [side])
  const size=Math.min(value,max)
  useLayoutEffect(()=>{
    const work=grip.current!.closest<HTMLElement>('.pe-work')!
    work.style.setProperty('--'+key,size+'px')
    return ()=>{ work.style.removeProperty('--'+key) }
  },[key,size])
  function change(n:number){
    n=Math.round(Math.max(min,Math.min(max,n)))
    set(n)
    try { localStorage.setItem(key,String(n)) } catch { /* optional sizing preference */ }
  }
  const label=inspector?(fr?'Redimensionner l’inspecteur':'Resize the inspector'):vertical?
    (fr?'Redimensionner le plan des pages':'Resize the page outline'):(fr?'Redimensionner les pages et la structure':'Resize pages and structure')
  const divider=useDivider({vertical,reverse:inspector,size,min,max,change,reset:()=>change(standard)})
  return <div ref={grip} {...divider} className={'ss-grip ss-grip-'+side} title={label} aria-label={label}/>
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
    onLostPointerCapture(){drag.current=null}
  } as const
}
