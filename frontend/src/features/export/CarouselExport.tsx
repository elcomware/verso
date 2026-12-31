import { useEffect, useRef, useState } from 'react'
import { Download, Info } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import { native } from '../../adapters/platform'
import { canPickDestination, pageDestination } from '../../adapters/pageDestination'
import { Preview } from '../rendering/Preview'
import { formatInfo, type Project } from '../projects/model'
import { deliver, fileStem } from './export'
import './carouselExport.css'

type Props = {p:Project; current:number; close:()=>void; notify:(message:string)=>void}
export function CarouselExport({p,current,close,notify}:Props) {
  const count=p.pages.length
  const [w,h]=formatInfo(p.format)
  const fr=p.locale==='fr'
  const t=(en:string,frText:string)=>fr?frText:en
  const rights=usePolicy()
  const available=(kind:string)=>rights.exportable(kind,count)
  const [kind,format]=useState<'pdf'|'zip'>(available('pdf')?'pdf':'zip')
  const [range,scope]=useState('all')
  const [from,setStart]=useState('1')
  const [to,setEnd]=useState(String(count))
  const [descriptions,include]=useState(true)
  const [destination,choose]=useState('default')
  const [error,warn]=useState('')
  const [busy,progress]=useState('')
  const job=useRef<AbortController|null>(null)
  useEffect(()=>()=>job.current?.abort(),[])
  const first=range==='range'?Number(from):range==='current'?current+1:1
  const last=range==='range'?Number(to):range==='current'?current+1:count
  const valid=Number.isInteger(first)&&Number.isInteger(last)&&first>=1&&last>=first&&last<=count
  const pdf=kind==='pdf'
  const cancel=()=>{
    job.current?.abort()
    close()
  }
  async function run() {
    if(!valid||job.current||!available(kind))return
    const snapshot={...p,pages:p.pages.slice(first-1,last)}
    const controller=new AbortController()
    job.current=controller
    progress(t('Preparing…','Préparation…'))
    warn('')
    try{
      // Request the optional file handle during the click's user activation.
      const save=destination==='pick'?await pageDestination(fileStem(snapshot)+'.'+kind,kind):undefined
      controller.signal.throwIfAborted()
      const update=()=>progress(t('Rendering pages…','Rendu des pages…'))
      const result=await deliver(snapshot,0,kind,update,rights.plan,controller.signal,undefined,{descriptions,save})
      if(result!=='cancelled'&&!controller.signal.aborted){
        notify(t('Export ready','Export prêt'))
        close()
      }
    }catch(e){
      if(!controller.signal.aborted&&!(e instanceof DOMException&&e.name==='AbortError')){
        warn(e instanceof Error?e.message:t('Could not export pages.','Échec de l’exportation.'))
      }
    }finally{
      job.current=null
      progress('')
    }
  }
  return <Dialog title={t('Export carousel','Exporter le carrousel')} width={512}
    close={cancel} onEscape={cancel} closeLabel={t('Close','Fermer')}>
    <div className="carousel-export">
      <fieldset disabled={!!busy}>
        <div className="ce-project">
          <Preview p={p.pages[valid?first-1:0]} format={p.format} lang={p.locale} scale={.14} still/>
          <div><b>{p.name}</b><small>{count} {count===1?'page':'pages'} · {w} × {h} px</small></div>
        </div>
        <label>{t('Output','Sortie')}
          <select value={kind} onChange={e=>{format(e.target.value==='zip'?'zip':'pdf');warn('')}}>
            <option value="pdf" disabled={!available('pdf')}>PDF</option>
            <option value="zip" disabled={!available('zip')}>Images · PNG + JPEG (ZIP)</option>
          </select>
        </label>
        <label>Pages
          <select value={range} onChange={e=>{scope(e.target.value);warn('')}}>
            <option value="all">{t('All pages','Toutes les pages')} ({count})</option>
            <option value="current">{t('Current page','Page actuelle')} ({current+1})</option>
            <option value="range">{t('Custom range','Plage personnalisée')}</option>
          </select>
        </label>
        {range==='range'&&<div className="ce-range">
          <label>{t('From','De')}<input type="number" min={1} max={count} step={1} value={from}
            onChange={e=>setStart(e.target.value)}/></label>
          <label>{t('To','À')}<input type="number" min={1} max={count} step={1} value={to}
            onChange={e=>setEnd(e.target.value)}/></label>
        </div>}
        {!valid&&<span role="alert">{t('Use whole page numbers in ascending order, from 1 to ',
          'Saisissez des numéros entiers en ordre croissant, de 1 à ')}{count}.</span>}
        {canPickDestination()?<label>Destination
          <select value={destination} onChange={e=>choose(e.target.value)}>
            <option value="default">{t('Browser download','Téléchargement')}</option>
            <option value="pick">{t('Choose where to save…','Choisir l’emplacement…')}</option>
          </select>
        </label>:<span>{native?t('Choose a location when saving.','Choisissez un dossier à l’enregistrement.')
          :t('Download to this device.','Téléchargement sur cet appareil.')}</span>}
        <label className="ce-check"><input type="checkbox" checked={descriptions}
          onChange={e=>include(e.target.checked)}/>{t('Include text descriptions','Inclure les descriptions')}</label>
        <div className="ce-note"><Info size={17}/>{pdf
          ? t('One slide per PDF page.','Une diapositive par page PDF.') + (descriptions?t(' Descriptions are attached as a text file.',
            ' Les descriptions sont jointes dans un fichier texte.'):'')
          : t('One PNG and JPEG per page, with captions.','Un PNG et un JPEG par page, avec légendes.')}</div>
        {!available(kind)&&<span role="alert">{t('Your plan does not include this export.',
          'Votre offre ne comprend pas cet export.')}</span>}
        {error&&<span role="alert">{error}</span>}
      </fieldset>
      <footer>
        <span role="status">{busy}</span>
        <button className="sb" type="button" onClick={cancel}>{t('Cancel','Annuler')}</button>
        <button className="sb dark" type="button" disabled={!valid||!available(kind)||!!busy}
          onClick={run}><Download size={16}/>{t('Export ','Exporter ')}{kind.toUpperCase()}</button>
      </footer>
    </div>
  </Dialog>
}
