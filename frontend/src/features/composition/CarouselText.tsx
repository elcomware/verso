import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Dialog } from '../../ui/UI'
import type { StoryText } from './carouselSuggestions'
import type { Locale } from '../projects/model'

export function CarouselText({text,original,page,apply,close,fr,locale}:{
  text:StoryText;original:StoryText;page:number;apply:(text:StoryText,page:number)=>void
  close:()=>void;fr:boolean;locale:Locale
}) {
  const t=(en:string,french:string)=>fr?french:en
  const [draft,set]=useState(text)
  const [index,select]=useState(page)
  const slide=draft.slides[index]
  function change(key:'title'|'body',value:string){
    set({...draft,slides:draft.slides.map((s,i)=>i===index?{...s,[key]:value}:s)})
  }
  const language=locale==='fr'?t('French','Français'):t('English','Anglais')
  const valid=!!draft.label.trim()&&!!slide.title.trim()&&!!slide.body.trim()
  return createPortal(<Dialog width={510} title={t('Carousel text','Texte du carrousel')+' · '+language}
    close={close} closeLabel={t('Cancel','Annuler')}>
    <form className="vi-copy" onSubmit={e=>{e.preventDefault();if(valid)apply(draft,index)}}>
      <label>{t('Series label','Nom de la série')}
        <input lang={locale} value={draft.label} maxLength={24} required onChange={e=>set({...draft,label:e.target.value})}/>
      </label>
      <div className="vi-pages" role="group" aria-label={t('Choose a slide','Choisir une page')}>
        {draft.slides.map((_,i)=><button key={i} type="button" className="sb" disabled={!valid&&i!==index}
          aria-pressed={i===index} aria-label={t('Edit slide ','Modifier la page ')+(i+1)} onClick={()=>select(i)}>
          {i+1}
        </button>)}
      </div>
      <label>{t('Headline','Titre')}
        <input lang={locale} value={slide.title} maxLength={52} required onChange={e=>change('title',e.target.value)}/>
      </label>
      <label>{t('Body text','Corps du texte')}
        <textarea aria-label={t('Body text','Corps du texte')} lang={locale} value={slide.body} maxLength={100} rows={3} required onChange={e=>change('body',e.target.value)}/>
      </label>
      {!valid&&<small role="status">{t('Fill in each field before continuing.','Remplissez chaque champ pour continuer.')}</small>}
      <div className="vi-copy-actions">
        <button type="button" className="sb" onClick={()=>set(original)}>{t('Reset text','Réinitialiser')}</button>
        <button type="submit" disabled={!valid} className="sb dark">{t('Apply to all layouts','Appliquer à tous les modèles')}</button>
      </div>
    </form>
  </Dialog>,document.body)
}
