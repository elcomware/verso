import {useEffect,useState} from 'react'
import {Download,FileDown,Info,X} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'
import {usePolicy} from '../../app/Policy'
import {desktop,native,saveBlob} from '../../adapters/platform'
import {formatInfo,type Project} from '../projects/model'
import {paint} from '../rendering/render'
import {usedImages} from '../projects/dependencies'
import {ExportFontWarning,unavailable} from '../typography/ExportFontWarning'
import {useLocalFaces} from '../typography/FontPicker'
import {allowedScale,deliver,fileStem,imageFile} from './export'
import {Watermarks} from './Watermarks'
import './posterOutput.css'

function Proof({p,i}:{p:Project;i:number}){
  const [url,set]=useState('')
  useEffect(()=>{
    let mounted=true
    const canvas=document.createElement('canvas')
    const [w,h]=formatInfo(p.format)
    paint(canvas,p.pages[i],p.format,p.locale,112/Math.max(w,h))
      .then(()=>{if(mounted)set(canvas.toDataURL())}).catch(()=>{if(mounted)set('')})
    return ()=>{mounted=false}
  },[p,i])
  return url?<img src={url} alt=""/>:<FileDown aria-hidden="true"/>
}
type Options={
  p:Project;i:number;initial:string;advanced:()=>void;close:()=>void
  notify:(msg:string)=>void
}
const types=['png','jpg','webp','pdf']
const names:Record<string,string>={png:'PNG',jpg:'JPEG',webp:'WebP',pdf:'PDF'}

export function PosterOutput({p,i,initial,advanced,close,notify}:Options){
  const dialog=useModalFocus()
  const policy=usePolicy()
  useLocalFaces()
  const fr=p.locale==='fr',t=(en:string,frText:string)=>fr?frText:en
  const [format,select]=useState(types.includes(initial)?initial:'png')
  const [scale,size]=useState(1)
  const [transparent,background]=useState(false)
  const [copy,share]=useState(initial==='share')
  const [permitted,confirm]=useState(false)
  const [file,prepare]=useState<{project:Project;blob:Blob}>()
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const [w,h]=formatInfo(p.format)
  const resolution=(s:number)=>Math.round(w*s)+' × '+Math.round(h*s)+' px'
  const ready=file?.project===p?file.blob:null
  const can=(kind:string)=>policy.exportable(kind==='verso'?'json':kind,p.pages.length)
  const mode=copy?'verso':format
  const missing=unavailable(p,i,mode)
  const destination=desktop?t('Choose a folder when saving.','Choisissez le dossier lors de l’enregistrement.'):
    native?t('Choose a destination in the share sheet.','Choisissez une destination dans le menu de partage.'):
      t('Your browser will download the file.','Le navigateur téléchargera le fichier.')
  const locked=!can(mode)
  const blocked=busy||locked||!!missing.length||(copy&&(!ready||!permitted))
useEffect(()=>{
    if(!copy||locked)return
    let current=true
    prepare(undefined)
    confirm(false)
    async function prepareCopy(){
      const sources=await usedImages(p)
      if(sources.some(r=>r.clearance!=='confirmed'))throw Error(fr?'Vérifiez les droits des images avant le transfert.':'Review image rights before transferring this project.')
      const {makeBackup}=await import('../projects/portable')
      if(!current)return
      const blob=await makeBackup(p)
      if(current)prepare({project:p,blob})
    }
    prepareCopy().catch(e=>{if(current)warn(e.message)})
    return ()=>{current=false}
  },[copy,p,locked,fr])
  async function save(){
    if(blocked)return
    wait(true)
    warn('')
    try{
      const render=async()=>{
        if(copy&&ready)return saveBlob(ready,fileStem(p)+'.verso')
        if(format==='pdf')return deliver(p,i,'pdf',()=>{},policy.plan)
        const image=await imageFile(p,i,format,policy.plan,undefined,{scale,transparent:transparent&&format!=='jpg'})
        return saveBlob(image.blob,image.filename)
      }
      const outcome=await render()
      if(outcome==='cancelled')return warn(t('Save cancelled.','Enregistrement annulé.'))
      close()
      notify(outcome==='shared'?t('Share requested','Partage demandé'):t('Export ready','Export prêt'))
    }catch(e){warn(e instanceof Error?e.message:t('Export failed.','Échec de l’export.'))}
    finally{wait(false)}
  }
  const title=copy?t('Send a project copy','Envoyer une copie du projet'):t('Export poster','Exporter l’affiche')
  return <dialog className="poster-output" aria-labelledby="po-title" lang={p.locale}
    data-unsaved-copy={desktop && copy && (busy || !!error)} ref={dialog} onCancel={e=>{
    e.preventDefault()
    if(!busy)close()
  }}>
    <header><h2 id="po-title">{title}</h2>
      <button title={t('Close export','Fermer')} disabled={busy} onClick={close}><X/></button></header>
    <section>
      <div className="po-proof"><Proof p={p} i={i}/>
        <div><strong>{p.name}</strong><small>{resolution(1)} · {p.pages.length} page{p.pages.length>1?'s':''}</small></div>
      </div>
{copy?<><p>{t('The .verso file includes editable layers, captions and permitted media. Font files and private packs stay out.',
        'Le fichier .verso contient les calques, les légendes et les médias autorisés. Les polices et les packs privés en sont exclus.')}</p>
        <div className="po-summary"><strong>{t('File size','Taille du fichier')}</strong>
          <output>{ready?Math.ceil(ready.size/1024).toLocaleString(fr?'fr':'en')+' '+t('KiB','Kio'):error||locked?'—':'…'}</output>
        </div>
        <label><input type="checkbox" disabled={busy||!ready} checked={permitted} onChange={e=>confirm(e.target.checked)}/>
          {t('I have permission to share the included content.','Je peux partager le contenu inclus.')}</label>
      </>:<>
        <label className="po-field">{t('File format','Format du fichier')}
          <select value={format} disabled={busy} onChange={e=>{select(e.target.value);warn('')}}>
            {types.map(k=><option key={k} value={k}>{names[k]}{can(k)?'':' · '+policy.exportPlans(k,p.pages.length)}</option>)}
          </select>
        </label>
        {format!=='pdf'&&<label className="po-field">{t('Resolution','Résolution')}
          <select disabled={busy} value={scale} onChange={e=>{size(Number(e.target.value));warn('')}}>
            {[.5,1,2].map(s=><option key={s} value={s} disabled={!allowedScale(p.format,s)}>{s}× · {resolution(s)}</option>)}
          </select>
        </label>}
        {(format==='png'||format==='webp')&&<label><input type="checkbox" disabled={busy} checked={transparent}
          onChange={e=>background(e.target.checked)}/>{t('Transparent background','Arrière-plan transparent')}</label>}
        <ExportFontWarning project={p} page={i} mode={mode} busy={busy}/>
        <details><summary>{t('Watermarks and more formats','Filigranes et autres formats')}</summary>
          <Watermarks project={p} page={i} current disabled={busy}/>
          <button disabled={busy} onClick={advanced}>{t('All export options','Toutes les options')}</button>
        </details>
      </>}
      <div className="po-tip"><Info/>{destination}</div>
      {(locked||error||!!missing.length)&&<p role="alert">{locked?t('Unavailable on this plan.','Indisponible avec cette offre.'):
        error||t('Restore missing fonts before exporting.','Restaurez les polices manquantes avant l’export.')}</p>}
    </section>
<footer>
      {copy?<button disabled={busy} onClick={close}>{t('Cancel','Annuler')}</button>:
        <button disabled={busy} onClick={()=>{warn('');share(true)}}>{t('Save .verso copy','Copie .verso')}</button>}
      <button className="po-save" disabled={blocked} onClick={save}><Download/>
        {busy?t('Saving…','Enregistrement…'):copy?t('Save .verso copy','Enregistrer la copie'):t('Export ','Exporter ')+names[format]}</button>
    </footer>
  </dialog>
}
