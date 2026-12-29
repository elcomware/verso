import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Image as ImageIcon, Search } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { PreviewActions } from '../plans/PreviewActions'
import { photoAccess } from '../media/mediaStore'
import { photos, photoAllowed, matchesPhoto, type Photo } from './photos'
import { accessLabel, type Pack } from './access'
import './library.css'
import './photoLibrary.css'

export default function PhotoLibrary({choose,access}:{
  choose:(src:string,name:string,pack?:Pack,libraryItem?:string)=>void
  access?:string
}) {
  const rights=usePolicy(), {fr}=rights, lang=Number(fr)
  const current=useRef(rights)
  current.current=rights
  const live=useRef(true)
  const panel=useRef<HTMLElement>(null)
  const [selected,select]=useState('')
  const [detail,inspect]=useState(false)
  useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
  const [term,search]=useState(''), [pack,filter]=useState('')
  const [reason,explain]=useState(''), [loading,wait]=useState('')
  const found=photos.filter(p=>(!pack || (p.pack||'Verso')===pack) && matchesPhoto(p,term))
  const photo=found.find(p=>p.id===selected)??found[0]
  const t=(en:string,french:string)=>fr?french:en
  const accessFor=(p:Photo)=>[...photoAccess('photo.'+p.id),...(access?[access]:[])]
  if(!rights.can('assets.read')) return <p>{t('Photo access is restricted.','Accès aux photos restreint.')}</p>
  function preview(p:Photo) {
    select(p.id);explain('');inspect(true)
    requestAnimationFrame(()=>{
      const box=panel.current
      if(!box)return
      if((box.parentElement?.offsetWidth??0)<=700){
        box.scrollIntoView({block:'start'})
        box.focus({preventScroll:true})
      }
    })
  }
  function browse(){
    const thumb=panel.current?.parentElement?.querySelector<HTMLButtonElement>('.creative-tile[aria-pressed=true]')
    inspect(false)
    requestAnimationFrame(()=>{
      thumb?.scrollIntoView({block:'center'})
      thumb?.focus({preventScroll:true})
    })
  }
  async function use(p:Photo) {
    if(loading)return
    function blocked() {
      const r=current.current
      if(!accessFor(p).every(key=>r.requireAccess(key)))return true
      if(!photoAllowed(p,r)) {
        explain(!r.can('projects.write') || !r.can('assets.read') ? t('Read-only workspace.','Espace en lecture seule.')
          :p.pack+' · '+accessLabel(p.pack,r))
        return true
      }
    }
    if(blocked())return
    wait(p.id);explain('')
    try {
      const src=await p.load()
      if(live.current && !blocked()) choose(src,p.label[lang],p.pack,'photo.'+p.id)
    } catch { if(live.current)explain(t('Could not load this photograph.','Impossible de charger cette photo.')) }
    finally { if(live.current)wait('') }
  }
  return <section className="creative-view creative-photos" aria-label={t('Photo library','Photothèque')}>
    <div className="creative-tools">
      <label><Search size={16}/><input type="search" value={term} aria-label={t('Search photos','Rechercher une photo')}
        placeholder={t('Search photos','Rechercher une photo')} onChange={e=>{search(e.target.value);explain('');inspect(false)}}/></label>
      <select data-access="action.creative.photo_collection" aria-label={t('Photo collection','Collection de photos')} value={pack} onChange={e=>{filter(e.target.value);explain('');inspect(false)}}>
        <option value="">{t('All collections','Toutes les collections')}</option>
        {[...new Set(photos.map(p=>p.pack??'Verso'))].map(name=><option key={name}>{name}</option>)}
      </select><small>{found.length} {found.length===1?'photo':'photos'}</small>
    </div>
    {!photo?<p role="status">{t('No matching photos.','Aucune photo correspondante.') }</p>:
    <div className="photo-library" data-detail={detail}>
      <div className="creative-grid">{found.map(p=>(
        <button type="button" className="creative-tile" key={p.id} disabled={!!loading}
          title={p.label[lang]} aria-pressed={p.id===photo.id} onClick={()=>preview(p)}>
          <img loading="lazy" src={p.preview} alt=""/>
          <strong>{p.label[lang]}</strong>
          <small>{p.pack??'Verso'}</small>
        </button>
      ))}</div>
      <aside className="photo-inspector" ref={panel} tabIndex={-1} aria-label={t('Selected photo','Photo sélectionnée')}>
        <button type="button" className="photo-back" onClick={browse}><ChevronLeft size={16}/>{t('Back to photos','Retour aux photos')}</button>
        <h3>{photo.label[lang]}</h3>
        <small>Photo · {photo.pack??'Verso'}</small>
        <img key={photo.id} src={photo.preview} alt={photo.label[lang]}/>
        <PreviewActions access={accessFor(photo)} fr={fr}>
          <button type="button" className="sb dark" disabled={!!loading} onClick={()=>void use(photo)}>
            <ImageIcon size={16}/>{loading?t('Loading…','Chargement…'):t('Use photo','Utiliser la photo')}
          </button>
        </PreviewActions>
        <small>{t('Your project gets a copy. The original stays in the library.','Une copie est ajoutée au projet. L’original reste dans la bibliothèque.')}</small>
        {reason&&<p className="creative-notice" role="status">{reason}</p>}
      </aside>
    </div>}
  </section>
}
