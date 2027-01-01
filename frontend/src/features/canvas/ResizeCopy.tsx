import {useState} from 'react'
import {Info,X} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'
import {formatInfo,type Project,type Format} from '../projects/model'
import {Preview} from '../rendering/Preview'
import {compose} from '../rendering/scene'

export function ResizeCopy({p,source,save,close}:{
  p:Project;source:Format;save:()=>Promise<void>;close:()=>void
}){
  const ref=useModalFocus()
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const [i,seek]=useState(0)
  const fr=p.locale==='fr'
  const t=(en:string,french:string)=>fr?french:en
  const [w,h]=formatInfo(p.format),[sw,sh]=formatInfo(source)
  const clipped=p.pages.some(page=>compose(page,p.format,p.locale).overflow)
  const action=t('Resize a copy','Redimensionner une copie')
  return <dialog ref={ref} className="cv-resize" aria-label={action} onCancel={e=>{
    e.preventDefault()
    if(!busy)close()
  }}>
    <header><strong>{action}</strong><button disabled={busy} title={t('Close','Fermer')} onClick={close}><X/></button></header>
    <div className="cv-resize-body">
    <section>
      <div className="cv-resize-dimensions" role="group" aria-label={t('Copy dimensions','Dimensions de la copie')}>
        <div><small>{t('Original size','Taille originale')}</small><strong>{sw} × {sh} px</strong></div>
        <div><small>{t('Output size','Taille finale')}</small><strong>{w} × {h} px</strong></div>
      </div>
      <button className="cv-resize-change" disabled={busy} onClick={close}>{t('Change size','Changer la taille')}</button>
      {p.pages.length>1&&<select aria-label="Page" value={i} onChange={e=>seek(Number(e.target.value))}>
        {p.pages.map((page,index)=><option value={index} key={page.id}>Page {index+1}</option>)}
      </select>}
      <p className="cv-resize-note"><Info aria-hidden="true"/><span>{t('A separate project opens. Your original stays at its current size. Check text and image crops before exporting.',
        'Une copie distincte s’ouvrira. La taille originale est conservée. Vérifiez le texte et le recadrage avant l’export.')}</span></p>
      {(clipped||error)&&<p role="alert">{error||t('Text may overflow. Review the copy before export.',
        'Le texte peut dépasser. Vérifiez la copie avant l’export.')}</p>}
    </section>
    <div className="cv-resize-proof">
      <Preview p={p.pages[i]} format={p.format} lang={p.locale} scale={Math.min(1,660/Math.max(w,h))}/>
      <small>{t('Output preview','Aperçu final')}</small>
    </div>
    </div>
    <footer>
      <button disabled={busy} onClick={close}>{t('Cancel','Annuler')}</button>
      <button disabled={busy} onClick={async()=>{
        wait(true)
        try{await save()}catch(e){warn(e instanceof Error?e.message:t('Unable to save.','Enregistrement impossible.'));wait(false)}
      }}>{busy?t('Saving…','Enregistrement…'):action}</button>
    </footer>
  </dialog>
}
