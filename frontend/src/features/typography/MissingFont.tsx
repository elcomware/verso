import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Info, TriangleAlert, Type } from 'lucide-react'
import { localNamespace } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import type { EditorProps } from '../../app/types'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { request } from '../projects/project'
import type { Summary } from '../projects/model'
import { prepareProject } from '../workspace/projectReuse'
import { FontPicker, ReattachFont, useLocalFaces } from './FontPicker'
import { fontAvailable, fontLabel } from './localFonts'
import { type Face } from './faces'
import { missingFaces, replaceInCopy } from './missingFaces'
import './missingFont.css'

type Props = Pick<EditorProps,'p'|'workspaceKey'|'notify'>

// This notice also finds text on other pages and in the other language.
// Keep editing and exporting available while an original font is offline.
export function MissingFont({x,children}:{x:Props;children:ReactNode}){
  const {fr}=usePolicy()
  const local=useLocalFaces()
  const [open,show]=useState(false)
  const missing=useMemo(()=>missingFaces(x.p),[x.p.pages, x.p.locale, local])
  useEffect(()=>{if(!missing.size)show(false)},[missing.size])
  if(!missing.size)return children
  const title=fr?'Remplacer une police manquante':'Replace a missing font'
  return <>
    <button type="button" className="pe-alert type-warning" aria-haspopup="dialog"
      title={title} onClick={()=>show(true)}>
      <TriangleAlert aria-hidden/>
      <span role="status">{fr?'Police manquante. Inter est utilisé pour l’aperçu.':'Missing font. Using Inter for preview.'}</span>
      <b>{fr?'Vérifier':'Review'}</b><ChevronRight aria-hidden/>
    </button>
    {open&&createPortal(<Resolver x={x} missing={missing} title={title} close={()=>show(false)}/>,document.body)}
  </>
}

function Resolver({x,missing,title,close}:{x:Props;missing:ReturnType<typeof missingFaces>;title:string;close:()=>void}){
  const rights=usePolicy()
  const {fr}=rights
  const t=(en:string,french:string)=>fr?french:en
  const faces=Array.from(missing.keys())
  const [selected,choose]=useState<Face>(faces[0])
  const [replacement,replace]=useState<Face>('CormorantGaramond')
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const sending=useRef(false)
  const face=missing.has(selected)?selected:faces[0]
  const usage=missing.get(face)!
  const workspace=x.workspaceKey??localNamespace()
  const writable=rights.can('projects.write')&&rights.can('projects.read')&&rights.can('assets.read')
  const begin=useOperation(workspace,x.p,rights.plan,rights.matrix,rights.licences,writable)
  const closeIdle=()=>{if(!sending.current)close()}
  async function saveCopy(){
    if(sending.current||!writable||!fontAvailable(replacement))return
    sending.current=true
    wait(true)
    warn('')
    const active=begin()
    const guard=()=>{
      active()
      if(localNamespace()!==workspace||fontAvailable(face)||!fontAvailable(replacement))throw Error()
    }
    try{
      const {withLocalMediaCopy}=await import('../projects/portable')
      guard()
      const copy=await prepareProject(x.p,workspace,rights,'copy')
      copy.name=Array.from(x.p.name).slice(0,60).join('')+t(' (font copy)',' (copie police)')
      guard()
      await withLocalMediaCopy(x.p,async id=>{
        guard()
        replaceInCopy(copy,id,face,replacement)
        await request<Summary>('/'+id,{
          method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(copy),
        })
      })
      // Once saved, no navigation or refresh should roll back copied media.
      if(workspace!==localNamespace())return
      close()
      x.notify(t('Copy saved in My projects. Original unchanged.','Copie dans Mes projets. Original inchangé.'))
    }catch{
      warn(t('Could not save a copy. Check permissions, linked files and available storage. The original is unchanged.',
        'Copie impossible. Vérifiez les autorisations, les fichiers liés et le stockage. L’original est inchangé.'))
    }finally{
      sending.current=false
      wait(false)
    }
  }
  const label=t('Missing font','Police manquante')
  return <div onKeyDown={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
    <Dialog title={title} closeLabel={t('Close','Fermer')} close={closeIdle} onEscape={closeIdle} width={508}>
      <fieldset className="sf-resolver" disabled={busy} aria-busy={busy}>
        <p>{faces.length===1?t('One typeface is missing on this device. The original stays unchanged.',
          'Une police manque sur cet appareil. L’original reste inchangé.'):t('Fonts are missing on this device. Replace a font in a separate copy or import the original file.',
          'Des polices manquent sur cet appareil. Remplacez une police dans une copie ou importez le fichier d’origine.')}</p>
        <div className="sf-control">
          <strong>{label}</strong>
          <div><Type size={17} aria-hidden/>
            <select aria-label={label} value={face} onChange={e=>{choose(e.target.value as Face);warn('')}}>
              {faces.map(f=><option key={f} value={f}>{fontLabel(f,fr)} · {missing.get(f)!.length} {missing.get(f)!.length===1?t('text layer','calque de texte'):t('text layers','calques de texte')}</option>)}
            </select>
          </div>
        </div>
        {usage.length?<details>
          <summary>{t('Affected layers','Calques concernés')} · {usage.length}</summary>
          <ul>{usage.map((row,i)=><li key={i}>Page {row.page} · {row.name}</li>)}</ul>
        </details>:<small>{t('Brand default','Police de marque')}</small>}
        <div className="sf-control">
          <strong>{t('Replacement','Remplacement')}</strong>
          <div><Type size={17} aria-hidden/>
            <FontPicker compact label={t('Replacement','Remplacement')} value={replacement} onChange={replace}/>
          </div>
        </div>
        <div className="sf-proof" style={{fontFamily:replacement}}>{usage.find(u=>u.example)?.example||x.p.name}</div>
        <div className="sf-notice"><Info size={16} aria-hidden/>{t('Check line breaks after replacing the font.','Vérifiez les sauts de ligne après le remplacement.')}</div>
        {!!error&&<p role="alert">{error}</p>}
        <footer>
          {rights.can('assets.write')&&<ReattachFont face={face} label={t('Import font','Importer la police')} done={close}/>}
          <button type="button" className="sb dark" disabled={!writable||!fontAvailable(replacement)} onClick={saveCopy}>
            {busy?t('Saving…','Enregistrement…'):t('Replace in copy','Remplacer dans la copie')}
          </button>
        </footer>
      </fieldset>
    </Dialog>
  </div>
}
