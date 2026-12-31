import {useState} from 'react'
import {ShieldCheck} from 'lucide-react'
import {Dialog} from '../../ui/UI'
import {catalogue,pathTo} from './catalogue'
import {plans,type Matrix} from './plans'
import './planAccess.css'

type Props={
  fr:boolean
  version?:number
  original?:Matrix
  draft?:Matrix
  update:(matrix:Matrix)=>void
  changes?:string[]
  busy:boolean
  error:string
  notice:string
  close:()=>void
  reload:()=>void
  review:()=>void
  back:()=>void
  confirmed:boolean
  confirm:(checked:boolean)=>void
  save:()=>void
}
const tools=['create.poster','create.carousel','create.mockup','articles','books','video','video.doodle','video.animation','video.stage']

// The short form shares the full editor's load, draft, preview, confirmation
// and version checks. No account can assign itself a tier through this view.
export function PlanAccess({fr,version,original,draft,update,changes,busy,error,notice,close,reload,
  review,back,confirmed,confirm,save}:Props){
  const [tier,select]=useState('mini')
  const t=(en:string,french:string)=>fr?french:en
  const row=draft?.[tier]
  const affected=plans.filter(name=>{
    const key=name.toLowerCase()
    return tools.some(tool=>original?.[key]?.[tool]!==draft?.[key]?.[tool])
  })
  const dismiss=()=>{if(!busy)close()}
  const cancel=()=>{if(!busy)back()}
  const title=t('Manage plan settings','Gérer les offres')
  const closeLabel=t('Close','Fermer')
  return <>
    <Dialog title={title} close={dismiss} onEscape={dismiss} closeLabel={closeLabel} width={552}>
      <div className="pa-simple">
        <div className="pa-person">
          <ShieldCheck size={20}/>
          <span><strong>{t('Verso administrator','Administrateur Verso')}</strong>
            <small>{t('Restricted product settings','Réglages produit restreints')} · v{version??'…'}</small></span>
        </div>
        <label>{t('Plan','Offre')}
          <select disabled={!draft||busy} value={tier} onChange={e=>select(e.target.value)}>
            {plans.map(plan=><option key={plan} value={plan.toLowerCase()}>{plan}</option>)}
          </select>
        </label>
        <fieldset disabled={busy||!!changes}>
          <legend>{t('Access to creation tools','Accès aux outils de création')}</legend>
          {row&&draft&&tools.filter(key=>key in row).map(key=>{
            const blocked=pathTo(key).slice(1).some(parent=>row[parent]===0)
            const label=catalogue.get(key)?.[fr?'fr':'en']||key
            return <label key={key}>
              <input type="checkbox" checked={row[key]===1} disabled={blocked}
                onChange={e=>update({...draft,[tier]:{...row,[key]:Number(e.target.checked)}})}/>
              {label}
              {blocked&&<small>{t('Video editor required','Éditeur vidéo requis')}</small>}
            </label>
          })}
        </fieldset>
        <p>{t('Changes apply to everyone on the selected plans. Review the full list before saving.',
          'Les modifications concernent tous les comptes de ces offres. Vérifiez la liste avant d’enregistrer.')}</p>
        {!changes&&error&&<div role="alert">{error}</div>}
        {notice&&<small role="status">{notice}</small>}
        <footer>
          {error&&<button className="sb" disabled={busy} onClick={reload}>{t('Reload','Recharger')}</button>}
          <button className="sb" disabled={busy} onClick={dismiss}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" disabled={busy||!affected.length} onClick={review}>{t('Review changes','Vérifier les modifications')}</button>
        </footer>
      </div>
    </Dialog>
    {changes&&<Dialog title={t('Save access changes?','Enregistrer les accès ?')}
      close={cancel} onEscape={cancel} closeLabel={closeLabel} width={490}>
      <div className="pa-simple pa-confirm">
        <p>{t('Plans affected','Offres concernées')} · {affected.join(', ')}.
          {' '}{t('Changes take effect on the next account check. Saved projects stay in place.',
            'Les changements prennent effet au prochain contrôle. Les projets enregistrés restent en place.')}</p>
        <ul>{changes.map(change=><li key={change}>{change}</li>)}</ul>
        <label>
          <input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>confirm(e.target.checked)}/>
          {t('Apply to existing subscribers and new accounts','Appliquer aux abonnés actuels et aux nouveaux comptes')}
        </label>
        {error&&<div role="alert">{error}</div>}
        <footer>
          <button className="sb" disabled={busy} onClick={cancel}>{t('Back','Retour')}</button>
          <button className="sb dark" disabled={busy||!confirmed} onClick={save}>{t('Save changes','Enregistrer')}</button>
        </footer>
      </div>
    </Dialog>}
  </>
}
