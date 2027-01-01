import { useState } from 'react'
import { Barcode, RotateCcw, Trash2 } from 'lucide-react'
import type { BookCover, CoverPanel } from './bookCover'
import { coverLayout, faces, isbnDigits, type Piece, type Bounds } from './coverLayout'
import { Percent } from './CoverLayers'

export function partNames(fr:boolean) {
  return fr?
    {title:'Titre',subtitle:'Sous-titre',byline:'Signature',graphic:'Illustration',spineTitle:'Titre au dos',spineAuthor:'Auteur au dos',
      backTitle:'Titre au verso',blurb:'Texte ou motif',publisher:'Éditeur',isbn:'Code-barres',upperRule:'Filet supérieur',lowerRule:'Filet inférieur'}:
    {title:'Title',subtitle:'Subtitle',byline:'Byline',graphic:'Illustration',spineTitle:'Spine title',spineAuthor:'Spine author',
      backTitle:'Back title',blurb:'Description or motif',publisher:'Publisher',isbn:'Barcode',upperRule:'Upper rule',lowerRule:'Lower rule'}
}

export function availableParts(c:BookCover,author:string,side:CoverPanel) {
  return (Object.keys(faces) as Piece[]).filter(k=>faces[k]===side&&
    (k!=='graphic'||!c.frontPhoto&&c.graphic!=='none')&&(k!=='subtitle'||!!c.subtitle.trim())&&
    (k!=='isbn'||!!c.isbn)&&(k!=='spineAuthor'||!!author))
}

type PartProps={
  cover:BookCover;author:string;fr:boolean;side:CoverPanel;current?:Piece
  choose:(key:Piece)=>void;set:(key:Piece,v?:Bounds)=>void
}

export function CoverParts({cover,author,fr,side,current,choose,set}:PartProps) {
  const options=availableParts(cover,author,side)
  const key=current&&options.includes(current)?current:options[0]
  const b=coverLayout(cover,author)[key]
  const t=(en:string,f:string)=>fr?f:en
  const names=partNames(fr)
  const update=(v:Partial<Bounds>)=>set(key,{...b,...v})
  return <div className="bc-parts">
    <label className="bc-field"><span>{t('Cover part','Élément du modèle')}</span>
      <select data-access="action.articles.cover_part" aria-label={t('Cover part','Élément du modèle')} value={key} onChange={e=>choose(e.target.value as Piece)}>
        {options.map(k=><option key={k} value={k}>{names[k]}</option>)}
      </select>
    </label>
    <div className="bc-row" key={key}>
      <Percent fr={fr} name="X (%)" n={b.x} min={0} max={100-b.w} update={x=>update({x})}/>
      <Percent fr={fr} name="Y (%)" n={b.y} min={0} max={100-b.h} update={y=>update({y})}/>
      {key!=='isbn'&&<>
        <Percent fr={fr} name={t('Width (%)','Largeur (%)')} n={b.w} min={1} max={100} update={w=>update({w,x:Math.min(b.x,100-w)})}/>
        <Percent fr={fr} name={t('Height (%)','Hauteur (%)')} n={b.h} min={1} max={100} update={h=>update({h,y:Math.min(b.y,100-h)})}/>
      </>}
    </div>
    <button type="button" disabled={!cover.positions?.[key]} onClick={()=>set(key)}>
      <RotateCcw size={14}/>{t('Reset position and size','Réinitialiser la position et la taille')}
    </button>
  </div>
}

export function CoverISBN({value,fr,save}:{value?:string;fr:boolean;save:(v?:string)=>void}) {
  const [draft,setDraft]=useState(value||'')
  const code=isbnDigits(draft)
  const t=(en:string,f:string)=>fr?f:en
  return <div className="bc-isbn">
    <label className="bc-field">
      <span>ISBN-13</span>
      <input data-access="action.articles.isbn_13" type="text" aria-label="ISBN-13" inputMode="numeric" placeholder="978 … / 979 …" maxLength={32}
        value={draft} aria-invalid={!!draft&&!code} aria-describedby="bc-isbn-note"
        onChange={e=>setDraft(e.target.value)}
        onKeyDown={e=>{
          if(e.key==='Enter'&&code){e.preventDefault();save(code)}
          if(e.key==='Escape'){e.stopPropagation();setDraft(value||'')}
        }}/>
    </label>
    <small id="bc-isbn-note" role="status">{draft&&!code?t('Check the prefix, 13 digits and check digit.','Vérifiez le préfixe, les 13 chiffres et la clé de contrôle.'):
      value&&code===value?t('EAN-13 on back cover. Verify the printed code.','EAN-13 au verso. Vérifiez le code imprimé.'):
        t('Use the ISBN assigned to this edition.','Utilisez l’ISBN attribué à cette édition.')}</small>
    <div>
      <button type="button" disabled={!code||code===value} onClick={()=>save(code)}><Barcode size={15}/>
        {value?t('Update barcode','Actualiser le code'):t('Add barcode','Ajouter le code-barres')}</button>
      {value&&<button type="button" aria-label={t('Remove barcode','Retirer le code-barres')} title={t('Remove barcode','Retirer le code-barres')} onClick={()=>save()}><Trash2 size={14}/></button>}
    </div>
  </div>
}
