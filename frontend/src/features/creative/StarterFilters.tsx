import { useLayoutEffect, useRef, useState } from 'react'
import { Dialog } from '../../ui/UI'
import type { Locale } from '../projects/model'
import './starterFilters.css'

export type Facet = {key:string; title:string; values:readonly string[];fixed?:boolean}
type Filters = {locale:Locale; filters:Record<string,string>; included:boolean}
type Props = {
  fr:boolean
  compact?:boolean
  anchor:HTMLButtonElement
  facets:Facet[]
  initial:Filters
  label:(v:string)=>string
  close:()=>void
  apply:(v:Filters)=>void
}

// Keep a native modal for focus and Escape. At phone widths the sheet
// centres itself so the relevant controls remain visible above the keyboard.
export function StarterFilters({fr,compact,anchor,facets,initial,label,close,apply}:Props) {
  const [draft,change]=useState(initial)
  const form=useRef<HTMLFormElement>(null)
  const t=(en:string,french:string)=>fr?french:en
  useLayoutEffect(()=>{
    const menu=form.current?.closest('dialog')
    if(!menu)return
    const position=()=>{
      if(window.innerWidth<=560) {
        for(const key of ['margin','inset','top','left','right','bottom'])menu.style.removeProperty(key)
        return
      }
      const box=anchor.getBoundingClientRect()
      const left=Math.max(12,Math.min(box.right-menu.offsetWidth,innerWidth-menu.offsetWidth-12))
      const top=Math.max(12,Math.min(box.bottom+8,innerHeight-menu.offsetHeight-12))
      menu.style.margin='0'
      menu.style.inset=top+'px auto auto '+left+'px'
    }
    const observer=new ResizeObserver(position)
    observer.observe(menu)
    window.addEventListener('resize',position)
    position()
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',position)
    }
  },[anchor])
  return <Dialog width={334} title={t('Filters','Filtres')} close={close} closeLabel={t('Close','Fermer')}>
    <form ref={form} className="facet-sheet" data-compact={compact||undefined} onSubmit={e=>{e.preventDefault();apply(draft)}}>
      <button type="button" className="facet-reset"
        onClick={()=>change({locale:fr?'fr':'en',filters:{},included:false})}>
        {t('Reset','Réinitialiser')}
      </button>
      {facets.map(({key,title,values,fixed})=><label key={key}>{title}
        <select aria-label={title} disabled={fixed} value={fixed?values[0]:draft.filters[key]??''}
          title={fixed?t('Only available orientation','Seule orientation disponible'):undefined}
          onChange={e=>change({...draft,filters:{...draft.filters,[key]:e.target.value}})}>
          {!fixed&&<option value="">{t('All','Tous')}</option>}
          {values.map(value=><option value={value} key={value}>{label(value)}</option>)}
        </select>
      </label>)}
      <label>{t('Language','Langue')}
        <select aria-label={t('Language','Langue')} value={draft.locale}
          onChange={e=>change({...draft,locale:e.target.value as Locale})}>
          <option value="en">English</option>
          <option value="fr">Français</option>
        </select>
      </label>
      <label className="facet-included">
        <input type="checkbox" checked={draft.included}
          onChange={e=>change({...draft,included:e.target.checked})}/>
        {t('Included in my plan','Inclus dans mon offre')}
      </label>
      <footer>
        <button type="button" className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
        <button className="sb dark">{t('Show starters','Afficher les modèles')}</button>
      </footer>
    </form>
  </Dialog>
}
