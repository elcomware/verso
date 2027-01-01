import {useEffect,useState} from 'react'
import {Info,X} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {useModalFocus} from '../../ui/useModalFocus'
import {useOperation} from '../../ui/useOperation'
import {localNamespace} from '../../adapters/platform'
import {readTrash} from './projectTrash'
import {request} from './project'
import {formatInfo,type Project,type Summary} from './model'
import {savedSnapshot,forgetSnapshot,type Snapshot} from './recovery'
import {Preview} from '../rendering/Preview'
import './recovery.css'

type Props={source:Project;open:(p:Project)=>void;persist:(doc:Project)=>Promise<Summary>}
export function RecoveryPrompt(props:Props){
  const {source}=props
  const workspace=localNamespace()
  const [pending,set]=useState<Snapshot>()
  useEffect(()=>{
    let live=true
    if(source.revision&&readTrash(workspace)?.includes(source.id)===false)
      void savedSnapshot(workspace,source).then(row=>{if(live)set(row)}).catch(()=>{})
    return ()=>{live=false}
  },[workspace,source.id])
  if(!pending||pending.workspace!==workspace||pending.project!==source.id)return null
  return <Compare {...props} row={pending} dismiss={()=>set(undefined)}/>
}

function Compare({source,row,dismiss,persist,open}:Props&{row:Snapshot;dismiss:()=>void}){
  const policy=usePolicy()
  const fr=source.locale==='fr'
  const t=(en:string,french:string)=>fr?french:en
  const dialog=useModalFocus()
  const [busy,wait]=useState(false)
  const [message,warn]=useState('')
  const [choice,choose]=useState(0)
  const versions=[row.draft,source]
  const [sourceWidth,sourceHeight]=formatInfo(source.format)
  const begin=useOperation(row.workspace,source.id,source.revision,policy.plan,policy.can('projects.write'),policy.can('assets.read'))
  const when=(value:string|number)=>new Date(value).toLocaleString(fr?'fr':'en',{dateStyle:'medium',timeStyle:'short'})
  async function recover(){
    const guard=begin()
    wait(true)
    try{
      const current=await request<Project>('/'+encodeURIComponent(source.id),{cache:'no-store'})
      guard()
      if(current.id!==source.id||current.revision!==source.revision||localNamespace()!==row.workspace||
        readTrash(row.workspace)?.includes(source.id)!==false)throw Error(t('Project changed. Reopen to compare.','Projet modifié. Rouvrez-le pour comparer.'))
      const {independentCopy}=await import('./independentCopy')
      const draft=await independentCopy(versions[choice],policy,t('Recovered','Récupération'),guard,persist)
      guard()
      if(choice===0)await forgetSnapshot(row).catch(()=>{})
      guard()
      dismiss()
      open(draft)
    }catch(e){
      warn(e instanceof Error?e.message:t('Recovery failed.','Échec de la récupération.'))
      wait(false)
    }
  }
return <dialog className="vr-compare" ref={dialog} aria-labelledby="recover-title" onCancel={e=>{
    e.preventDefault()
    if(!busy)dismiss()
  }}>
    <header><h2 id="recover-title">{t('Recover unsaved changes?','Récupérer les modifications ?')}</h2>
      <button disabled={busy} title={t('Close','Fermer')} onClick={dismiss}><X size={16}/></button>
    </header>
    <section>
      <div className="vr-project-summary">
        <Preview p={source.pages[0]} format={source.format} lang={source.locale} scale={120/Math.max(sourceWidth,sourceHeight)}/>
        <span><strong>{source.name}</strong>
          <small>{sourceWidth} × {sourceHeight} px · {source.pages.length} {source.pages.length===1?t('page','page'):t('pages','pages')}</small>
        </span>
      </div>
      <strong className="vr-version-heading">{t('Available versions','Versions disponibles')}</strong>
      {versions.map((p,n)=>{
        const [w,h]=formatInfo(p.format)
        const page=Math.max(0,p.pages.findIndex((pg,j)=>JSON.stringify(pg)!==JSON.stringify(versions[1-n].pages[j])))
        return <label key={n}>
          <input type="radio" name="version" checked={choice===n} disabled={busy} onChange={()=>choose(n)}/>
          <Preview p={p.pages[page]} format={p.format} lang={p.locale} scale={120/Math.max(w,h)}/>
          <span>{n===0?t('Autosaved copy','Copie automatique'):t('Last saved version','Dernière version enregistrée')}
            <small>{when(n===0?row.time:p.updated)} · {p.pages.length} page{p.pages.length===1?'':'s'}</small>
          </span>
        </label>
      })}
      <p className="vr-recovery-note"><Info size={16} aria-hidden="true"/>{t('Recovery creates a new project. Cancel keeps both versions available.',
        'La récupération crée un autre projet. Annuler conserve les deux versions.')}</p>
      {message&&<p role="alert">{message}</p>}
    </section>
    <footer><button disabled={busy} onClick={dismiss}>{t('Cancel','Annuler')}</button>
      <button disabled={busy} onClick={recover}>{busy?t('Saving…','Enregistrement…'):t('Recover a copy','Récupérer une copie')}</button></footer>
  </dialog>
}
