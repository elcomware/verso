import {useState} from 'react'
import {elements} from './catalog'
import {categories,filterElements} from './elements'
import {peoplePaths} from './people'
import {Preview} from './ElementPicker'
import type {Layer} from '../layers'

// Per-pigment overrides belong to the replaced artwork. Keep the frame,
// ink, group, paid origin, effects and timeline on this instance.
export default function VectorSource({l,fr,change}:{l:Layer;fr:boolean;change:(patch:Partial<Layer>)=>void}) {
  const item=elements.find(e=>e.id===l.elementId)
  const part=peoplePaths.find(e=>e.id===l.elementId)
  const [query,find]=useState('')
  const [offset,move]=useState(0)
  const current=item??part
  if(!current)return null
  const t=(en:string,frText:string)=>fr?frText:en
  const matches=part?peoplePaths.filter(e=>Math.floor((e.id-151)/4)===Math.floor((part.id-151)/4)):filterElements(elements,'',query)
  return <div className="vf-source">
    <div><Preview item={current} ink={l.ink!} palette={l.elementPalette} paper={l.elementPaper??'transparent'}/>
      <div><b>{t(current.en,current.fr)}</b><small>{part?t('Portrait','Personnage'):categories[current.category][fr?1:0]}</small></div>
    </div>
    <details><summary>{t('Replace element','Remplacer l’élément')}</summary>
      {!part&&<input type="search" aria-label={t('Find replacement','Chercher un autre élément')} placeholder={t('Search elements','Rechercher un élément')} value={query}
        onChange={e=>{find(e.target.value);move(0)}}/>}
      <div className="vf-swaps">
        {matches.slice(offset,offset+6).map(e=><button type="button" key={e.id} aria-pressed={e.id===l.elementId}
          title={t(e.en,e.fr)} onClick={()=>change({elementId:e.id,...(e.id!==current.id?{elementPalette:undefined}:{}),...(l.name===current.en||l.name===current.fr?{name:t(e.en,e.fr)}:{})})}>
          <Preview item={e} ink={l.ink!} paper={l.elementPaper??'transparent'}/><span>{t(e.en,e.fr)}</span></button>)}
      </div>
      {!matches.length&&<small>{t('No matches','Aucun résultat')}</small>}
      {matches.length>6&&<div className="vf-options">
        <button type="button" disabled={!offset} onClick={()=>move(offset-6)}>{t('Previous','Précédent')}</button>
        <small>{1+offset/6} / {Math.ceil(matches.length/6)}</small>
        <button type="button" disabled={offset+6>=matches.length} onClick={()=>move(offset+6)}>{t('Next','Suivant')}</button>
      </div>}
    </details>
  </div>
}
