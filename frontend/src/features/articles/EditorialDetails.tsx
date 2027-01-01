import {useState} from 'react'
import {ChevronDown,ChevronRight,FileText,ImageIcon,LockKeyhole,Plus,Tag,X} from 'lucide-react'
import type {EditorialDetails as Details} from './articlePlan'
import './editorialDetails.css'

type Props={value:Details;fr:boolean;change?:(value:Details)=>void;cover?:{src?:string;alt?:string};sharing?:()=>void}
export function EditorialDetails({value,fr,change,cover,sharing}:Props){
  const t=(en:string,f:string)=>fr?f:en
  const [tag,setTag]=useState('')
  const tags=value.tags||[]
  const patch=(next:Partial<Details>)=>change?.({...value,...next})
  const normalized=tag.trim()
  const canAdd=!!change&&!!normalized&&[...normalized].length<=60&&tags.length<12&&
    !tags.some(v=>v.toLowerCase()===normalized.toLowerCase())&&!/\p{Cc}/u.test(normalized)
  const add=()=>{if(canAdd){patch({tags:[...tags,normalized]});setTag('')}}
  return <section className="wr-details">
    <h3><FileText size={15}/>{t('Article details','Détails de l’article')}</h3>
    <label>{t('Author credit','Auteur')}<input maxLength={160} value={value.author||''} disabled={!change}
      onChange={e=>patch({author:e.target.value})}/></label>
    <label>{t('Category','Catégorie')}<input maxLength={100} value={value.category||''} disabled={!change}
      onChange={e=>patch({category:e.target.value})}/></label>
    <label>{t('Editorial date','Date éditoriale')}<input type="date" value={value.date||''} disabled={!change}
      onChange={e=>patch({date:e.target.value})}/></label>
    {cover?.src&&<div className="wr-details-cover">
      <h3><ImageIcon size={15}/>{t('Cover image','Image de couverture')}</h3>
      <img src={cover.src} alt={cover.alt||''}/>
      {sharing&&<button type="button" onClick={sharing}>{t('Sharing preview','Aperçu du partage')}</button>}
    </div>}
    <h3><Tag size={15}/>{t('Tags','Étiquettes')}</h3>
    {tags.length>0&&<div className="wr-editorial-tags">
      {tags.map(name=><span key={name}>{name}{change&&<button type="button" aria-label={t('Remove tag ','Retirer l’étiquette ')+name}
        onClick={()=>patch({tags:tags.filter(v=>v!==name)})}><X size={12}/></button>}</span>)}
    </div>}
    {change&&<div className="wr-tag-entry">
      <input aria-label={t('New tag','Nouvelle étiquette')} value={tag} maxLength={60} placeholder={t('New tag','Nouvelle étiquette')}
        onChange={e=>setTag(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();add()}}}/>
      <button type="button" aria-label={t('Add tag','Ajouter une étiquette')} disabled={!canAdd} onClick={add}><Plus size={16}/></button>
    </div>}
    <small>{t('Editorial classification only. Author and date can be included explicitly when exporting.',
      'Classement éditorial. L’auteur et la date peuvent être inclus lors de l’export.')}</small>
  </section>
}

export function ProjectNotes({value,fr,change}:{value:string;fr:boolean;change?:(value:string)=>void}){
  const [open,show]=useState(!!value.trim())
  return <details className="wr-project-notes" open={open} onToggle={e=>show(e.currentTarget.open)}>
    <summary><span>{open?<ChevronDown size={13}/>:<ChevronRight size={13}/>} {fr?'Notes du projet':'Project notes'}</span><small><LockKeyhole size={12}/>{fr?'Privées':'Private'}</small></summary>
    <textarea aria-label={fr?'Notes du projet':'Project notes'} value={value} readOnly={!change} maxLength={16000} rows={3}
      placeholder={fr?'Préparation et idées…':'Planning and ideas…'} onChange={e=>change?.(e.target.value)}/>
  </details>
}
