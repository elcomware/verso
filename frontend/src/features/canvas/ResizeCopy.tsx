import {useMemo,useState} from 'react'
import {Info,X} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'
import {formatInfo,type Project} from '../projects/model'
import {Preview} from '../rendering/Preview'
import {compose} from '../rendering/scene'
import {fitEditableCopy} from '../projects/fitEditableCopy'

export function ResizeCopy({p,source,save,close}:{
  p:Project;source:Project;save:(draft:Project)=>Promise<void>;close:()=>void
}){
  const ref=useModalFocus()
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const [i,seek]=useState(0)
  const fit=useMemo(()=>fitEditableCopy(source,p),[source,p])
  const [scale,setScale]=useState(true)
  const draft=scale&&fit?fit:p
  const fr=p.locale==='fr'
  const t=(en:string,french:string)=>fr?french:en
  const [w,h]=formatInfo(p.format),[sw,sh]=formatInfo(source.format)
  const clipped=draft.pages.some(page=>compose(page,draft.format,draft.locale).overflow)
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
      {fit&&<label className="cv-resize-fit"><input type="checkbox" disabled={busy} checked={scale} onChange={e=>setScale(e.target.checked)}/>
        <span>{t('Scale layers to fit','Ajuster les calques à la taille')}<small>{t('Keep the whole artwork and its proportions.','Conserver le visuel entier et ses proportions.')}</small></span>
      </label>}
      {!fit&&source.format!==p.format&&<p className="cv-resize-unavailable">{t('This design uses adaptive resizing. Uniform layer scaling is not available for its layout or effects.',
        'Ce visuel utilise le redimensionnement adaptatif. La mise à l’échelle uniforme des calques n’est pas disponible pour sa disposition ou ses effets.')}</p>}
      {p.pages.length>1&&<select aria-label="Page" value={i} onChange={e=>seek(Number(e.target.value))}>
        {p.pages.map((page,index)=><option value={index} key={page.id}>Page {index+1}</option>)}
      </select>}
      <p className="cv-resize-note"><Info aria-hidden="true"/><span>{t('A separate project opens. Your original stays at its current size. Check text and image crops before exporting.',
        'Une copie distincte s’ouvrira. La taille originale est conservée. Vérifiez le texte et le recadrage avant l’export.')}</span></p>
      {(clipped||error)&&<p role="alert">{error||t('Text may overflow. Review the copy before export.',
        'Le texte peut dépasser. Vérifiez la copie avant l’export.')}</p>}
    </section>
    <div className="cv-resize-proof">
      <Preview key={scale&&fit?'uniform':'adapt'} p={draft.pages[i]} format={draft.format} lang={draft.locale} scale={Math.min(1,660/Math.max(w,h))}/>
      <small>{t('Output preview','Aperçu final')}</small>
    </div>
    </div>
    <footer>
      <button disabled={busy} onClick={close}>{t('Cancel','Annuler')}</button>
      <button disabled={busy} onClick={async()=>{
        wait(true)
        try{await save(draft)}catch(e){warn(e instanceof Error?e.message:t('Unable to save.','Enregistrement impossible.'));wait(false)}
      }}>{busy?t('Saving…','Enregistrement…'):action}</button>
    </footer>
  </dialog>
}
