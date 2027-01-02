import {useState} from 'react'
import {FolderOpen,RotateCcw,ShieldCheck} from 'lucide-react'
import {Dialog} from '../../ui/UI'
import {usePolicy} from '../../app/Policy'
import {useOperation} from '../../ui/useOperation'
import {localNamespace,organisationZone} from '../../adapters/platform'
import {switchProfile} from '../accounts/LocalProfiles'
import {type prepareCurrentWorkspaceRestore} from './currentWorkspaceSnapshot'
import {formatSize} from './deviceUsage'
import {canRestore} from './workspaceBackup'

type Prepared=Awaited<ReturnType<typeof prepareCurrentWorkspaceRestore>>
export function WorkspaceRestore({fr,close}:{fr:boolean;close:()=>void}){
  const t=(en:string,other:string)=>fr?other:en
  const rights=usePolicy(),workspace=localNamespace()
  const [file,setFile]=useState<File>()
  const [review,setReview]=useState<Prepared>()
  const [name,setName]=useState(t('Recovered workspace','Espace restauré'))
  const [locale,setLocale]=useState<'en'|'fr'>(fr?'fr':'en')
  const [zone,setZone]=useState(organisationZone()||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC')
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const [result,setResult]=useState<{id:string;outcome:'committed'|'unknown'}>()
  const begin=useOperation(workspace,rights.plan,rights.matrix,JSON.stringify(rights.licences),rights.signedIn,
    rights.can('projects.write'),rights.can('assets.write'),rights.can('articles.write'),rights.can('jobs.write'))
  const safeClose=()=>{if(!busy)close()}
  const zones=[...new Set([zone,'UTC','Africa/Lome',...(Intl.supportedValuesOf?.('timeZone')??[])])].sort()
  async function inspect(){
    if(!file||busy)return
    const guard=begin()
    setBusy(true);setError('')
    try{const {prepareCurrentWorkspaceRestore}=await import('./currentWorkspaceSnapshot');const next=await prepareCurrentWorkspaceRestore(file,guard);guard()
      if(next.projects.some(p=>!canRestore(p.source.kind,rights)))throw Error()
      setReview(next)
    }catch{setError(t('This archive cannot be restored. Check its integrity, media, fonts and permissions. Nothing was changed.',
      'Cette archive ne peut pas être restaurée. Vérifiez son intégrité, ses médias, polices et droits. Aucun contenu modifié.'))}
    finally{setBusy(false)}
  }
  async function restore(){
    if(!review||!name.trim()||busy||result)return
    const guard=begin()
    setBusy(true);setError('')
    try{const {restoreCurrentWorkspace}=await import('./restoreCurrentWorkspace');guard();const outcome=await restoreCurrentWorkspace(review,{name,locale,zone},rights,guard);setResult(outcome)}
    catch{setError(t('Recovery did not complete. Your existing workspace is unchanged. Check the archive, storage and permissions before trying again.',
      'La récupération n’a pas abouti. Votre espace existant est intact. Vérifiez l’archive, le stockage et les droits avant de réessayer.'))}
    finally{setBusy(false)}
  }
  async function openRecovered(){
    if(result?.outcome!=='committed'||busy)return
    setBusy(true)
    try{await switchProfile(result.id)}catch{setBusy(false);setError(t('The workspace is saved. Open it from the workspace selector.','L’espace est enregistré. Ouvrez-le depuis le sélecteur d’espaces.'))}
  }
  const title=t('Restore workspace copy','Restaurer une copie d’espace')
  return <Dialog title={title} width={540} close={safeClose} closeLabel={t('Close','Fermer')} onEscape={safeClose}>
    <div className="ds-dialog bh-current-review bh-recover bh-restore-workspace" aria-busy={busy}>
      {result?<div className="bh-note"><ShieldCheck size={22}/><span>
        <strong>{result.outcome==='committed'?t('Independent workspace restored','Espace indépendant restauré'):t('Restore status not confirmed','Restauration non confirmée')}</strong>
        <small>{result.outcome==='committed'?t('Your original remains selected and unchanged. Open the recovered workspace when ready.','Votre espace d’origine reste sélectionné et intact. Ouvrez l’espace restauré quand vous le souhaitez.'):
          t('No switch was made. Check your workspace selector before attempting another restore.','Aucun changement d’espace. Vérifiez le sélecteur avant une nouvelle restauration.')}</small>
      </span></div>:!review?<><p>{t('Choose a verified Verso workspace archive. The original workspace will never be replaced.','Choisissez une archive Verso vérifiée. L’espace d’origine ne sera jamais remplacé.')}</p>
        <label>{t('Workspace archive','Archive d’espace')}<input aria-label={t('Workspace archive','Archive d’espace')} type="file" accept=".zip" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]);setError('')}}/></label>
        {file&&<small>{formatSize(file.size,fr)}</small>}
      </>:<>
        <div className="bh-note"><ShieldCheck size={20}/><span><strong>{t('Review the independent copy','Vérifiez la copie indépendante')}</strong><small>{t('No existing projects, account rights or scheduled releases will be replaced.','Aucun projet, droit de compte ou publication programmée existants ne seront remplacés.')}</small></span></div>
        <dl>{[[t('Projects and documents','Projets et documents'),review.index.projects.length],
          [t('Brand profiles','Profils de marque'),review.index.brands.length],
          [t('Local media','Médias locaux'),review.index.media.length],
          [t('Folders','Dossiers'),review.index.folders.length],
          [t('Omitted items and references','Éléments et références exclus'),Object.values(review.index.omitted).reduce((n,i)=>n+i,0)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <label>{t('New workspace name','Nom du nouvel espace')}<input value={name} maxLength={80} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
        <div className="bh-restore-fields"><label>{t('Language','Langue')}<select value={locale} disabled={busy} onChange={e=>setLocale(e.target.value as 'en'|'fr')}><option value="en">English</option><option value="fr">Français</option></select></label>
          <label>{t('Time zone','Fuseau horaire')}<select value={zone} disabled={busy} onChange={e=>setZone(e.target.value)}>{zones.map(z=><option key={z}>{z}</option>)}</select></label></div>
      </>}
      {error&&<p role="alert">{error}</p>}
      {busy&&<progress aria-label={t('Restore in progress','Restauration en cours')}/>}
      <footer><button className="sb" disabled={busy} onClick={safeClose}>{result?t('Done','Terminé'):t('Cancel','Annuler')}</button>
        {result?.outcome==='committed'?<button className="sb dark" disabled={busy} onClick={openRecovered}><FolderOpen size={16}/>{t('Open recovered workspace','Ouvrir l’espace restauré')}</button>:
          !result&&!review?<button className="sb dark" disabled={!file||busy} onClick={inspect}><ShieldCheck size={16}/>{t('Review archive','Vérifier l’archive')}</button>:
          !result?<button className="sb dark" disabled={!name.trim()||busy} onClick={restore}><RotateCcw size={16}/>{t('Restore as new workspace','Restaurer comme nouvel espace')}</button>:null}
      </footer>
    </div>
  </Dialog>
}
