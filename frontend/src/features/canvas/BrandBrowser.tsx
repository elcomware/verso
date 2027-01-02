import {useState,useEffect,type ReactNode} from 'react'
import { ArrowLeft, X, ImagePlus, Pencil } from 'lucide-react'
import {activePhotoTone} from '../layers/photoTone'
import {contrast,type Brand} from '../brand/brand'
import {fontLabel,renderFace,fontAvailable} from '../typography/localFonts'
import {useLocalFaces} from '../typography/FontPicker'
import {validCollectionName} from '../projects/model'
import type { useCanvas } from './Canvas'
import { usePolicy } from '../../app/Policy'
import './brandBrowser.css'

export function BrandBrowser({a,brand,applied,swatches,collectionName,saveCollection,close,editPhoto,children}:{
  a:ReturnType<typeof useCanvas>;brand:Brand;applied:boolean;swatches:string[]
  collectionName?:string;saveCollection:(name:string|undefined)=>void
  close:()=>void;editPhoto:()=>void;children:ReactNode
}){
  const {can}=usePolicy()
  const {fr,item}=a
  useLocalFaces()
  const [themeOpen,showTheme]=useState(true)
  const [assetNotice,showAssetNotice]=useState(false)
  const [collectionDraft,setCollectionDraft]=useState<string>()
  useEffect(()=>setCollectionDraft(undefined),[collectionName])
  const t=(en:string,french:string)=>fr?french:en
  const layer=item?.l
  const compatible=can('projects.write')&&layer&&!layer.locked&&!layer.hidden&&!a.group&&
    layer.kind!=='image'&&layer.kind!=='brand'
  const selectedPhoto=layer?.kind==='image'&&!layer.hidden&&!a.group?layer:undefined
  const treatment=selectedPhoto?activePhotoTone(selectedPhoto.tone):undefined
  const title=fr?'Réglages de marque':'Brand settings'
  const back=fr?'Retour aux calques':'Back to layers'
  const apply=(ink:string)=>{
    if(!compatible)return
    if(layer.outlineOnly)a.patch({strokeInk:ink})
    else if(a.words)a.applyLetters({ink})
    else a.apply({ink})
  }
  return <dialog open className="tool-sheet canvas-browser brand-browser" aria-label={title}>
    <header>
      <button type="button" title={back} aria-label={back} onClick={close}><ArrowLeft size={15}/></button>
      <h2>{title}</h2>
      <button type="button" aria-label={fr?'Fermer':'Close tools'} onClick={close}><X size={16}/></button>
    </header>
    <div className="tool-body">
      <section className="brand-selection">
        <small>{applied?t('Applied page brand','Marque appliquée à la page'):t('Default page colours · no brand applied','Couleurs de la page · aucune marque appliquée')}</small>
        <div className="brand-applied-proof" role="group" aria-label={applied?t('Applied brand proof','Aperçu de marque appliquée'):t('Neutral page proof','Aperçu de page neutre')}
          style={{backgroundColor:brand.accent,color:contrast(brand.accent,brand.ink)>contrast(brand.accent,brand.paper)?brand.ink:brand.paper}}>
          {brand.logo&&<img src={brand.logo} alt={t('Applied logo','Logo appliqué')}/>}
          <strong style={{fontFamily:renderFace(brand.heading??brand.font)}}>{brand.name}</strong>
          {!brand.logo&&<small>{t('No logo assigned','Aucun logo attribué')}</small>}
        </div>
        <div className="brand-collection-row">
          <div><small>{t('Collection','Collection')}</small>
            <strong>{collectionName||t('No collection assigned','Aucune collection définie')}</strong></div>
          {can('projects.write')&&collectionDraft===undefined&&
            <button type="button" className="pe-btn outline" title={t('Edit collection','Modifier la collection')}
              aria-label={t('Edit collection','Modifier la collection')}
              onClick={()=>setCollectionDraft(collectionName??'')}><Pencil size={14}/></button>}
        </div>
        {collectionDraft!==undefined&&can('projects.write')&&<form className="brand-collection-edit"
          onSubmit={e=>{e.preventDefault();const name=collectionDraft.trim();if(!validCollectionName(name)||!can('projects.write'))return
            if(name!==(collectionName??''))saveCollection(name||undefined);setCollectionDraft(undefined)}}>
          <label>{t('Collection name','Nom de la collection')}
            <input autoFocus type="text" maxLength={80} value={collectionDraft}
              onChange={e=>setCollectionDraft(e.target.value)}
              onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setCollectionDraft(undefined)}}}/>
          </label>
          <small>{t('Page metadata only. Does not change the artwork or brand kit.','Métadonnée de page uniquement. Le visuel et le kit de marque restent inchangés.')}</small>
          <div>
            <button type="button" className="pe-btn outline" onClick={()=>setCollectionDraft(undefined)}>{t('Cancel','Annuler')}</button>
            <button type="submit" className="pe-btn black" disabled={!validCollectionName(collectionDraft.trim())}>{t('Save collection','Enregistrer la collection')}</button>
          </div>
        </form>}
        <small>{fr?'Couleurs de la page':'Page colours'}</small>
        <div>{swatches.map(ink=><button type="button" key={ink} disabled={!compatible}
          style={{background:ink}} aria-label={(fr?'Appliquer à la sélection ':'Apply to selection ')+ink}
          title={ink} onClick={()=>apply(ink)}/>)}</div>
        <small>{t('Page text styles','Styles de texte de la page')}</small>
        <div className="brand-type-samples">
          {([{label:t('Heading','Titre'),face:brand.heading??brand.font,bold:true,sample:t('Heading','Titre')},
            {label:t('Body text','Corps du texte'),face:brand.font,bold:false,sample:t('Supporting text','Texte complémentaire')},
            ...(brand.labelStyle?[{label:t('Brand label','Libellé de marque'),...brand.labelStyle,sample:t('Campaign label','Libellé de campagne')}]:[])]).map(style=>
            <button type="button" key={style.label} disabled={!compatible||layer?.kind!=='text'||!fontAvailable(style.face)}
              aria-label={style.label} onClick={()=>a.patch({face:style.face,bold:style.bold})}>
              <span style={{fontFamily:renderFace(style.face),fontWeight:style.bold?700:400}}>{style.sample}</span>
              <small>{fontLabel(style.face,fr)}</small>
            </button>)}
        </div>
        {!compatible&&<small>{t('Select unlocked text or a shape.','Sélectionnez un texte ou une forme déverrouillée.')}</small>}
      </section>
      <details className="brand-extra-section">
        <summary>{t('Assets','Éléments de marque')}</summary>
        {applied&&brand.logo?<div className="brand-asset-actions">
          <img src={brand.logo} alt={t('Page logo','Logo de la page')}/>
          <button type="button" className="pe-btn outline" disabled={!can('projects.write')||!can('assets.read')||!!a.group}
            onClick={()=>{if(a.insertPageLogo()){showAssetNotice(false);close()}else showAssetNotice(true)}}>
            <ImagePlus size={15}/>{t('Use page logo','Utiliser le logo de la page')}
          </button>
          {assetNotice&&<small role="status">{t('Unlock or reveal the logo layer, or select outside a group.','Déverrouillez ou affichez le logo, ou sélectionnez hors d’un groupe.')}</small>}
          <small>{t('Uses the actual embedded page logo. No duplicate media file is created.','Utilise le logo intégré à la page. Aucun fichier média dupliqué.')}</small>
        </div>:<small>{t('No logo assigned to this page. Load or upload a logo under Design theme.','Aucun logo attribué à cette page. Chargez ou importez un logo depuis le thème.')}</small>}
      </details>
      <details className="brand-extra-section">
        <summary>{t('Photo treatments','Traitements photo')}</summary>
        {selectedPhoto?<div className="brand-photo-summary">
          <div>{selectedPhoto.photo&&<img src={selectedPhoto.photo} alt="" />}
            <strong>{selectedPhoto.name||t('Selected photo','Photo sélectionnée')}</strong></div>
          <small role="status">{t('Current treatment','Traitement actuel')} · {treatment?treatment.name[Number(fr)]:t('Custom','Personnalisé')}</small>
          <button type="button" className="pe-btn outline" disabled={!can('projects.write')||selectedPhoto.locked}
            onClick={editPhoto}>{t('Edit photo treatments','Modifier les traitements photo')}<span aria-hidden="true">›</span></button>
          <small>{t('Opens the photo inspector. These are editable photo adjustments, not saved brand-specific recipes.','Ouvre l’inspecteur photo. Ces réglages modifiables ne sont pas des recettes de marque enregistrées.')}</small>
        </div>:<small>{t('Select an unlocked photo to use the existing colour treatments.','Sélectionnez une photo déverrouillée pour utiliser les traitements existants.')}</small>}
      </details>
      <details className="brand-theme-editor" open={themeOpen} onToggle={e=>showTheme(e.currentTarget.open)}>
        <summary>{t('Design theme & defaults','Thème et réglages par défaut')}</summary>
        {children}
      </details>
    </div>
  </dialog>
}
