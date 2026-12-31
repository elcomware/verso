import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, GripVertical } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import type { EditorProps } from '../../app/types'
import { Preview } from '../rendering/Preview'
import { reorder } from '../editor/SidePanels'
import { copyForSize } from '../projects/copyVariants'
import './pageOrder.css'

const dragType='application/x-verso-page-order'

export function PageOrder({x,close}:{x:EditorProps;close:()=>void}) {
  const {p,i}=x
  const {requireAccess,can}=usePolicy()
  const t=(en:string,fr:string)=>p.locale==='fr'?fr:en
  const [initial]=useState(()=>p.pages.map(page=>page.id))
  const [pages,setPages]=useState(p.pages)
  const [active,select]=useState(i)
  const buttons=useRef(new Map<string,HTMLButtonElement>())
  const outdated=p.pages.length!==initial.length||p.pages.some((page,n)=>initial[n]!==page.id)
  const dirty=pages.some((page,n)=>initial[n]!==page.id)
  function move(from:number,to:number,focus=false) {
    if (from<0||from>=pages.length||to<0||to>=pages.length) return
    const next=reorder(pages,from,from,to)
    setPages(next.pages)
    select(next.index)
    if(focus) requestAnimationFrame(()=>buttons.current.get(pages[from].id)?.focus())
  }
  const save=()=>{
    if(outdated||!dirty||!can('projects.write')||!requireAccess('page.order'))return
    // Reuse the actual pages so background, copy, timing and all layer IDs
    // travel with them, even if content changed while this dialog was open.
    const byId=new Map(p.pages.map(page=>[page.id,page]))
    const ordered=pages.map(page=>byId.get(page.id)!)
    const next=ordered.indexOf(p.pages[i])
    x.edit({pages:ordered})
    x.select(next)
    close()
  }
  return <Dialog width={1012} title={t('Reorder pages','Réorganiser les pages')}
    close={close} closeLabel={t('Close','Fermer')}>
    <div className="page-order">
      <p>{t('Drag a page into position or select it and use the arrow keys.',
        'Faites glisser une page ou sélectionnez-la et utilisez les touches fléchées.')}</p>
      <div className="order-list" role="group" aria-label="Pages">
        {pages.map((page,n)=>{
          const label=copyForSize(page,p.format,p.locale).title.trim()||('Page '+(initial.indexOf(page.id)+1))
          return <button key={page.id} type="button" data-page={page.id} aria-pressed={active===n}
            ref={el=>{if(el)buttons.current.set(page.id,el);else buttons.current.delete(page.id)}}
            aria-label={(n+1)+' · '+label}
            onClick={()=>select(n)}
            draggable
            onDragStart={e=>{e.dataTransfer.setData(dragType,page.id);e.dataTransfer.effectAllowed='move'}}
            onDragOver={e=>{
              if(e.dataTransfer.types.includes(dragType)){
                e.preventDefault()
                e.dataTransfer.dropEffect='move'
              }
            }}
            onDrop={e=>{
              e.preventDefault()
              const id=e.dataTransfer.getData(dragType)
              move(pages.findIndex(page=>page.id===id),n,true)
            }}
            onKeyDown={e=>{
              if(e.altKey||e.ctrlKey||e.metaKey)return
              const delta={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key]
              if(!delta)return
              e.preventDefault()
              e.stopPropagation()
              move(n,n+delta,true)
            }}>
            <span><Preview p={page} format={p.format} lang={p.locale} scale={.23} still/></span>
            <small><GripVertical size={15}/> <span>{n+1} · {label}</span></small>
          </button>
        })}
      </div>
      <div className="order-controls">
        <button type="button" className="sb" aria-label={t('Move left','Déplacer à gauche')}
          disabled={!active} onClick={()=>move(active,active-1)}><ArrowLeft size={16}/></button>
        <span aria-live="polite">{active+1} / {pages.length}</span>
        <button type="button" className="sb" aria-label={t('Move right','Déplacer à droite')}
          disabled={active===pages.length-1} onClick={()=>move(active,active+1)}><ArrowRight size={16}/></button>
        {outdated&&<span role="alert">{t('Pages changed. Close and reopen to reorder.',
          'Les pages ont changé. Fermez puis rouvrez la fenêtre.')}</span>}
      </div>
      <footer>
        <button type="button" className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
        <button type="button" className="sb dark" disabled={!dirty||outdated||!can('projects.write')} onClick={save}>
          {t('Save order','Enregistrer l’ordre')}
        </button>
      </footer>
    </div>
  </Dialog>
}
