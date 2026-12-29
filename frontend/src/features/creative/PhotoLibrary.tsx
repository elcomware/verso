import { useEffect, useRef, useState } from 'react'
import { LockKeyhole, Search } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { photos, photoAllowed, matchesPhoto, type Photo } from './photos'
import { accessLabel, type Pack } from './access'
import './library.css'

export default function PhotoLibrary({choose}:{
  choose:(src:string,name:string,pack?:Pack,libraryItem?:string)=>void
}) {
  const rights=usePolicy(), {fr}=rights, lang=Number(fr)
  const current=useRef(rights)
  current.current=rights
  const live=useRef(true)
  useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
  const [term,search]=useState(''), [pack,filter]=useState('')
  const [reason,explain]=useState(''), [loading,wait]=useState('')
  const found=photos.filter(p=>(!pack || (p.pack||'Verso')===pack) && matchesPhoto(p,term))
  const t=(en:string,french:string)=>fr?french:en
  if(!rights.can('assets.read')) return <p>{t('Photo access is restricted.','Accès aux photos restreint.')}</p>
  async function use(p:Photo) {
    if(loading)return
    function blocked() {
      const r=current.current
      if(!r.requireAccess('photo.'+p.id))return true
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
        placeholder={t('Search photos','Rechercher une photo')} onChange={e=>{search(e.target.value);explain('')}}/></label>
      <select data-access="action.creative.photo_collection" aria-label={t('Photo collection','Collection de photos')} value={pack} onChange={e=>{filter(e.target.value);explain('')}}>
        <option value="">{t('All collections','Toutes les collections')}</option>
        {[...new Set(photos.map(p=>p.pack??'Verso'))].map(name=><option key={name}>{name}</option>)}
      </select><small>{found.length} {found.length===1?'photo':'photos'}</small>
    </div>
    {!found.length&&<p role="status">{t('No matching photos.','Aucune photo correspondante.') }</p>}
    {reason&&<p className="creative-notice" role="status"><LockKeyhole size={14}/>{reason}</p>}
    <div className="creative-grid">{found.map(p=>{
      const label=p.label[lang],locked=!photoAllowed(p,rights)
      return <button type="button" className="creative-tile" key={p.id} data-access={'photo.'+p.id} disabled={!!loading}
        title={label} onClick={()=>void use(p)}>
        <img loading="lazy" src={p.preview} alt=""/>
        <strong>{label}</strong>
        <small>{locked&&<LockKeyhole size={13}/>}{loading===p.id?'…':locked?rights.unlock('photo.'+p.id):p.pack??'Verso'}</small>
      </button>
    })}</div>
  </section>
}
