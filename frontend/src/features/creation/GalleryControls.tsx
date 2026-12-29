import { createContext } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { usePolicy } from '../../app/Policy'

export const pageSize = 8

export const GalleryContext = createContext({
  workspace: '', section: '', notify: (_: string) => {},
  ideas: false, switchSource: (_: string) => {},
})

export function SourceSwitch({value, change, ideas, editorial, industries}: {
  value:string; change:(key:string)=>void; ideas:boolean; editorial?:boolean; industries?:boolean
}) {
  const {fr}=usePolicy()
  if (!ideas && !editorial && !industries) return null
  return <div className="sv-library-switch" role="group" aria-label={fr?'Type de modèle':'Template type'}>
    {[['visual',fr?'Visuels':'Visuals'],
      ...(ideas?[['ideas',fr?'Idées de création':'Design ideas']]:[]),
      ...(editorial?[['editorial',fr?'Modèles éditoriaux':'Editorial layouts']]:[]),
      ...(industries?[['industry',fr?'Secteurs':'Industries']]:[])].map(([id,name])=>
      <button type="button" key={id} aria-pressed={value===id}
        onClick={()=>{if(value!==id)change(id)}}>{name}</button>)}
  </div>
}

export function GalleryPager({index,count,browse}:{
  index:number; count:number; browse:(page:number)=>void
}) {
  const {fr}=usePolicy()
  const total=Math.ceil(count/pageSize)
  if(!count)return null
  const first=index*pageSize
  function go(button:HTMLButtonElement,next:number){
    browse(next)
    const grid=button.closest('.sh-results')?.querySelector<HTMLElement>('.sh-grid')
    if(grid && grid.getBoundingClientRect().top<0) grid.scrollIntoView({block:'start'})
  }
  return <nav className="sx sh-pagination" aria-label={fr?'Pages de modèles':'Template pages'}>
    <small aria-live="polite">{first+1}–{Math.min(count,first+pageSize)} {fr?'sur':'of'} {count} {fr?'modèle':'template'}{count>1?'s':''}</small>
    <span className="spacer"/>
    <button type="button" aria-label={fr?'Résultats précédents':'Previous results'} className="iconbtn"
      disabled={!index} onClick={e=>go(e.currentTarget,index-1)}><ChevronLeft/></button>
    {Array.from({length:total},(_,n)=> Math.abs(n-index)<=2||n===total-1||n===0 ?
      <button type="button" key={n} aria-label={(fr?'Page de résultats ':'Results page ')+(n+1)}
        aria-pressed={n===index} onClick={e=>go(e.currentTarget,n)}>{n+1}</button> :
      n===1||n===total-2?<span key={n}>…</span>:null)}
    <button type="button" aria-label={fr?'Résultats suivants':'Next results'} className="iconbtn"
      disabled={index>=total-1} onClick={e=>go(e.currentTarget,index+1)}><ChevronRight/></button>
  </nav>
}
