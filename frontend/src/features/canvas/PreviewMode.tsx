import {useLayoutEffect,useMemo,useState} from 'react'
import {CalendarClock,ChevronLeft,ChevronRight,X} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'
import {formatInfo,type Project,type Page} from '../projects/model'
import {pageForSize} from '../projects/copyVariants'
import {compose} from '../rendering/scene'
import {Preview} from '../rendering/Preview'
import {BrandChecks} from '../brand/BrandChecks'
import {TypeWarning} from '../typography/TypeWarning'
import './canvasDialogs.css'

export function PreviewMode({p,initial,close,inspect,change,schedule}:{
  p:Project;initial:number;close:()=>void;inspect:(id:string)=>void
  change:(patch:Partial<Page>)=>void;schedule?:()=>void
}){
  const ref=useModalFocus()
  useLayoutEffect(()=>{ref.current?.querySelector<HTMLButtonElement>(".cv-dismiss")?.focus()},[ref])
  // Navigation is local. Leaving the preview never changes the selected layer,
  // page, document cursor or the canvas transform.
  const [index,seek]=useState(initial)
  const i=Math.min(index,p.pages.length-1)
  const pg=useMemo(()=>pageForSize(p.pages[i],p.format),[p,i])
  const scene=useMemo(()=>compose(pg,p.format,p.locale),[pg,p.format,p.locale])
  const fr=p.locale==='fr',total=p.pages.length
  const [w,h]=formatInfo(p.format)
  const label=fr?'Page '+(i+1)+' sur '+total:'Page '+(i+1)+' of '+total
  return <dialog ref={ref} className="cv-preview" onCancel={close} aria-label={fr?'Aperçu':'Preview'}
    onKeyDown={e=>{
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
      const next=({ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:total-1} as Record<string,number>)[e.key]
      if(typeof next==='number'){e.preventDefault();seek(Math.min(total-1,Math.max(0,next)))}
    }}>
    <header><img src="/verso.svg" alt=""/><strong>{p.name}</strong>
      {schedule&&<button disabled={i!==initial} data-access="action.canvas.schedule" onClick={()=>{close();schedule()}}
        title={fr?'Planifier':'Schedule'}><CalendarClock/></button>}
      <kbd>{fr?'Échap':'Esc'}</kbd>
      <button className="cv-dismiss" aria-label={fr?'Fermer':'Close'} title={fr?'Fermer':'Close'} onClick={close}><X/>{fr?'Fermer l’aperçu':'Close preview'}</button>
    </header>
    <section className="cv-paper">
      <Preview key={pg.id} p={pg} format={p.format} lang={p.locale} scale={1}
        description={pg[p.locale].alt?.trim()||scene.items.filter(({l})=>l.kind==='text'&&!l.hidden&&l.opacity!==0)
          .map(({raw})=>raw.trim()).filter(Boolean).join(' · ')||label}/>
    </section>
    <nav aria-label={fr?'Pages de l’aperçu':'Preview pages'}>
      {total>1&&<button title={fr?'Précédente':'Previous'} disabled={!i} onClick={()=>seek(i-1)}><ChevronLeft/></button>}
      <span role="status" aria-live="polite" aria-label={label}>{i+1} / {total}</span>
      <small>{w} × {h} px</small>
      {total>1&&<button title={fr?'Suivante':'Next'} disabled={i===total-1} onClick={()=>seek(i+1)}><ChevronRight/></button>}
    </nav>
    {i===initial&&<div className="cv-checks">
      <TypeWarning scene={scene} inspect={inspect}/>
      <details><summary>{fr?'Vérifications avant export':'Check before export'}</summary>
        <BrandChecks page={pg} format={p.format} locale={p.locale} inspect={inspect} change={change}/>
      </details>
    </div>}
  </dialog>
}
