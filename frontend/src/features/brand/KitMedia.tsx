import { useEffect, useState } from 'react'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import { included, storage, mediaRule, photoAccess, type Asset } from '../media/mediaStore'
import { matchesSearch } from '../media/mediaFiles'
import { FontPicker } from '../typography/FontPicker'
import { renderFace, fontAvailable } from '../typography/localFonts'
import { builtInFaces, type BuiltIn } from '../typography/faces'
import type { Kit } from './BrandView'

type Options = {kit:Kit; patch:(next: Partial<Kit>)=>void}
export function KitPhotography({workspace,kit,patch}:Options & {workspace:string}) {
  const policy=usePolicy()
  const {fr}=policy
  const write=policy.can('assets.write')
  const t=(en:string,french:string)=>fr?french:en
  const [local,set]=useState<Asset[]>([])
  const [failed,fail]=useState(false)
  const [draft,edit]=useState<string[]>()
  const [query,search]=useState('')
  useEffect(()=>{
    let live=true
    if(workspace) storage(workspace).then(rows=>{
      if(live)set(rows.filter(r=>r.source==='My uploads'&&r.kind==='Photo'&&!!r.original))
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[workspace])
  const photos=[...local,...included.filter(a=>photoAccess(mediaRule(a)!).every(key=>policy.enabled(key)))]
  const ids=kit.photos??[]
  const filtered=photos.filter(a=>matchesSearch(a,query))
  const close=()=>{edit(undefined);search('')}
  return <section className="kit-photos">
    <div className="sx">
      <h2>{t('Photography','Photographies')}</h2>
      <span className="spacer"/>
      {write && <button className="bv-link" onClick={()=>edit(ids)}>{t('Manage media','Gérer les médias')}</button>}
    </div>
    <div className="kit-photo-grid">
      {ids.map(id=>{
        const photo=photos.find(a=>a.id===id)
        return photo?<img key={id} alt={photo.name} src={photo.src}/>:<small key={id}>{t('Unavailable','Indisponible')}</small>
      })}
    </div>
    {!ids.length && <small>{t('Choose photos from this workspace.','Choisissez des photos de cet espace.')}</small>}
    {draft && write && <Dialog width={660} title={t('Brand photography','Photos de marque')} close={close} closeLabel={t('Close','Fermer')}>
      <div className="file-review kit-editor">
        <strong>{kit.brand.name} · {draft.length} / 12</strong>
        <small>{t('Photo links stay in this workspace. They are excluded from kit exports.',
          'Les liens restent dans cet espace et ne sont pas exportés avec le kit.')}</small>
        {failed && <p role="alert">{t('Cannot read uploaded images.','Lecture des images importées impossible.')}</p>}
        <label>{t('Find photos','Rechercher des photos')}
          <input type="search" value={query} onChange={e=>search(e.target.value)}/>
        </label>
        <div className="kit-photo-grid">
          {filtered.map(a=><button key={a.id} aria-label={a.name} aria-pressed={draft.includes(a.id)}
            disabled={!draft.includes(a.id)&&draft.length>=12}
            onClick={()=>edit(draft.includes(a.id)?draft.filter(id=>id!==a.id):[...draft,a.id])}>
            <img alt="" src={a.src} loading="lazy"/><small>{a.name}</small>
          </button>)}
        </div>
        {!filtered.length && <p role="status">{t('No matching photos.','Aucune photo correspondante.')}</p>}
        {draft.some(id=>!photos.some(p=>p.id===id)) && !failed &&
          <button className="sb" onClick={()=>edit(draft.filter(id=>photos.some(p=>p.id===id)))}>
            {t('Remove unavailable links','Retirer les liens indisponibles')}
          </button>}
        <footer>
          <button className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" onClick={()=>{patch({photos:draft});close()}}>{t('Apply photos','Appliquer les photos')}</button>
        </footer>
      </div>
    </Dialog>}
  </section>
}

export function KitFonts({kit,patch}:Options) {
  const {fr}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [draft,edit]=useState<Kit['styles']>()
  const close=()=>edit(undefined)
  return <>
    <button className="bv-link" onClick={()=>edit(kit.styles)}>{t('Manage fonts','Gérer les polices')}</button>
    {draft && <Dialog width={550} title={t('Manage fonts','Gérer les polices')} close={close} closeLabel={t('Close','Fermer')}>
      <div className="file-review kit-editor">
        <strong>{kit.brand.name}</strong>
        <small>{t('Use the shared font library for each style. Import licensed font files from this device using Browse fonts; installed system fonts are not automatically linked.','Utilisez la bibliothèque de polices partagée pour chaque style. Importez les fichiers autorisés via Parcourir les polices ; les polices système ne sont pas automatiquement liées.')}</small>
        {draft.map((style,i)=><div className="kit-font-row" key={i}>
          <span><strong>{style.name}</strong><small style={{fontFamily:renderFace(style.face)}}>{style.example}</small><small>{!fontAvailable(style.face)?t('Missing · reattach','Manquante · rattacher'):builtInFaces.includes(style.face as BuiltIn)?t('Included','Incluse'):t('Imported on this device','Importée sur cet appareil')}</small></span>
          <FontPicker fr={fr} value={style.face} label={style.name}
            onChange={face=>edit(draft.map((s,j)=>j===i?{...s,face}:s))}/>
        </div>)}
        <footer>
          <button className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" onClick={()=>{
            patch({styles:draft,brand:{...kit.brand,heading:draft[0].face,font:draft[1].face}})
            close()
          }}>{t('Apply fonts','Appliquer les polices')}</button>
        </footer>
      </div>
    </Dialog>}
  </>
}
