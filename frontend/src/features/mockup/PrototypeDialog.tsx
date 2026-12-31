import {useEffect,useState} from 'react'
import {X,Download} from 'lucide-react'
import type {EditorProps} from '../../app/types'
import {usePolicy} from '../../app/Policy'
import {useModalFocus} from '../../ui/useModalFocus'
import {saveBlob} from '../../adapters/platform'
import type {PrototypeMode} from './PrototypeDock'
import {FrameSettings} from './FrameSettings'
import {prepare,type Output} from './prepare'
import {renderOutput,packageOutput} from './output'
import './prototype.css'

type Props={x:EditorProps;layerId?:string;mode:PrototypeMode;close:()=>void}
export default function PrototypeDialog({x,layerId,mode,close}:Props){
  const dialog=useModalFocus()
  const fr=x.p.locale==='fr'
  const title=mode==='links'?'Prototype':mode==='preview'?(fr?'Aperçu':'Preview'):(fr?'Publier la maquette':'Publish mockup')
  return <dialog ref={dialog} className={'proto-modal proto-'+mode} aria-label={title} onCancel={close}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <div><header><strong>{title}</strong>
      <button type="button" aria-label={fr?'Fermer':'Close'} onClick={close}><X size={16}/></button></header>
      {mode==='links'?<FrameSettings x={x} layerId={layerId} close={close}/>:
        <OutputView x={x} publish={mode==='export'} close={close}/>}
    </div>
  </dialog>
}

function OutputView({x,publish,close}:{x:EditorProps;publish:boolean;close:()=>void}){
  const {p}=x
  const rights=usePolicy()
  const t=(en:string,fr:string)=>p.locale==='fr'?fr:en
  const [out,show]=useState<Output>()
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const [responsive,reflow]=useState(true)
  const [w,width]=useState(0)
  const [kind,format]=useState('HTML')
  const [html,display]=useState('')
  const canExport=rights.exportable('zip',p.pages.length)&&rights.enabled('create.mockup')
  const [doc]=useState(p)
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    prepare(doc,rights.plan,signal).then(result=>{
      if(!signal.aborted)show(result)
    }).catch(()=>{if(!signal.aborted)warn(doc.locale==='fr'?'Vérifiez les images et la taille du projet.':'Check for missing images or oversized artwork.')})
    return ()=>controller.abort()
  },[doc,rights.plan])
  useEffect(()=>{
    if(!out)return
    let live=true
    const urls:Record<string,string>={}
    async function preview(tree:Output){
      for(const [path,blob] of Object.entries(tree.files)){
        if(!live)return
        urls[path]=await new Promise<string>((resolve,reject)=>{
          const reader=new FileReader()
          reader.onload=()=>resolve(String(reader.result))
          reader.onerror=reject
          reader.readAsDataURL(blob)
        })
      }
      if(!live)return
      display(renderOutput(tree,responsive,false,urls))
    }
    preview(out).catch(()=>{if(live)warn(doc.locale==='fr'?'Aperçu indisponible':'Preview unavailable')})
    return ()=>{live=false}
  },[out,responsive,doc.locale])
async function download(){
    if(!out||busy||!canExport||out.errors.length)return
    warn('')
    wait(true)
    try{
      const blob=await packageOutput(out,responsive,kind==='React')
      const result=await saveBlob(blob,'Prototype-'+kind+'.zip')
      if(result!=='cancelled')x.notify(t('Prototype exported','Maquette exportée'))
    }catch{warn(t('Could not save this archive.','Échec de l’enregistrement.'))}
    finally{wait(false)}
  }
  return <>
    <div className="proto-row">
      <select aria-label={t('Layout','Disposition')} value={Number(responsive)} onChange={e=>reflow(e.target.value==='1')}>
        <option value="1">{t('Responsive layout','Disposition adaptative')}</option>
        <option value="0">{t('Fixed proportions','Proportions fixes')}</option>
      </select>
      <select aria-label={t('Viewport','Largeur')} value={w} onChange={e=>width(Number(e.target.value))}>
        <option value={0}>{t('Fit window','Adapter à la fenêtre')}</option>
        {[320,390,768,1024,1440].map(value=><option value={value} key={value}>{value} px</option>)}
      </select>
      {out&&<small>{out.width} × {out.height} · {out.pages.length} {t('frames','écrans')}</small>}
    </div>
    <div className="proto-viewport">{html?<iframe sandbox="" title="Prototype" srcDoc={html} style={{width:w||'100%'}}/>:!error&&<progress/>}</div>
    <div className="proto-report">
      {error&&<p role="alert">{error}</p>}
      {out?.errors.map((e,i)=><p role="alert" key={i}>{e}</p>)}
      {out&&<details open={out.warnings.length>0}>
        <summary>{t('Export notes','Notes d’exportation')} · {out.warnings.length}</summary>
        <p>{t('Free positioning preserves artwork as images. Stacks, grids and rows reflow text with system fonts. Use Tab, Enter and browser Back to navigate.',
          'Le placement libre conserve le dessin en images. Les piles, grilles et lignes utilisent les polices système. Utilisez Tab, Entrée et Retour pour naviguer.')}</p>
        {out.warnings.map((v,i)=><p key={i}>{v}</p>)}
      </details>}
      {publish&&!canExport&&<p role="alert">{t('Your plan does not include this export.','Votre offre ne comprend pas cet export.')}</p>}
    </div>
    {publish&&<footer>
      <button type="button" onClick={()=>{close();x.exportDesign()}}>{t('Other formats','Autres formats')}</button>
      <select aria-label={t('Code format','Format du code')} value={kind} disabled={busy} onChange={e=>format(e.target.value)}>
        <option>HTML</option><option>React</option>
      </select>
      <button className="proto-primary" data-access="export.zip" disabled={busy||!out||!!out.errors.length||!canExport}
        onClick={download}><Download size={15}/> {t('Download ZIP','Télécharger le ZIP')}</button>
    </footer>}
  </>
}
