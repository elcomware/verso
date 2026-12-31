import {useState} from 'react'
import {X} from 'lucide-react'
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
    <div className="cv-resize-proof">
      <Preview p={p.pages[i]} format={p.format} lang={p.locale} scale={Math.min(1,660/Math.max(w,h))}/>
    </div>
    <section>
      <strong>{sw} × {sh} px &nbsp; → &nbsp; {w} × {h} px</strong>
      {p.pages.length>1&&<select aria-label="Page" value={i} onChange={e=>seek(Number(e.target.value))}>
        {p.pages.map((page,index)=><option value={index} key={page.id}>Page {index+1}</option>)}
      </select>}
      <p>{t('Check text and image crops. This opens a separate project and keeps the original size.',
        'Vérifiez le texte et le recadrage. Une copie distincte s’ouvrira sans modifier la taille de l’original.')}</p>
      {(clipped||error)&&<p role="alert">{error||t('Text may overflow. Review the copy before export.',
        'Le texte peut dépasser. Vérifiez la copie avant l’export.')}</p>}
    </section>
    <footer>
      <button disabled={busy} onClick={close}>{t('Cancel','Annuler')}</button>
      <button disabled={busy} onClick={async()=>{
        wait(true)
        try{await save()}catch(e){warn(e instanceof Error?e.message:t('Unable to save.','Enregistrement impossible.'));wait(false)}
      }}>{busy?t('Saving…','Enregistrement…'):action}</button>
    </footer>
  </dialog>
}
