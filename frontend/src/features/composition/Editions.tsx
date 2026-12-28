import { lazy, Suspense, useState, useEffect } from 'react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { canUse } from '../catalog/guidedProjects'
import { recipe, type Request } from './generate'
import { publication } from './publications'
import { names } from './brief'
import type { Recipe } from './recipe'

const Board=lazy(async()=>({default:(await import('../articles/Articles')).Board}))
type Props={req:Request; edition:number; book:boolean; plan:()=>void}
type Choice = Awaited<ReturnType<typeof publication>> & {r:Recipe}
export default function Editions({req,edition,book,plan}:Props){
  const rights=usePolicy()
  const {fr}=rights
  const [choices,show]=useState<Choice[]>()
  const [selected,choose]=useState(0)
  const [opened,write]=useState(false)
  const t=(en:string,french:string)=>fr?french:en
  const permitted=canUse(req.item,rights.plan,rights.matrix)&&rights.enabled(book?'books':'articles')&&
    (rights.can('articles.write')||rights.can('jobs.write'))
  useEffect(()=>{
    let live=true
    show(undefined)
    choose(0)
    async function prepare(){
      const list:Choice[]=[]
      // Serialise photo loads, and abandon superseded requests between editions.
      for(let slot=0;slot<4&&live;slot++){
        const r=recipe(req,edition,slot)
        try { list.push({r,...await publication(r,book)}) } catch { /* Keep independent editions usable. */ }
      }
      if(live)show(list)
    }
    void prepare()
    return ()=>{ live=false }
  },[req,edition,book])
  const current=choices?.[selected]?.article
  if(!choices)return <p role="status">{t('Preparing layouts…','Préparation des compositions…')}</p>
  if(!current)return <p role="status">{t('Try another industry.','Essayez un autre secteur.')}</p>
  if(opened&&permitted)return <Suspense fallback={<p role="status">{t('Opening…','Ouverture…')}</p>}>
    <Board workspace={req.item.brand} fr={fr} zone={Intl.DateTimeFormat().resolvedOptions().timeZone}
      kind={current.kind} locale={current.locale} initial={{pack:current}} close={()=>write(false)}/>
  </Suspense>
  return <>
    <div className="vi-actions">
      <b>{names[req.item.name][fr?1:0]} · {book?t('Book','Livre'):'Article'}</b>
      {permitted?<button className="sb dark" onClick={()=>write(true)}>{t('Open a copy','Ouvrir une copie')}</button>:
        features.plans?<button className="sb" onClick={plan}>{t('View plans','Voir les offres')}</button>:
        <span>{t('Preview only','Aperçu uniquement')}</span>}
    </div>
    <div className="vi-options">
      {choices.map(({r,article,cover},slot)=>
        <button type="button" key={slot} aria-pressed={selected===slot} onClick={()=>choose(slot)}>
          {book?<img className="vi-jacket" src={cover} alt={article.title}/>:
            <div className="vi-sheet" lang={article.locale} style={{background:r.paper,color:r.ink}}>
              <small style={{color:r.accent}}>{req.item.brand}</small>
              {cover&&<img src={cover} alt=""/>}
              <strong style={{fontFamily:r.layout%2?'DM,sans-serif':'Georgia,serif'}}>{article.title}</strong>
              <p>{article.excerpt}</p>
            </div>}
          <span><b>{book?article.layout?.paper+' · '+article.layout?.columns+' '+t('col.','col.'):
            (fr?['Lettrine','Grand format','Citation','En marge']:['Drop cap','Wide image','Pull quote','Inset'])[r.layout]}</b>
            <i style={{background:r.accent}}/><i style={{background:r.secondary}}/></span>
        </button>)}
    </div>
  </>
}
